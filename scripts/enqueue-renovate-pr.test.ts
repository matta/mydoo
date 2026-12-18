import { describe, expect, it, vi } from "vitest";
import {
  enqueueEligibleRenovatePr,
  type FetchLike,
  findMergeQueue,
  normalizeRepoUrl,
  parseGitHubPullRequest,
  parseWorkflowRunPullRequestNumbers,
  RENOVATE_BOT_LOGIN,
  RENOVATE_MERGE_QUEUE_LABEL,
  resolvePullRequestsEndpoint,
  submitPullRequestToQueue,
} from "./enqueue-renovate-pr";

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function textResponse(
  body: string,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/plain", ...headers },
  });
}

function makePrPayload(overrides: Record<string, unknown> = {}) {
  return {
    number: 749,
    state: "open",
    draft: false,
    user: { login: RENOVATE_BOT_LOGIN },
    head: {
      sha: "abc123",
      repo: { full_name: "matta/mydoo" },
    },
    base: { ref: "main" },
    labels: [{ name: RENOVATE_MERGE_QUEUE_LABEL }],
    ...overrides,
  };
}

function makeQueueListResponse(
  queues = [
    {
      id: "xK9mP2nQ",
      targetBranch: "main",
      repositoryUrl: "https://github.com/matta/mydoo",
      pullRequestsUrl: "/v2/merge-queues/xK9mP2nQ/pull-requests",
    },
  ],
  overrides: { nextCursor?: string | null; hasMore?: boolean } = {},
): Response {
  return jsonResponse({
    data: queues,
    nextCursor: overrides.nextCursor ?? null,
    hasMore: overrides.hasMore ?? false,
  });
}

const instantSleep = vi.fn(async () => {});

describe("enqueue-renovate-pr", () => {
  describe("normalizeRepoUrl", () => {
    it("normalizes casing, trailing slashes, and .git suffix", () => {
      expect(normalizeRepoUrl("https://GitHub.com/Matta/Mydoo.git/")).toBe(
        "https://github.com/matta/mydoo",
      );
    });
  });

  describe("parseWorkflowRunPullRequestNumbers", () => {
    it("extracts deduplicated positive integer PR numbers", () => {
      expect(
        parseWorkflowRunPullRequestNumbers(
          '[{"number": 749}, {"number": 750}, {"number": 749}]',
        ),
      ).toEqual([749, 750]);
    });

    it("returns an empty array for empty or null input", () => {
      expect(parseWorkflowRunPullRequestNumbers("")).toEqual([]);
      expect(parseWorkflowRunPullRequestNumbers("null")).toEqual([]);
      expect(parseWorkflowRunPullRequestNumbers("[]")).toEqual([]);
    });

    it("ignores non-object elements and non-positive or non-integer numbers", () => {
      expect(
        parseWorkflowRunPullRequestNumbers(
          '[null, "bad", {"number": 0}, {"number": -1}, {"number": 1.5}, {"number": 42}]',
        ),
      ).toEqual([42]);
    });

    it("throws on non-array or invalid JSON", () => {
      expect(() => parseWorkflowRunPullRequestNumbers("{}")).toThrow(
        "must be a JSON array",
      );
      expect(() => parseWorkflowRunPullRequestNumbers("{not-json")).toThrow();
    });
  });

  describe("parseGitHubPullRequest", () => {
    it("fails closed when required fields or draft boolean are missing", () => {
      expect(() => parseGitHubPullRequest("not-an-object")).toThrow(
        "not an object",
      );
      expect(() =>
        parseGitHubPullRequest(makePrPayload({ draft: undefined })),
      ).toThrow("missing required fields");
      expect(() =>
        parseGitHubPullRequest(makePrPayload({ number: 0 })),
      ).toThrow("missing required fields");
      expect(() =>
        parseGitHubPullRequest(makePrPayload({ number: 12.5 })),
      ).toThrow("missing required fields");
    });

    it("maps a deleted fork head.repo to undefined", () => {
      const pr = parseGitHubPullRequest(
        makePrPayload({ head: { sha: "abc123", repo: null } }),
      );
      expect(pr.headRepoFullName).toBeUndefined();
    });
  });

  describe("resolvePullRequestsEndpoint", () => {
    it("resolves valid relative paths against api.trunk.io", () => {
      expect(
        resolvePullRequestsEndpoint({
          id: "xK9mP2nQ",
          targetBranch: "main",
          repositoryUrl: "https://github.com/matta/mydoo",
          pullRequestsUrl: "/v2/merge-queues/xK9mP2nQ/pull-requests",
        }),
      ).toBe("https://api.trunk.io/v2/merge-queues/xK9mP2nQ/pull-requests");
    });

    it("falls back safely when pullRequestsUrl is protocol-relative or cross-origin", () => {
      expect(
        resolvePullRequestsEndpoint({
          id: "xK9mP2nQ",
          targetBranch: "main",
          repositoryUrl: "https://github.com/matta/mydoo",
          pullRequestsUrl: "//evil.example/v2/merge-queues/x/pull-requests",
        }),
      ).toBe("https://api.trunk.io/v2/merge-queues/xK9mP2nQ/pull-requests");

      expect(
        resolvePullRequestsEndpoint({
          id: "xK9mP2nQ",
          targetBranch: "main",
          repositoryUrl: "https://github.com/matta/mydoo",
          pullRequestsUrl: "https://evil.example/steal",
        }),
      ).toBe("https://api.trunk.io/v2/merge-queues/xK9mP2nQ/pull-requests");
    });
  });

  describe("findMergeQueue", () => {
    it("follows pagination until matching repo and targetBranch are found", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          makeQueueListResponse(
            [
              {
                id: "q-other-branch",
                targetBranch: "dioxus",
                repositoryUrl: "https://github.com/matta/mydoo",
                pullRequestsUrl:
                  "/v2/merge-queues/q-other-branch/pull-requests",
              },
            ],
            { nextCursor: "cursor-page-2", hasMore: true },
          ),
        )
        .mockResolvedValueOnce(
          makeQueueListResponse([
            {
              id: "q-mydoo-main",
              targetBranch: "main",
              repositoryUrl: "https://github.com/matta/mydoo",
              pullRequestsUrl: "/v2/merge-queues/q-mydoo-main/pull-requests",
            },
          ]),
        );

      const queue = await findMergeQueue(
        "matta/mydoo",
        "main",
        "trunk_v2_test_key",
        { fetchFn: fetchMock, sleepFn: instantSleep },
      );

      expect(queue.id).toBe("q-mydoo-main");
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1]?.[0]).toContain("cursor=cursor-page-2");
    });

    it("throws when no matching queue exists", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(makeQueueListResponse([]));

      await expect(
        findMergeQueue("matta/mydoo", "main", "trunk_v2_test_key", {
          fetchFn: fetchMock,
          sleepFn: instantSleep,
        }),
      ).rejects.toThrow("No Trunk merge queue found");
    });

    it("throws on malformed pagination with hasMore=true and empty cursor", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          makeQueueListResponse([], { nextCursor: "", hasMore: true }),
        );

      await expect(
        findMergeQueue("matta/mydoo", "main", "trunk_v2_test_key", {
          fetchFn: fetchMock,
          sleepFn: instantSleep,
        }),
      ).rejects.toThrow("without a valid nextCursor");
    });

    it("throws a distinct error when exceeding the pagination page cap", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockImplementation(async () =>
          makeQueueListResponse([], { nextCursor: "next", hasMore: true }),
        );

      await expect(
        findMergeQueue("matta/mydoo", "main", "trunk_v2_test_key", {
          fetchFn: fetchMock,
          sleepFn: instantSleep,
        }),
      ).rejects.toThrow("Exceeded 20 pages");
    });

    it("reports context when Trunk returns non-JSON on HTTP 200", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          textResponse("<html>oops</html>", 200, { "x-request-id": "req-200" }),
        );

      await expect(
        findMergeQueue("matta/mydoo", "main", "trunk_v2_test_key", {
          fetchFn: fetchMock,
          sleepFn: instantSleep,
        }),
      ).rejects.toThrow(
        "returned invalid JSON on HTTP 200 (request-id: req-200)",
      );
    });
  });

  describe("submitPullRequestToQueue", () => {
    const queue = {
      id: "xK9mP2nQ",
      targetBranch: "main",
      repositoryUrl: "https://github.com/matta/mydoo",
      pullRequestsUrl: "/v2/merge-queues/xK9mP2nQ/pull-requests",
    };

    it("retries 429 and 503 with exponential backoff and succeeds", async () => {
      const delays: number[] = [];
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(textResponse("rate limited", 429))
        .mockResolvedValueOnce(textResponse("service unavailable", 503))
        .mockResolvedValueOnce(jsonResponse({ number: 749 }, 201));

      const status = await submitPullRequestToQueue(
        queue,
        749,
        "trunk_v2_secret",
        {
          fetchFn: fetchMock,
          sleepFn: async (ms) => {
            delays.push(ms);
          },
          retryDelaysMs: [10, 20, 40],
        },
      );

      expect(status).toBe("enqueued");
      expect(delays).toEqual([10, 20]);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("throws on 409 when error.code is not PR_ALREADY_ENQUEUED", async () => {
      const fetchMock = vi.fn<FetchLike>().mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "MODE_CHANGE_IN_PROGRESS",
              message: "Queue is switching modes",
            },
          },
          409,
        ),
      );

      await expect(
        submitPullRequestToQueue(queue, 749, "trunk_v2_secret", {
          fetchFn: fetchMock,
          sleepFn: instantSleep,
        }),
      ).rejects.toThrow("HTTP 409");
    });

    it("throws on plain-text 409 and truncates oversized error bodies", async () => {
      const hugeBody = "x".repeat(2_000);
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(textResponse(hugeBody, 409));

      await expect(
        submitPullRequestToQueue(queue, 749, "trunk_v2_secret", {
          fetchFn: fetchMock,
          sleepFn: instantSleep,
        }),
      ).rejects.toThrow(`HTTP 409: ${"x".repeat(1_000)}...`);
    });
  });

  describe("enqueueEligibleRenovatePr", () => {
    it("enqueues an eligible Renovate PR after CI passes with expected headers", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload()))
        .mockResolvedValueOnce(makeQueueListResponse())
        .mockResolvedValueOnce(jsonResponse({ number: 749 }, 201));

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749, 749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "enqueued",
        results: [{ status: "enqueued", prNumber: 749, queueId: "xK9mP2nQ" }],
        skipped: [],
      });

      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
        Accept: "application/vnd.github+json",
        Authorization: "Bearer gh-token",
        "User-Agent": "mydoo-enqueue-renovate-pr",
        "X-GitHub-Api-Version": "2022-11-28",
      });
      expect(fetchMock.mock.calls[2]?.[0]).toBe(
        "https://api.trunk.io/v2/merge-queues/xK9mP2nQ/pull-requests",
      );
      expect(fetchMock.mock.calls[2]?.[1]?.body).toBe(
        JSON.stringify({ number: 749 }),
      );
    });

    it("matches labels case-insensitively", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse(
            makePrPayload({ labels: [{ name: "Renovate-Merge-Queue" }] }),
          ),
        )
        .mockResolvedValueOnce(makeQueueListResponse())
        .mockResolvedValueOnce(jsonResponse({ number: 749 }, 201));

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome.status).toBe("enqueued");
    });

    it("falls back to GitHub PR lookup with per_page=100 and filters headSha", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse([
            makePrPayload({
              number: 748,
              head: { sha: "stale-sha", repo: { full_name: "matta/mydoo" } },
            }),
            makePrPayload({ number: 749 }),
          ]),
        )
        .mockResolvedValueOnce(makeQueueListResponse())
        .mockResolvedValueOnce(jsonResponse({ number: 749 }, 201));

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "enqueued",
        results: [{ status: "enqueued", prNumber: 749, queueId: "xK9mP2nQ" }],
        skipped: [],
      });
      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        "https://api.github.com/repos/matta/mydoo/pulls?state=open&head=matta%3Arenovate%2Fanyhow-1.x-lockfile&per_page=100",
      );
    });

    it("skips when no open PR matches headBranch and headSha", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse([]));

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/gone",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "skipped",
        reason: "No open pull request found for renovate/gone at abc123",
      });
    });

    it("enqueues all eligible PRs and records ineligible siblings", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse(makePrPayload({ number: 748, base: { ref: "dioxus" } })),
        )
        .mockResolvedValueOnce(jsonResponse(makePrPayload({ number: 749 })))
        .mockResolvedValueOnce(jsonResponse(makePrPayload({ number: 750 })))
        .mockResolvedValueOnce(makeQueueListResponse())
        .mockResolvedValueOnce(jsonResponse({ number: 749 }, 201))
        .mockResolvedValueOnce(
          jsonResponse(
            {
              error: {
                code: "PR_ALREADY_ENQUEUED",
                message: "Already enqueued",
              },
            },
            409,
          ),
        );

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [748, 749, 750],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "enqueued",
        results: [
          { status: "enqueued", prNumber: 749, queueId: "xK9mP2nQ" },
          { status: "already_enqueued", prNumber: 750, queueId: "xK9mP2nQ" },
        ],
        skipped: [
          "PR #748 targets 'dioxus', not an allowed merge queue branch (main)",
        ],
      });
      // Queue lookup should be cached across PRs targeting `main`.
      expect(fetchMock).toHaveBeenCalledTimes(6);
    });

    it("skips PRs targeting non-main branches like dioxus", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse(makePrPayload({ base: { ref: "dioxus" } })),
        );

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "skipped",
        reason:
          "PR #749 targets 'dioxus', not an allowed merge queue branch (main)",
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("skips non-Renovate PRs without requiring TRUNK_MERGE_QUEUE_API_KEY", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse(makePrPayload({ user: { login: "matta" } })),
        );

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/something",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "skipped",
        reason: "PR #749 author is matta, not renovate[bot]",
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("skips draft and closed PRs with clear reasons", async () => {
      const draftFetch = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload({ draft: true })));
      const draftOutcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: draftFetch,
        sleepFn: instantSleep,
        log: () => {},
      });
      expect(draftOutcome).toEqual({
        status: "skipped",
        reason: "PR #749 is a draft",
      });

      const closedFetch = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse(makePrPayload({ state: "closed" })),
        );
      const closedOutcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: closedFetch,
        sleepFn: instantSleep,
        log: () => {},
      });
      expect(closedOutcome).toEqual({
        status: "skipped",
        reason: "PR #749 is not open (state=closed)",
      });
    });

    it("skips Renovate PRs that do not carry the merge-queue label", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload({ labels: [] })));

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/major-update",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "skipped",
        reason: "PR #749 does not have label 'renovate-merge-queue'",
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("skips Renovate PRs when head SHA advanced after the CI run", async () => {
      const fetchMock = vi.fn<FetchLike>().mockResolvedValueOnce(
        jsonResponse(
          makePrPayload({
            head: { sha: "def456", repo: { full_name: "matta/mydoo" } },
          }),
        ),
      );

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        sleepFn: instantSleep,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "skipped",
        reason: "PR #749 head SHA moved from abc123 to def456",
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("skips fork PRs and deleted-fork PRs", async () => {
      const forkFetch = vi.fn<FetchLike>().mockResolvedValueOnce(
        jsonResponse(
          makePrPayload({
            head: { sha: "abc123", repo: { full_name: "attacker/mydoo" } },
          }),
        ),
      );
      const forkOutcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: forkFetch,
        sleepFn: instantSleep,
        log: () => {},
      });
      expect(forkOutcome).toEqual({
        status: "skipped",
        reason:
          "PR #749 head repository (attacker/mydoo) does not match matta/mydoo",
      });

      const deletedForkFetch = vi.fn<FetchLike>().mockResolvedValueOnce(
        jsonResponse(
          makePrPayload({
            head: { sha: "abc123", repo: null },
          }),
        ),
      );
      const deletedForkOutcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: deletedForkFetch,
        sleepFn: instantSleep,
        log: () => {},
      });
      expect(deletedForkOutcome).toEqual({
        status: "skipped",
        reason: "PR #749 head repository (unknown) does not match matta/mydoo",
      });
    });

    it("throws a clear error when an eligible PR is found but the API key is missing", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload()));

      await expect(
        enqueueEligibleRenovatePr({
          repository: "matta/mydoo",
          headBranch: "renovate/anyhow-1.x-lockfile",
          headSha: "abc123",
          workflowRunPullRequestNumbers: [749],
          githubToken: "gh-token",
          trunkApiKey: "",
          fetchFn: fetchMock,
          sleepFn: instantSleep,
          log: () => {},
        }),
      ).rejects.toThrow("TRUNK_MERGE_QUEUE_API_KEY");
    });

    it("surfaces GitHub API errors including x-github-request-id", async () => {
      const fetchMock = vi.fn<FetchLike>().mockResolvedValueOnce(
        jsonResponse({ message: "Forbidden" }, 403, {
          "x-github-request-id": "gh-req-99",
        }),
      );

      await expect(
        enqueueEligibleRenovatePr({
          repository: "matta/mydoo",
          headBranch: "renovate/anyhow-1.x-lockfile",
          headSha: "abc123",
          workflowRunPullRequestNumbers: [749],
          githubToken: "gh-token",
          trunkApiKey: "trunk_v2_secret",
          fetchFn: fetchMock,
          sleepFn: instantSleep,
          log: () => {},
        }),
      ).rejects.toThrow("GitHub API returned HTTP 403 (request-id: gh-req-99)");
    });

    it("surfaces HTTP status and request-id on Trunk API errors", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload()))
        .mockResolvedValueOnce(makeQueueListResponse())
        .mockResolvedValueOnce(
          jsonResponse(
            {
              error: {
                code: "INSUFFICIENT_PERMISSIONS",
                message: "Missing Merge and cancel PRs permission",
              },
            },
            403,
            { "x-request-id": "req-12345" },
          ),
        );

      await expect(
        enqueueEligibleRenovatePr({
          repository: "matta/mydoo",
          headBranch: "renovate/anyhow-1.x-lockfile",
          headSha: "abc123",
          workflowRunPullRequestNumbers: [749],
          githubToken: "gh-token",
          trunkApiKey: "trunk_v2_secret",
          fetchFn: fetchMock,
          sleepFn: instantSleep,
          log: () => {},
        }),
      ).rejects.toThrow("HTTP 403 (request-id: req-12345)");
    });
  });
});
