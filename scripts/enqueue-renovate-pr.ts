import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const RENOVATE_BOT_LOGIN = "renovate[bot]";
export const RENOVATE_MERGE_QUEUE_LABEL = "renovate-merge-queue";
export const DEFAULT_ALLOWED_BASE_BRANCHES: readonly string[] = ["main"];

const GITHUB_API_BASE = "https://api.github.com";
const TRUNK_API_BASE = "https://api.trunk.io";
const GITHUB_USER_AGENT = "mydoo-enqueue-renovate-pr";
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_RETRY_DELAYS_MS: readonly number[] = [1_000, 2_000, 4_000];
const MAX_ERROR_BODY_LENGTH = 1_000;
const MAX_MERGE_QUEUE_PAGES = 20;
const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504]);

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export type SleepLike = (ms: number) => Promise<void>;

export interface HttpClientConfig {
  fetchFn: FetchLike;
  sleepFn: SleepLike;
  requestTimeoutMs: number;
  retryDelaysMs: readonly number[];
}

export interface HttpClientOverrides {
  fetchFn?: FetchLike | undefined;
  sleepFn?: SleepLike | undefined;
  requestTimeoutMs?: number | undefined;
  retryDelaysMs?: readonly number[] | undefined;
}

export interface GitHubPullRequest {
  number: number;
  state: string;
  draft: boolean;
  authorLogin: string;
  headSha: string;
  headRepoFullName: string | undefined;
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
  nextCursor: string | undefined;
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
  allowedBaseBranches?: readonly string[];
  fetchFn?: FetchLike;
  sleepFn?: SleepLike;
  requestTimeoutMs?: number;
  retryDelaysMs?: readonly number[];
  log?: (message: string) => void;
}

export interface EnqueuePrResult {
  status: "enqueued" | "already_enqueued";
  prNumber: number;
  queueId: string;
}

export type EnqueueOutcome =
  | { status: "enqueued"; results: EnqueuePrResult[]; skipped: string[] }
  | { status: "skipped"; reason: string };

function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function createHttpConfig(
  overrides: HttpClientOverrides = {},
): HttpClientConfig {
  return {
    fetchFn: overrides.fetchFn ?? fetch,
    sleepFn: overrides.sleepFn ?? defaultSleep,
    requestTimeoutMs: overrides.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
    retryDelaysMs: overrides.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = record[key];
  return typeof value === "string" ? value : undefined;
}

function getNumber(
  record: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function getBoolean(
  record: Record<string, unknown>,
  key: string,
): boolean | undefined {
  const value = record[key];
  return typeof value === "boolean" ? value : undefined;
}

function parseRepositoryOwner(repository: string): string {
  const parts = repository.split("/");
  const [owner, repo] = parts;
  if (
    parts.length !== 2 ||
    owner === undefined ||
    owner === "" ||
    repo === undefined ||
    repo === ""
  ) {
    throw new Error(`Invalid GITHUB_REPOSITORY format: ${repository}`);
  }
  return owner;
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
 * Parses `github.event.workflow_run.pull_requests` JSON into deduplicated
 * positive integer PR numbers. Treats empty or `"null"` payloads as `[]`.
 */
export function parseWorkflowRunPullRequestNumbers(rawJson: string): number[] {
  const trimmed = rawJson.trim();
  if (trimmed === "" || trimmed === "null") {
    return [];
  }
  const parsed: unknown = JSON.parse(trimmed);
  if (parsed === null) {
    return [];
  }
  if (!Array.isArray(parsed)) {
    throw new Error("WORKFLOW_RUN_PULL_REQUESTS_JSON must be a JSON array");
  }
  const seen = new Set<number>();
  const numbers: number[] = [];
  for (const item of parsed) {
    if (!isRecord(item)) {
      continue;
    }
    const prNumber = getNumber(item, "number");
    if (
      prNumber !== undefined &&
      Number.isInteger(prNumber) &&
      prNumber > 0 &&
      !seen.has(prNumber)
    ) {
      seen.add(prNumber);
      numbers.push(prNumber);
    }
  }
  return numbers;
}

/**
 * Parses a GitHub REST API pull request payload into the fields needed for
 * eligibility checks. Fails closed if required fields (including `draft`) are
 * missing or invalid.
 */
export function parseGitHubPullRequest(payload: unknown): GitHubPullRequest {
  if (!isRecord(payload)) {
    throw new Error("GitHub PR payload is not an object");
  }
  const number = getNumber(payload, "number");
  const state = getString(payload, "state");
  const draft = getBoolean(payload, "draft");
  const user = isRecord(payload.user) ? payload.user : undefined;
  const authorLogin = user ? getString(user, "login") : undefined;
  const head = isRecord(payload.head) ? payload.head : undefined;
  const headSha = head ? getString(head, "sha") : undefined;
  const headRepo = head && isRecord(head.repo) ? head.repo : undefined;
  const headRepoFullName = headRepo
    ? getString(headRepo, "full_name")
    : undefined;
  const base = isRecord(payload.base) ? payload.base : undefined;
  const baseRef = base ? getString(base, "ref") : undefined;

  if (
    number === undefined ||
    !Number.isInteger(number) ||
    number <= 0 ||
    state === undefined ||
    draft === undefined ||
    authorLogin === undefined ||
    headSha === undefined ||
    baseRef === undefined
  ) {
    throw new Error("GitHub PR payload is missing required fields");
  }

  const labels: string[] = [];
  if (Array.isArray(payload.labels)) {
    for (const label of payload.labels) {
      if (isRecord(label)) {
        const name = getString(label, "name");
        if (name !== undefined) {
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
  const nextCursor = typeof rawCursor === "string" ? rawCursor : undefined;

  if (hasMore === undefined) {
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
      id !== undefined &&
      targetBranch !== undefined &&
      repositoryUrl !== undefined &&
      pullRequestsUrl !== undefined
    ) {
      data.push({ id, targetBranch, repositoryUrl, pullRequestsUrl });
    }
  }

  return { data, nextCursor, hasMore };
}

function parseTrunkErrorCode(bodyText: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(bodyText);
    if (isRecord(parsed) && isRecord(parsed.error)) {
      return getString(parsed.error, "code");
    }
  } catch {
    // Trunk edge errors (e.g. 401/403/429/503) may not be JSON envelopes.
  }
  return undefined;
}

function getRequestIdNote(response: Response): string {
  const requestId =
    response.headers.get("x-request-id") ??
    response.headers.get("x-github-request-id");
  return requestId ? ` (request-id: ${requestId})` : "";
}

function truncateBody(bodyText: string): string {
  const compact = bodyText.trim();
  if (compact.length <= MAX_ERROR_BODY_LENGTH) {
    return compact;
  }
  return `${compact.slice(0, MAX_ERROR_BODY_LENGTH)}...`;
}

function formatHttpError(
  service: string,
  response: Response,
  bodyText: string,
): string {
  return `${service} returned HTTP ${response.status}${getRequestIdNote(response)}: ${truncateBody(bodyText)}`;
}

function parseJsonResponse(
  service: string,
  response: Response,
  bodyText: string,
): unknown {
  try {
    return JSON.parse(bodyText);
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `${service} returned invalid JSON on HTTP ${response.status}${getRequestIdNote(response)}: ${detail}`,
    );
  }
}

/**
 * Executes an HTTP request with a per-attempt timeout and bounded exponential
 * backoff on transient status codes (`429`, `502`, `503`, `504`). Network
 * errors are retried only when `retryNetworkErrors` is true (idempotent GETs).
 */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  http: HttpClientConfig,
  retryNetworkErrors: boolean,
): Promise<{ response: Response; bodyText: string }> {
  for (let attempt = 0; ; attempt++) {
    const retryDelayMs = http.retryDelaysMs[attempt];
    try {
      const response = await http.fetchFn(url, {
        ...init,
        signal: AbortSignal.timeout(http.requestTimeoutMs),
      });
      const bodyText = await response.text();
      if (
        RETRYABLE_HTTP_STATUSES.has(response.status) &&
        retryDelayMs !== undefined
      ) {
        await http.sleepFn(retryDelayMs);
        continue;
      }
      return { response, bodyText };
    } catch (error: unknown) {
      if (retryNetworkErrors && retryDelayMs !== undefined) {
        await http.sleepFn(retryDelayMs);
        continue;
      }
      throw error;
    }
  }
}

async function fetchGitHubJson(
  url: string,
  githubToken: string,
  http: HttpClientConfig,
): Promise<unknown> {
  const { response, bodyText } = await fetchWithRetry(
    url,
    {
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${githubToken}`,
        "User-Agent": GITHUB_USER_AGENT,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    },
    http,
    true,
  );
  if (!response.ok) {
    throw new Error(formatHttpError("GitHub API", response, bodyText));
  }
  return parseJsonResponse("GitHub API", response, bodyText);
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
  http: HttpClientConfig,
): Promise<GitHubPullRequest[]> {
  const owner = parseRepositoryOwner(repository);

  if (workflowRunPullRequestNumbers.length > 0) {
    const uniqueNumbers = [...new Set(workflowRunPullRequestNumbers)];
    const prs: GitHubPullRequest[] = [];
    for (const prNumber of uniqueNumbers) {
      const payload = await fetchGitHubJson(
        `${GITHUB_API_BASE}/repos/${repository}/pulls/${prNumber}`,
        githubToken,
        http,
      );
      prs.push(parseGitHubPullRequest(payload));
    }
    return prs;
  }

  const query = new URLSearchParams({
    state: "open",
    head: `${owner}:${headBranch}`,
    per_page: "100",
  });
  const payload = await fetchGitHubJson(
    `${GITHUB_API_BASE}/repos/${repository}/pulls?${query.toString()}`,
    githubToken,
    http,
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
 * Returns `undefined` when eligible, or a human-readable skip reason otherwise.
 */
export function getIneligibilityReason(
  pr: GitHubPullRequest,
  repository: string,
  headSha: string,
  requiredLabel: string,
  allowedBaseBranches: readonly string[] = DEFAULT_ALLOWED_BASE_BRANCHES,
): string | undefined {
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
    pr.headRepoFullName === undefined ||
    pr.headRepoFullName.toLowerCase() !== repository.toLowerCase()
  ) {
    return `PR #${pr.number} head repository (${pr.headRepoFullName ?? "unknown"}) does not match ${repository}`;
  }
  if (!allowedBaseBranches.includes(pr.baseRef)) {
    return `PR #${pr.number} targets '${pr.baseRef}', not an allowed merge queue branch (${allowedBaseBranches.join(", ")})`;
  }
  if (pr.headSha !== headSha) {
    return `PR #${pr.number} head SHA moved from ${headSha} to ${pr.headSha}`;
  }
  const normalizedLabel = requiredLabel.toLowerCase();
  const hasLabel = pr.labels.some(
    (label) => label.toLowerCase() === normalizedLabel,
  );
  if (!hasLabel) {
    return `PR #${pr.number} does not have label '${requiredLabel}'`;
  }
  return undefined;
}

/**
 * Finds the Trunk merge queue matching `repository` and `targetBranch` via
 * Trunk API v2 (`GET /v2/merge-queues`), following pagination cursors.
 */
export async function findMergeQueue(
  repository: string,
  targetBranch: string,
  trunkApiKey: string,
  httpOverrides: HttpClientOverrides = {},
): Promise<TrunkMergeQueue> {
  const http = createHttpConfig(httpOverrides);
  const expectedRepoUrl = normalizeRepoUrl(`https://github.com/${repository}`);
  let cursor: string | undefined;

  for (let page = 0; page < MAX_MERGE_QUEUE_PAGES; page++) {
    const params = new URLSearchParams({ limit: "100" });
    if (cursor !== undefined) {
      params.set("cursor", cursor);
    }
    const { response, bodyText } = await fetchWithRetry(
      `${TRUNK_API_BASE}/v2/merge-queues?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${trunkApiKey}`,
        },
      },
      http,
      true,
    );
    if (!response.ok) {
      throw new Error(formatHttpError("Trunk API", response, bodyText));
    }

    const list = parseMergeQueueList(
      parseJsonResponse("Trunk API", response, bodyText),
    );
    for (const queue of list.data) {
      if (
        normalizeRepoUrl(queue.repositoryUrl) === expectedRepoUrl &&
        queue.targetBranch === targetBranch
      ) {
        return queue;
      }
    }

    if (!list.hasMore) {
      throw new Error(
        `No Trunk merge queue found for ${expectedRepoUrl} targeting '${targetBranch}'`,
      );
    }
    if (list.nextCursor === undefined || list.nextCursor === "") {
      throw new Error(
        "Trunk API returned hasMore=true without a valid nextCursor",
      );
    }
    cursor = list.nextCursor;
  }

  throw new Error(
    `Exceeded ${MAX_MERGE_QUEUE_PAGES} pages while listing Trunk merge queues for ${expectedRepoUrl} targeting '${targetBranch}'`,
  );
}

/**
 * Resolves a Trunk queue's `pullRequestsUrl` against `TRUNK_API_BASE`,
 * rejecting cross-origin or protocol-relative paths.
 */
export function resolvePullRequestsEndpoint(queue: TrunkMergeQueue): string {
  const fallback = `${TRUNK_API_BASE}/v2/merge-queues/${encodeURIComponent(queue.id)}/pull-requests`;
  if (
    !queue.pullRequestsUrl.startsWith("/") ||
    queue.pullRequestsUrl.startsWith("//")
  ) {
    return fallback;
  }
  const resolved = new URL(queue.pullRequestsUrl, TRUNK_API_BASE);
  return resolved.origin === TRUNK_API_BASE ? resolved.href : fallback;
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
  httpOverrides: HttpClientOverrides = {},
): Promise<"enqueued" | "already_enqueued"> {
  const http = createHttpConfig(httpOverrides);
  const endpoint = resolvePullRequestsEndpoint(queue);
  const { response, bodyText } = await fetchWithRetry(
    endpoint,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${trunkApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ number: prNumber }),
    },
    http,
    false,
  );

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
 * Evaluates pull requests associated with a passing CI workflow run and
 * submits every eligible Renovate PR to its matching Trunk merge queue.
 */
export async function enqueueEligibleRenovatePr(
  options: EnqueueOptions,
): Promise<EnqueueOutcome> {
  const http = createHttpConfig({
    fetchFn: options.fetchFn,
    sleepFn: options.sleepFn,
    requestTimeoutMs: options.requestTimeoutMs,
    retryDelaysMs: options.retryDelaysMs,
  });
  const log = options.log ?? console.log;
  const requiredLabel = options.requiredLabel ?? RENOVATE_MERGE_QUEUE_LABEL;
  const allowedBaseBranches =
    options.allowedBaseBranches ?? DEFAULT_ALLOWED_BASE_BRANCHES;

  const candidates = await resolveCandidatePullRequests(
    options.repository,
    options.headBranch,
    options.headSha,
    options.workflowRunPullRequestNumbers,
    options.githubToken,
    http,
  );

  if (candidates.length === 0) {
    const reason = `No open pull request found for ${options.headBranch} at ${options.headSha}`;
    log(`Skipping: ${reason}.`);
    return { status: "skipped", reason };
  }

  const eligiblePrs: GitHubPullRequest[] = [];
  const skipReasons: string[] = [];
  for (const pr of candidates) {
    const reason = getIneligibilityReason(
      pr,
      options.repository,
      options.headSha,
      requiredLabel,
      allowedBaseBranches,
    );
    if (reason === undefined) {
      eligiblePrs.push(pr);
    } else {
      skipReasons.push(reason);
    }
  }

  if (eligiblePrs.length === 0) {
    const reason = skipReasons.join("; ");
    log(`Skipping: ${reason}.`);
    return { status: "skipped", reason };
  }

  if (options.trunkApiKey.trim() === "") {
    throw new Error(
      "TRUNK_MERGE_QUEUE_API_KEY secret is not configured; cannot submit eligible Renovate PR to Trunk merge queue.",
    );
  }

  const queueCache = new Map<string, TrunkMergeQueue>();
  const results: EnqueuePrResult[] = [];
  for (const pr of eligiblePrs) {
    let queue = queueCache.get(pr.baseRef);
    if (queue === undefined) {
      queue = await findMergeQueue(
        options.repository,
        pr.baseRef,
        options.trunkApiKey,
        http,
      );
      queueCache.set(pr.baseRef, queue);
    }

    const submitStatus = await submitPullRequestToQueue(
      queue,
      pr.number,
      options.trunkApiKey,
      http,
    );

    switch (submitStatus) {
      case "already_enqueued":
        log(
          `PR #${pr.number} is already enqueued in Trunk merge queue ${queue.id}.`,
        );
        results.push({
          status: "already_enqueued",
          prNumber: pr.number,
          queueId: queue.id,
        });
        break;
      case "enqueued":
        log(
          `Submitted PR #${pr.number} to Trunk merge queue ${queue.id} (${queue.targetBranch}).`,
        );
        results.push({
          status: "enqueued",
          prNumber: pr.number,
          queueId: queue.id,
        });
        break;
      default:
        assertNever(submitStatus);
    }
  }

  return { status: "enqueued", results, skipped: skipReasons };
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

function isExecutedDirectly(): boolean {
  const entrypoint = process.argv[1];
  if (entrypoint === undefined) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(realpathSync(entrypoint)).href;
  } catch {
    return import.meta.url === pathToFileURL(entrypoint).href;
  }
}

if (isExecutedDirectly()) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
}
