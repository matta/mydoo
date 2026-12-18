import { pathToFileURL } from "node:url";

export const RENOVATE_BOT_LOGIN = "renovate[bot]";
export const RENOVATE_MERGE_QUEUE_LABEL = "renovate-merge-queue";

const GITHUB_API_BASE = "https://api.github.com";
const TRUNK_API_BASE = "https://api.trunk.io";

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export interface GitHubPullRequest {
  number: number;
  state: string;
  draft: boolean;
  authorLogin: string;
  headSha: string;
  headRepoFullName: string | null;
  baseRef: string;
  labels: string[];
}

export interface TrunkMergeQueue {
  id: string;
  targetBranch: string;
  repositoryUrl: string;
  pullRequestsUrl: string;
}

export interface TrunkMergeQueueList {
  data: TrunkMergeQueue[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface EnqueueOptions {
  repository: string;
  headBranch: string;
  headSha: string;
  workflowRunPullRequestNumbers: number[];
  githubToken: string;
  trunkApiKey: string;
  requiredLabel?: string;
  fetchFn?: FetchLike;
  log?: (message: string) => void;
}

export type EnqueueOutcome =
  | { status: "enqueued"; prNumber: number; queueId: string }
  | { status: "already_enqueued"; prNumber: number; queueId: string }
  | { status: "skipped"; reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = record[key];
  return typeof value === "string" ? value : null;
}

function getNumber(
  record: Record<string, unknown>,
  key: string,
): number | null {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getBoolean(
  record: Record<string, unknown>,
  key: string,
): boolean | null {
  const value = record[key];
  return typeof value === "boolean" ? value : null;
}

/**
 * Normalizes a GitHub repository URL for comparison by lowercasing and
 * stripping trailing slashes and an optional `.git` suffix.
 */
export function normalizeRepoUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/\/+$/, "")
    .replace(/\.git$/, "");
}

/**
 * Parses `github.event.workflow_run.pull_requests` JSON into PR numbers.
 */
export function parseWorkflowRunPullRequestNumbers(rawJson: string): number[] {
  const trimmed = rawJson.trim();
  if (trimmed === "") {
    return [];
  }
  const parsed: unknown = JSON.parse(trimmed);
  if (!Array.isArray(parsed)) {
    throw new Error("WORKFLOW_RUN_PULL_REQUESTS_JSON must be a JSON array");
  }
  const numbers: number[] = [];
  for (const item of parsed) {
    if (!isRecord(item)) {
      continue;
    }
    const prNumber = getNumber(item, "number");
    if (prNumber !== null && Number.isInteger(prNumber) && prNumber > 0) {
      numbers.push(prNumber);
    }
  }
  return numbers;
}

/**
 * Parses a GitHub REST API pull request payload into the fields needed for
 * eligibility checks.
 */
export function parseGitHubPullRequest(payload: unknown): GitHubPullRequest {
  if (!isRecord(payload)) {
    throw new Error("GitHub PR payload is not an object");
  }
  const number = getNumber(payload, "number");
  const state = getString(payload, "state");
  const draft = getBoolean(payload, "draft") ?? false;
  const user = isRecord(payload.user) ? payload.user : null;
  const authorLogin = user ? getString(user, "login") : null;
  const head = isRecord(payload.head) ? payload.head : null;
  const headSha = head ? getString(head, "sha") : null;
  const headRepo = head && isRecord(head.repo) ? head.repo : null;
  const headRepoFullName = headRepo ? getString(headRepo, "full_name") : null;
  const base = isRecord(payload.base) ? payload.base : null;
  const baseRef = base ? getString(base, "ref") : null;

  if (
    number === null ||
    state === null ||
    authorLogin === null ||
    headSha === null ||
    baseRef === null
  ) {
    throw new Error("GitHub PR payload is missing required fields");
  }

  const labels: string[] = [];
  if (Array.isArray(payload.labels)) {
    for (const label of payload.labels) {
      if (isRecord(label)) {
        const name = getString(label, "name");
        if (name !== null) {
          labels.push(name);
        }
      }
    }
  }

  return {
    number,
    state,
    draft,
    authorLogin,
    headSha,
    headRepoFullName,
    baseRef,
    labels,
  };
}

/**
 * Parses a Trunk v2 `GET /v2/merge-queues` response page.
 */
export function parseMergeQueueList(payload: unknown): TrunkMergeQueueList {
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    throw new Error("Trunk merge queue list response is malformed");
  }
  const hasMore = getBoolean(payload, "hasMore");
  const rawCursor = payload.nextCursor;
  const nextCursor =
    typeof rawCursor === "string"
      ? rawCursor
      : rawCursor === null || rawCursor === undefined
        ? null
        : null;

  if (hasMore === null) {
    throw new Error("Trunk merge queue list response is missing hasMore");
  }

  const data: TrunkMergeQueue[] = [];
  for (const item of payload.data) {
    if (!isRecord(item)) {
      continue;
    }
    const id = getString(item, "id");
    const targetBranch = getString(item, "targetBranch");
    const repositoryUrl = getString(item, "repositoryUrl");
    const pullRequestsUrl = getString(item, "pullRequestsUrl");
    if (
      id !== null &&
      targetBranch !== null &&
      repositoryUrl !== null &&
      pullRequestsUrl !== null
    ) {
      data.push({ id, targetBranch, repositoryUrl, pullRequestsUrl });
    }
  }

  return { data, nextCursor, hasMore };
}

function parseTrunkErrorCode(bodyText: string): string | null {
  try {
    const parsed: unknown = JSON.parse(bodyText);
    if (isRecord(parsed) && isRecord(parsed.error)) {
      return getString(parsed.error, "code");
    }
  } catch {
    // Trunk edge errors (e.g. 401/403/429/503) may not be JSON envelopes.
  }
  return null;
}

function formatHttpError(
  service: string,
  response: Response,
  bodyText: string,
): string {
  const requestId = response.headers.get("x-request-id");
  const requestIdNote = requestId ? ` (x-request-id: ${requestId})` : "";
  const compactBody = bodyText.trim();
  return `${service} returned HTTP ${response.status}${requestIdNote}: ${compactBody}`;
}

async function fetchGitHubJson(
  url: string,
  githubToken: string,
  fetchFn: FetchLike,
): Promise<unknown> {
  const response = await fetchFn(url, {
    method: "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${githubToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(formatHttpError("GitHub API", response, bodyText));
  }
  return JSON.parse(bodyText);
}

/**
 * Resolves candidate PRs for a completed `workflow_run`. Uses the PR numbers
 * included in the webhook payload when present, and falls back to querying open
 * PRs for `headBranch` matching `headSha` when GitHub omits `pull_requests`.
 */
export async function resolveCandidatePullRequests(
  repository: string,
  headBranch: string,
  headSha: string,
  workflowRunPullRequestNumbers: number[],
  githubToken: string,
  fetchFn: FetchLike,
): Promise<GitHubPullRequest[]> {
  if (workflowRunPullRequestNumbers.length > 0) {
    const prs: GitHubPullRequest[] = [];
    for (const prNumber of workflowRunPullRequestNumbers) {
      const payload = await fetchGitHubJson(
        `${GITHUB_API_BASE}/repos/${repository}/pulls/${prNumber}`,
        githubToken,
        fetchFn,
      );
      prs.push(parseGitHubPullRequest(payload));
    }
    return prs;
  }

  const slashIndex = repository.indexOf("/");
  if (slashIndex <= 0) {
    throw new Error(`Invalid GITHUB_REPOSITORY format: ${repository}`);
  }
  const owner = repository.slice(0, slashIndex);
  const query = new URLSearchParams({
    state: "open",
    head: `${owner}:${headBranch}`,
  });
  const payload = await fetchGitHubJson(
    `${GITHUB_API_BASE}/repos/${repository}/pulls?${query.toString()}`,
    githubToken,
    fetchFn,
  );
  if (!Array.isArray(payload)) {
    throw new Error("GitHub PR list payload is not an array");
  }
  const prs: GitHubPullRequest[] = [];
  for (const item of payload) {
    const pr = parseGitHubPullRequest(item);
    if (pr.headSha === headSha) {
      prs.push(pr);
    }
  }
  return prs;
}

/**
 * Checks whether a PR is eligible to be submitted to the Trunk merge queue.
 * Returns `null` when eligible, or a human-readable skip reason otherwise.
 */
export function getIneligibilityReason(
  pr: GitHubPullRequest,
  repository: string,
  headSha: string,
  requiredLabel: string,
): string | null {
  if (pr.state !== "open") {
    return `PR #${pr.number} is not open (state=${pr.state})`;
  }
  if (pr.draft) {
    return `PR #${pr.number} is a draft`;
  }
  if (pr.authorLogin !== RENOVATE_BOT_LOGIN) {
    return `PR #${pr.number} author is ${pr.authorLogin}, not ${RENOVATE_BOT_LOGIN}`;
  }
  if (
    pr.headRepoFullName === null ||
    pr.headRepoFullName.toLowerCase() !== repository.toLowerCase()
  ) {
    return `PR #${pr.number} head repository (${pr.headRepoFullName ?? "unknown"}) does not match ${repository}`;
  }
  if (pr.headSha !== headSha) {
    return `PR #${pr.number} head SHA moved from ${headSha} to ${pr.headSha}`;
  }
  if (!pr.labels.includes(requiredLabel)) {
    return `PR #${pr.number} does not have label '${requiredLabel}'`;
  }
  return null;
}

/**
 * Finds the Trunk merge queue matching `repository` and `targetBranch` via
 * Trunk API v2 (`GET /v2/merge-queues`), following pagination cursors.
 */
export async function findMergeQueue(
  repository: string,
  targetBranch: string,
  trunkApiKey: string,
  fetchFn: FetchLike,
): Promise<TrunkMergeQueue> {
  const expectedRepoUrl = normalizeRepoUrl(`https://github.com/${repository}`);
  let cursor: string | null = null;

  for (let page = 0; page < 20; page++) {
    const params = new URLSearchParams({ limit: "100" });
    if (cursor !== null) {
      params.set("cursor", cursor);
    }
    const response = await fetchFn(
      `${TRUNK_API_BASE}/v2/merge-queues?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${trunkApiKey}`,
        },
      },
    );
    const bodyText = await response.text();
    if (!response.ok) {
      throw new Error(formatHttpError("Trunk API", response, bodyText));
    }

    const list = parseMergeQueueList(JSON.parse(bodyText));
    for (const queue of list.data) {
      if (
        normalizeRepoUrl(queue.repositoryUrl) === expectedRepoUrl &&
        queue.targetBranch === targetBranch
      ) {
        return queue;
      }
    }

    if (!list.hasMore || list.nextCursor === null) {
      break;
    }
    cursor = list.nextCursor;
  }

  throw new Error(
    `No Trunk merge queue found for ${expectedRepoUrl} targeting '${targetBranch}'`,
  );
}

/**
 * Submits a pull request to a Trunk merge queue via Trunk API v2
 * (`POST /v2/merge-queues/{id}/pull-requests`). Treats `409 PR_ALREADY_ENQUEUED`
 * as an idempotent success.
 */
export async function submitPullRequestToQueue(
  queue: TrunkMergeQueue,
  prNumber: number,
  trunkApiKey: string,
  fetchFn: FetchLike,
): Promise<"enqueued" | "already_enqueued"> {
  const path = queue.pullRequestsUrl.startsWith("/")
    ? queue.pullRequestsUrl
    : `/v2/merge-queues/${encodeURIComponent(queue.id)}/pull-requests`;
  const response = await fetchFn(`${TRUNK_API_BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${trunkApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ number: prNumber }),
  });
  const bodyText = await response.text();

  if (response.ok) {
    return "enqueued";
  }

  if (
    response.status === 409 &&
    parseTrunkErrorCode(bodyText) === "PR_ALREADY_ENQUEUED"
  ) {
    return "already_enqueued";
  }

  throw new Error(formatHttpError("Trunk API", response, bodyText));
}

/**
 * Evaluates the pull request associated with a passing CI workflow run and
 * submits it to the Trunk merge queue when eligible.
 */
export async function enqueueEligibleRenovatePr(
  options: EnqueueOptions,
): Promise<EnqueueOutcome> {
  const fetchFn = options.fetchFn ?? fetch;
  const log = options.log ?? console.log;
  const requiredLabel = options.requiredLabel ?? RENOVATE_MERGE_QUEUE_LABEL;

  const candidates = await resolveCandidatePullRequests(
    options.repository,
    options.headBranch,
    options.headSha,
    options.workflowRunPullRequestNumbers,
    options.githubToken,
    fetchFn,
  );

  if (candidates.length === 0) {
    const reason = `No open pull request found for ${options.headBranch} at ${options.headSha}`;
    log(`Skipping: ${reason}.`);
    return { status: "skipped", reason };
  }

  let eligiblePr: GitHubPullRequest | null = null;
  const skipReasons: string[] = [];
  for (const pr of candidates) {
    const reason = getIneligibilityReason(
      pr,
      options.repository,
      options.headSha,
      requiredLabel,
    );
    if (reason === null) {
      eligiblePr = pr;
      break;
    }
    skipReasons.push(reason);
  }

  if (eligiblePr === null) {
    const reason = skipReasons.join("; ");
    log(`Skipping: ${reason}.`);
    return { status: "skipped", reason };
  }

  if (options.trunkApiKey.trim() === "") {
    throw new Error(
      "TRUNK_MERGE_QUEUE_API_KEY secret is not configured; cannot submit eligible Renovate PR to Trunk merge queue.",
    );
  }

  const queue = await findMergeQueue(
    options.repository,
    eligiblePr.baseRef,
    options.trunkApiKey,
    fetchFn,
  );
  const submitStatus = await submitPullRequestToQueue(
    queue,
    eligiblePr.number,
    options.trunkApiKey,
    fetchFn,
  );

  if (submitStatus === "already_enqueued") {
    log(
      `PR #${eligiblePr.number} is already enqueued in Trunk merge queue ${queue.id}.`,
    );
    return {
      status: "already_enqueued",
      prNumber: eligiblePr.number,
      queueId: queue.id,
    };
  }

  log(
    `Submitted PR #${eligiblePr.number} to Trunk merge queue ${queue.id} (${queue.targetBranch}).`,
  );
  return { status: "enqueued", prNumber: eligiblePr.number, queueId: queue.id };
}

function readRequiredEnv(name: string): string {
  const value = process.env[name]?.trim() ?? "";
  if (value === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

async function main(): Promise<void> {
  const repository = readRequiredEnv("GITHUB_REPOSITORY");
  const headBranch = readRequiredEnv("WORKFLOW_RUN_HEAD_BRANCH");
  const headSha = readRequiredEnv("WORKFLOW_RUN_HEAD_SHA");
  const githubToken = readRequiredEnv("GITHUB_TOKEN");
  const trunkApiKey = process.env.TRUNK_MERGE_QUEUE_API_KEY ?? "";
  const rawPullRequests = process.env.WORKFLOW_RUN_PULL_REQUESTS_JSON ?? "[]";

  await enqueueEligibleRenovatePr({
    repository,
    headBranch,
    headSha,
    workflowRunPullRequestNumbers:
      parseWorkflowRunPullRequestNumbers(rawPullRequests),
    githubToken,
    trunkApiKey,
  });
}

const entrypoint = process.argv[1];
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
}
