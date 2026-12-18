import { describe, expect, it, vi } from "vitest";
import {
  enqueueEligibleRenovatePr,
  type FetchLike,
  findMergeQueue,
  normalizeRepoUrl,
  parseWorkflowRunPullRequestNumbers,
  RENOVATE_BOT_LOGIN,
  RENOVATE_MERGE_QUEUE_LABEL,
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

describe("enqueue-renovate-pr", () => {
  describe("normalizeRepoUrl", () => {
    it("normalizes casing, trailing slashes, and .git suffix", () => {
      expect(normalizeRepoUrl("https://GitHub.com/Matta/Mydoo.git/")).toBe(
        "https://github.com/matta/mydoo",
      );
    });
  });

  describe("parseWorkflowRunPullRequestNumbers", () => {
    it("extracts positive integer PR numbers", () => {
      expect(
        parseWorkflowRunPullRequestNumbers(
          '[{"number": 749}, {"number": 750}]',
        ),
      ).toEqual([749, 750]);
    });

    it("returns an empty array for empty input", () => {
      expect(parseWorkflowRunPullRequestNumbers("")).toEqual([]);
      expect(parseWorkflowRunPullRequestNumbers("[]")).toEqual([]);
    });
  });

  describe("findMergeQueue", () => {
    it("follows pagination until the matching repository and target branch are found", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse({
            data: [
              {
                id: "q-other",
                targetBranch: "main",
                repositoryUrl: "https://github.com/matta/other-repo",
                pullRequestsUrl: "/v2/merge-queues/q-other/pull-requests",
              },
            ],
            nextCursor: "cursor-page-2",
            hasMore: true,
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            data: [
              {
                id: "q-mydoo-main",
                targetBranch: "main",
                repositoryUrl: "https://github.com/matta/mydoo",
                pullRequestsUrl: "/v2/merge-queues/q-mydoo-main/pull-requests",
              },
            ],
            nextCursor: null,
            hasMore: false,
          }),
        );

      const queue = await findMergeQueue(
        "matta/mydoo",
        "main",
        "trunk_v2_test_key",
        fetchMock,
      );

      expect(queue.id).toBe("q-mydoo-main");
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1]?.[0]).toContain("cursor=cursor-page-2");
    });
  });

  describe("enqueueEligibleRenovatePr", () => {
    it("enqueues an eligible Renovate PR after CI passes", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload()))
        .mockResolvedValueOnce(
          jsonResponse({
            data: [
              {
                id: "xK9mP2nQ",
                targetBranch: "main",
                repositoryUrl: "https://github.com/matta/mydoo",
                pullRequestsUrl: "/v2/merge-queues/xK9mP2nQ/pull-requests",
              },
            ],
            nextCursor: null,
            hasMore: false,
          }),
        )
        .mockResolvedValueOnce(jsonResponse({ number: 749 }, 201));

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "enqueued",
        prNumber: 749,
        queueId: "xK9mP2nQ",
      });

      const postCall = fetchMock.mock.calls[2];
      expect(postCall?.[0]).toBe(
        "https://api.trunk.io/v2/merge-queues/xK9mP2nQ/pull-requests",
      );
      expect(postCall?.[1]).toEqual({
        method: "POST",
        headers: {
          Authorization: "Bearer trunk_v2_secret",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ number: 749 }),
      });
    });

    it("falls back to GitHub PR lookup when workflow_run.pull_requests is empty", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse([makePrPayload()]))
        .mockResolvedValueOnce(
          jsonResponse({
            data: [
              {
                id: "xK9mP2nQ",
                targetBranch: "main",
                repositoryUrl: "https://github.com/matta/mydoo",
                pullRequestsUrl: "/v2/merge-queues/xK9mP2nQ/pull-requests",
              },
            ],
            nextCursor: null,
            hasMore: false,
          }),
        )
        .mockResolvedValueOnce(jsonResponse({ number: 749 }, 201));

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "renovate/anyhow-1.x-lockfile",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [],
        githubToken: "gh-token",
        trunkApiKey: "trunk_v2_secret",
        fetchFn: fetchMock,
        log: () => {},
      });

      expect(outcome.status).toBe("enqueued");
      expect(fetchMock.mock.calls[0]?.[0]).toBe(
        "https://api.github.com/repos/matta/mydoo/pulls?state=open&head=matta%3Arenovate%2Fanyhow-1.x-lockfile",
      );
    });

    it("treats 409 PR_ALREADY_ENQUEUED as idempotent success", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload()))
        .mockResolvedValueOnce(
          jsonResponse({
            data: [
              {
                id: "xK9mP2nQ",
                targetBranch: "main",
                repositoryUrl: "https://github.com/matta/mydoo",
                pullRequestsUrl: "/v2/merge-queues/xK9mP2nQ/pull-requests",
              },
            ],
            nextCursor: null,
            hasMore: false,
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse(
            {
              error: {
                code: "PR_ALREADY_ENQUEUED",
                message: "This pull request is already enqueued",
              },
            },
            409,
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
        log: () => {},
      });

      expect(outcome).toEqual({
        status: "already_enqueued",
        prNumber: 749,
        queueId: "xK9mP2nQ",
      });
    });

    it("skips non-Renovate PRs without requiring TRUNK_MERGE_QUEUE_API_KEY", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(
          jsonResponse(makePrPayload({ user: { login: "matta" } })),
        );

      const outcome = await enqueueEligibleRenovatePr({
        repository: "matta/mydoo",
        headBranch: "feat/something",
        headSha: "abc123",
        workflowRunPullRequestNumbers: [749],
        githubToken: "gh-token",
        trunkApiKey: "",
        fetchFn: fetchMock,
        log: () => {},
      });

      expect(outcome.status).toBe("skipped");
      expect(fetchMock).toHaveBeenCalledTimes(1);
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
        log: () => {},
      });

      expect(outcome.status).toBe("skipped");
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
        log: () => {},
      });

      expect(outcome.status).toBe("skipped");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("skips fork PRs even if labeled", async () => {
      const fetchMock = vi.fn<FetchLike>().mockResolvedValueOnce(
        jsonResponse(
          makePrPayload({
            head: { sha: "abc123", repo: { full_name: "attacker/mydoo" } },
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
        log: () => {},
      });

      expect(outcome.status).toBe("skipped");
      expect(fetchMock).toHaveBeenCalledTimes(1);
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
          log: () => {},
        }),
      ).rejects.toThrow("TRUNK_MERGE_QUEUE_API_KEY");
    });

    it("surfaces HTTP status and X-Request-Id on Trunk API errors", async () => {
      const fetchMock = vi
        .fn<FetchLike>()
        .mockResolvedValueOnce(jsonResponse(makePrPayload()))
        .mockResolvedValueOnce(
          jsonResponse({
            data: [
              {
                id: "xK9mP2nQ",
                targetBranch: "main",
                repositoryUrl: "https://github.com/matta/mydoo",
                pullRequestsUrl: "/v2/merge-queues/xK9mP2nQ/pull-requests",
              },
            ],
            nextCursor: null,
            hasMore: false,
          }),
        )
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
          log: () => {},
        }),
      ).rejects.toThrow("HTTP 403 (x-request-id: req-12345)");
    });
  });
});
