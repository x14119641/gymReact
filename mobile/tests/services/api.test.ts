import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
  isCancel,
} from "axios";
import { api } from "@/src/services/api";
import { setAuthRuntime, type Tokens } from "@/src/services/authRuntime";
import { getSessionRefresh } from "@/src/services/authRefresh";
import { loadMe as loadUserRequest } from "@/src/services/auth";
import { loadMyProfile as loadProfileRequest } from "@/src/services/profile";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

function response(
  config: InternalAxiosRequestConfig,
  status = 200,
  data: unknown = { ok: true },
): AxiosResponse {
  return {
    config,
    data,
    status,
    statusText: status === 200 ? "OK" : "Unauthorized",
    headers: {},
  };
}

const originalAdapter = api.defaults.adapter;
const adapter = jest.fn<AxiosAdapter>();

let tokens: Tokens;

const logout = jest.fn(() => {
  tokens = {
    access: null,
    refresh: null,
    hydrated: true,
    sessionGeneration: tokens.sessionGeneration + 1,
  };
});

const setTokens = jest.fn((access: string, refresh?: string | null) => {
  tokens = {
    ...tokens,
    access,
    refresh: refresh ?? tokens.refresh,
  };
});

function unauthorized(config: InternalAxiosRequestConfig) {
  return new AxiosError(
    "Unauthorized",
    "ERR_BAD_REQUEST",
    config,
    undefined,
    response(config, 401),
  );
}

function refreshResponse(access: string) {
  return response({ headers: new AxiosHeaders() }, 200, {
    access_token: access,
  });
}

function queueRefresh() {
  const pending = deferred<AxiosResponse>();
  jest.mocked(axios.post).mockReturnValueOnce(pending.promise);
  return pending;
}

function expireInitialTokens() {
  adapter.mockImplementation(async (config) => {
    const authorization = config.headers.get("Authorization");

    if (
      authorization === "Bearer access-a" ||
      authorization === "Bearer access-b"
    ) {
      throw unauthorized(config);
    }

    return response(config);
  });
}

async function flushRequests() {
  // Let the existing promise continuations run before inspecting concurrency.
  await new Promise<void>((resolve) => setImmediate(resolve));
}

beforeEach(() => {
  tokens = {
    access: "access-a",
    refresh: "refresh-a",
    hydrated: true,
    sessionGeneration: 1,
  };

  logout.mockClear();
  setTokens.mockClear();
  adapter.mockReset();
  api.defaults.adapter = adapter;

  setAuthRuntime({
    getTokens: () => tokens,
    logout,
    setTokens,
  });

  // Prevent real network access if the old interceptor attempts refresh.
  jest.spyOn(axios, "post").mockResolvedValue(
    response({ headers: new AxiosHeaders() }, 200, {
      access_token: "unexpected-refresh",
    }),
  );
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

function replaceAccount() {
  tokens = {
    access: "access-b",
    refresh: "refresh-b",
    hydrated: true,
    sessionGeneration: tokens.sessionGeneration + 1,
  };
}

function queueRequest() {
  const started = deferred<InternalAxiosRequestConfig>();
  const pending = deferred<AxiosResponse>();

  adapter.mockImplementationOnce((config) => {
    started.resolve(config);
    return pending.promise;
  });

  return { started, pending };
}

function expectCanceled(result: PromiseSettledResult<AxiosResponse>) {
  expect(result.status).toBe("rejected");

  if (result.status === "rejected") {
    expect(isCancel(result.reason)).toBe(true);
  }
}

describe("API request ownership", () => {
  test("captures the initiating account before an immediate replacement", async () => {
    const { started, pending } = queueRequest();

    const result = Promise.allSettled([api.get("/users/me")]);
    replaceAccount();

    const config = await started.promise;
    pending.resolve(response(config));

    const [settled] = await result;

    expect(config.headers.get("Authorization")).toBe("Bearer access-a");
    expectCanceled(settled);
    expect(axios.post).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  test.each(["success", "401", "network failure"] as const)(
    "rejects a stale %s without changing the current session",
    async (outcome) => {
      const { started, pending } = queueRequest();
      const result = Promise.allSettled([api.get("/users/me")]);
      const config = await started.promise;

      replaceAccount();
      const current = { ...tokens };

      if (outcome === "success") {
        pending.resolve(response(config));
      } else if (outcome === "401") {
        pending.reject(
          new AxiosError(
            "Unauthorized",
            "ERR_BAD_REQUEST",
            config,
            undefined,
            response(config, 401),
          ),
        );
      } else {
        pending.reject(new AxiosError("Network error", "ERR_NETWORK", config));
      }

      const [settled] = await result;

      expectCanceled(settled);
      expect(tokens).toEqual(current);
      expect(axios.post).not.toHaveBeenCalled();
      expect(logout).not.toHaveBeenCalled();
      expect(setTokens).not.toHaveBeenCalled();
    },
  );

  test("does not resend an old request using another account's credentials", async () => {
    const { started, pending } = queueRequest();
    const first = api.get("/users/me");
    const config = await started.promise;

    pending.resolve(response(config));
    await first;

    replaceAccount();

    // If incorrectly dispatched, finish immediately rather than use a network.
    adapter.mockImplementationOnce(async (retry) => response(retry));

    const [settled] = await Promise.allSettled([api(config)]);

    expectCanceled(settled);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(axios.post).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  test("rejects concurrent old responses after account replacement", async () => {
    const first = queueRequest();
    const second = queueRequest();

    const results = Promise.allSettled([
      api.get("/users/me"),
      api.get("/profile/me"),
    ]);

    const [firstConfig, secondConfig] = await Promise.all([
      first.started.promise,
      second.started.promise,
    ]);

    replaceAccount();
    const current = { ...tokens };

    first.pending.resolve(response(firstConfig));
    second.pending.reject(
      new AxiosError(
        "Unauthorized",
        "ERR_BAD_REQUEST",
        secondConfig,
        undefined,
        response(secondConfig, 401),
      ),
    );

    for (const result of await results) {
      expectCanceled(result);
    }

    expect(tokens).toEqual(current);
    expect(axios.post).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
    expect(setTokens).not.toHaveBeenCalled();
  });
  test("returns a current-session response with the correct authorization header", async () => {
    const { started, pending } = queueRequest();
    const current = { ...tokens };

    const request = api.get("/users/me");
    const config = await started.promise;
    const user = {
      id: 1,
      email: "a@example.com",
      username: "account-a",
    };

    pending.resolve(response(config, 200, user));

    const received = await request;

    expect(received.status).toBe(200);
    expect(received.data).toEqual(user);
    expect(config.headers.get("Authorization")).toBe("Bearer access-a");
    expect(tokens).toEqual(current);
    expect(axios.post).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
    expect(setTokens).not.toHaveBeenCalled();
  });
});

describe("refresh session ownership", () => {
  test("concurrent requests share refresh and preserve the session generation", async () => {
    expireInitialTokens();
    const pending = queueRefresh();
    const generation = tokens.sessionGeneration;

    const results = Promise.allSettled([
      api.get("/users/me"),
      api.get("/profile/me"),
    ]);

    await flushRequests();
    const refreshCountWhilePending = jest.mocked(axios.post).mock.calls.length;

    pending.resolve(refreshResponse("refreshed-a"));
    const settled = await results;

    expect(refreshCountWhilePending).toBe(1);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(jest.mocked(axios.post).mock.calls[0][1]).toEqual({
      refresh_token: "refresh-a",
    });

    expect(settled.map((result) => result.status)).toEqual([
      "fulfilled",
      "fulfilled",
    ]);
    expect(adapter).toHaveBeenCalledTimes(4);
    expect(
      adapter.mock.calls
        .slice(2)
        .map(([config]) => config.headers.get("Authorization")),
    ).toEqual(["Bearer refreshed-a", "Bearer refreshed-a"]);

    expect(tokens).toEqual({
      access: "refreshed-a",
      refresh: "refresh-a",
      hydrated: true,
      sessionGeneration: generation,
    });
    expect(setTokens).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
  });

  test("an explicitly rejected current refresh ends the session once", async () => {
    expireInitialTokens();
    const pending = queueRefresh();

    const results = Promise.allSettled([
      api.get("/users/me"),
      api.get("/profile/me"),
    ]);

    await flushRequests();
    pending.reject(unauthorized({ headers: new AxiosHeaders() }));

    const settled = await results;

    expect(settled.map((result) => result.status)).toEqual([
      "rejected",
      "rejected",
    ]);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(setTokens).not.toHaveBeenCalled();
    expect(adapter).toHaveBeenCalledTimes(2);
  });

  test.each(["success", "failure"] as const)(
    "ignores late refresh %s and cancels its old waiting requests",
    async (outcome) => {
      expireInitialTokens();
      const pending = queueRefresh();

      const results = Promise.allSettled([
        api.get("/users/me"),
        api.get("/profile/me"),
      ]);

      await flushRequests();
      replaceAccount();
      const current = { ...tokens };

      if (outcome === "success") {
        pending.resolve(refreshResponse("refreshed-a"));
      } else {
        pending.reject(unauthorized({ headers: new AxiosHeaders() }));
      }

      for (const result of await results) {
        expectCanceled(result);
      }

      expect(tokens).toEqual(current);
      expect(setTokens).not.toHaveBeenCalled();
      expect(logout).not.toHaveBeenCalled();
      expect(adapter).toHaveBeenCalledTimes(2);
    },
  );

  test.each(["success", "failure"] as const)(
    "a new session has an independent refresh when the old refresh ends with %s",
    async (outcome) => {
      expireInitialTokens();
      const oldRefresh = queueRefresh();
      const newRefresh = queueRefresh();

      const oldResults = Promise.allSettled([
        api.get("/old/user"),
        api.get("/old/profile"),
      ]);

      await flushRequests();
      replaceAccount();
      const generation = tokens.sessionGeneration;

      const newResults = Promise.allSettled([api.get("/new/user")]);

      await flushRequests();
      const refreshCountBeforeOldCompletion = jest.mocked(axios.post).mock.calls
        .length;

      if (outcome === "success") {
        oldRefresh.resolve(refreshResponse("refreshed-a"));
      } else {
        oldRefresh.reject(unauthorized({ headers: new AxiosHeaders() }));
      }

      const oldSettled = await oldResults;

      // Old completion must not remove the new session's pending refresh.
      const anotherNewResult = Promise.allSettled([api.get("/new/profile")]);

      await flushRequests();
      const refreshCountAfterOldCompletion = jest.mocked(axios.post).mock.calls
        .length;

      newRefresh.resolve(refreshResponse("refreshed-b"));

      const newSettled = [...(await newResults), ...(await anotherNewResult)];

      expect(refreshCountBeforeOldCompletion).toBe(2);
      expect(refreshCountAfterOldCompletion).toBe(2);
      expect(axios.post).toHaveBeenCalledTimes(2);
      expect(jest.mocked(axios.post).mock.calls.map((call) => call[1])).toEqual(
        [{ refresh_token: "refresh-a" }, { refresh_token: "refresh-b" }],
      );

      for (const result of oldSettled) {
        expectCanceled(result);
      }
      expect(newSettled.map((result) => result.status)).toEqual([
        "fulfilled",
        "fulfilled",
      ]);

      expect(adapter).toHaveBeenCalledTimes(6);
      expect(tokens).toEqual({
        access: "refreshed-b",
        refresh: "refresh-b",
        hydrated: true,
        sessionGeneration: generation,
      });
      expect(setTokens).toHaveBeenCalledTimes(1);
      expect(logout).not.toHaveBeenCalled();
    },
  );

  test.each(["success", "failure"] as const)(
    "preserves the completed new refresh when the old refresh later ends with %s",
    async (outcome) => {
      expireInitialTokens();
      const oldRefresh = queueRefresh();
      const newRefresh = queueRefresh();

      const oldResults = Promise.allSettled([
        api.get("/old/user"),
        api.get("/old/profile"),
      ]);

      await flushRequests();
      replaceAccount();
      const generation = tokens.sessionGeneration;

      let newRequestsFinished = false;
      const newResults = Promise.allSettled([
        api.get("/new/user"),
        api.get("/new/profile"),
      ]).then((results) => {
        newRequestsFinished = true;
        return results;
      });

      await flushRequests();
      newRefresh.resolve(refreshResponse("refreshed-b"));
      await flushRequests();

      // Capture this before allowing the obsolete refresh to finish.
      const finishedBeforeOldRefresh = newRequestsFinished;
      const credentialsAfterNewRefresh = { ...tokens };

      if (outcome === "success") {
        oldRefresh.resolve(refreshResponse("refreshed-a"));
      } else {
        oldRefresh.reject(unauthorized({ headers: new AxiosHeaders() }));
      }

      const [oldSettled, newSettled] = await Promise.all([
        oldResults,
        newResults,
      ]);

      expect(finishedBeforeOldRefresh).toBe(true);
      expect(credentialsAfterNewRefresh).toEqual({
        access: "refreshed-b",
        refresh: "refresh-b",
        hydrated: true,
        sessionGeneration: generation,
      });
      expect(tokens).toEqual(credentialsAfterNewRefresh);

      for (const result of oldSettled) {
        expectCanceled(result);
      }

      expect(newSettled.map((result) => result.status)).toEqual([
        "fulfilled",
        "fulfilled",
      ]);
      expect(axios.post).toHaveBeenCalledTimes(2);
      expect(setTokens).toHaveBeenCalledTimes(1);
      expect(logout).not.toHaveBeenCalled();
      expect(adapter).toHaveBeenCalledTimes(6);
    },
  );
});

describe("refresh failure policy", () => {
  test.each([
    { name: "network failure", code: "ERR_NETWORK", status: undefined },
    { name: "timeout", code: "ECONNABORTED", status: undefined },
    { name: "timeout with ETIMEDOUT", code: "ETIMEDOUT", status: undefined },
    { name: "server error", code: "ERR_BAD_RESPONSE", status: 500 },
    { name: "service unavailable", code: "ERR_BAD_RESPONSE", status: 503 },
    { name: "rate limit", code: "ERR_BAD_REQUEST", status: 429 },
    { name: "bad request", code: "ERR_BAD_REQUEST", status: 400 },
    { name: "forbidden", code: "ERR_BAD_REQUEST", status: 403 },
    { name: "validation error", code: "ERR_BAD_REQUEST", status: 422 },
  ])(
    "$name preserves credentials, settles callers and allows later recovery",
    async ({ name, code, status }) => {
      expireInitialTokens();
      const pending = queueRefresh();
      const before = { ...tokens };
      const config = { headers: new AxiosHeaders() };
      const failure = new AxiosError(
        name,
        code,
        config,
        undefined,
        status === undefined ? undefined : response(config, status),
      );

      const results = Promise.allSettled([
        api.get("/users/me"),
        api.get("/profile/me"),
      ]);

      await flushRequests();
      pending.reject(failure);

      const settled = await results;

      expect(settled).toEqual([
        { status: "rejected", reason: failure },
        { status: "rejected", reason: failure },
      ]);
      expect(tokens).toEqual(before);
      expect(logout).not.toHaveBeenCalled();
      expect(setTokens).not.toHaveBeenCalled();
      expect(adapter).toHaveBeenCalledTimes(2);
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/auth/refresh"),
        { refresh_token: "refresh-a" },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 15_000,
        },
      );

      // A new request may try again; the failed requests did not loop.
      jest
        .mocked(axios.post)
        .mockResolvedValueOnce(refreshResponse("recovered-a"));

      await expect(api.get("/users/me")).resolves.toMatchObject({
        status: 200,
      });

      expect(axios.post).toHaveBeenCalledTimes(2);
      expect(adapter).toHaveBeenCalledTimes(4);
      expect(setTokens).toHaveBeenCalledTimes(1);
      expect(logout).not.toHaveBeenCalled();
      expect(tokens).toEqual({
        ...before,
        access: "recovered-a",
      });
    },
  );

  test.each([
    { name: "null body", data: null },
    { name: "array body", data: [] },
    { name: "string body", data: "invalid" },
    { name: "missing access token", data: {} },
    { name: "null access token", data: { access_token: null } },
    { name: "numeric access token", data: { access_token: 123 } },
    { name: "empty access token", data: { access_token: "" } },
    { name: "blank access token", data: { access_token: "   " } },
    {
      name: "null refresh token",
      data: { access_token: "new-a", refresh_token: null },
    },
    {
      name: "numeric refresh token",
      data: { access_token: "new-a", refresh_token: 123 },
    },
    {
      name: "empty refresh token",
      data: { access_token: "new-a", refresh_token: "" },
    },
    {
      name: "blank refresh token",
      data: { access_token: "new-a", refresh_token: "   " },
    },
  ])(
    "$name rejects all callers without applying credentials",
    async ({ data }) => {
      expireInitialTokens();
      const pending = queueRefresh();
      const before = { ...tokens };

      const results = Promise.allSettled([
        api.get("/users/me"),
        api.get("/profile/me"),
      ]);

      await flushRequests();
      pending.resolve(response({ headers: new AxiosHeaders() }, 200, data));

      const settled = await results;

      expect(settled.map((result) => result.status)).toEqual([
        "rejected",
        "rejected",
      ]);

      for (const result of settled) {
        if (result.status === "rejected") {
          expect(result.reason).toEqual(new Error("Invalid refresh response"));
        }
      }

      expect(tokens).toEqual(before);
      expect(logout).not.toHaveBeenCalled();
      expect(setTokens).not.toHaveBeenCalled();
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(adapter).toHaveBeenCalledTimes(2);

      jest
        .mocked(axios.post)
        .mockResolvedValueOnce(refreshResponse("recovered-a"));

      await expect(api.get("/users/me")).resolves.toMatchObject({
        status: 200,
      });

      expect(axios.post).toHaveBeenCalledTimes(2);
      expect(tokens).toEqual({ ...before, access: "recovered-a" });
      expect(logout).not.toHaveBeenCalled();
    },
  );

  test.each(["not hydrated", "missing refresh token"] as const)(
    "%s rejects without clearing the session",
    async (condition) => {
      tokens = {
        ...tokens,
        hydrated: condition !== "not hydrated",
        refresh: condition === "missing refresh token" ? null : "refresh-a",
      };
      const before = { ...tokens };

      adapter.mockImplementation(async (config) => {
        throw unauthorized(config);
      });

      await expect(api.get("/users/me")).rejects.toThrow(
        "No refresh token is available",
      );

      expect(tokens).toEqual(before);
      expect(axios.post).not.toHaveBeenCalled();
      expect(logout).not.toHaveBeenCalled();
      expect(setTokens).not.toHaveBeenCalled();
    },
  );

  test("accepts a valid replacement refresh token", async () => {
    expireInitialTokens();
    const before = { ...tokens };

    jest.mocked(axios.post).mockResolvedValueOnce(
      response({ headers: new AxiosHeaders() }, 200, {
        access_token: "new-a",
        refresh_token: "new-refresh-a",
      }),
    );

    await expect(api.get("/users/me")).resolves.toMatchObject({
      status: 200,
    });

    expect(tokens).toEqual({
      ...before,
      access: "new-a",
      refresh: "new-refresh-a",
    });
    expect(setTokens).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
  });

  test("a token-application error is not refresh credential rejection", async () => {
    expireInitialTokens();
    const before = { ...tokens };
    const failure = unauthorized({ headers: new AxiosHeaders() });

    jest.mocked(axios.post).mockResolvedValueOnce(refreshResponse("new-a"));
    setTokens.mockImplementationOnce(() => {
      throw failure;
    });

    await expect(api.get("/users/me")).rejects.toBe(failure);

    expect(tokens).toEqual(before);
    expect(logout).not.toHaveBeenCalled();
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  test("a repeated resource 401 stops after one refresh and one retry", async () => {
    adapter.mockImplementation(async (config) => {
      throw unauthorized(config);
    });
    jest.mocked(axios.post).mockResolvedValueOnce(refreshResponse("new-a"));

    await expect(api.get("/users/me")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(logout).not.toHaveBeenCalled();
  });
});

describe("delayed 401 recovery", () => {
  test.each(["success", "401"] as const)(
    "delayed requests reuse the refreshed token and stop after retry %s",
    async (retryOutcome) => {
      expireInitialTokens();
      jest
        .mocked(axios.post)
        .mockResolvedValueOnce(refreshResponse("refreshed-a"));

      const first = queueRequest();
      const second = queueRequest();
      const generation = tokens.sessionGeneration;

      const results = Promise.allSettled([
        api.get("/delayed/first"),
        api.get("/delayed/second"),
      ]);

      const [firstConfig, secondConfig] = await Promise.all([
        first.started.promise,
        second.started.promise,
      ]);

      expect(firstConfig.headers.get("Authorization")).toBe("Bearer access-a");
      expect(secondConfig.headers.get("Authorization")).toBe("Bearer access-a");

      // Finish another request's refresh before delivering the late 401s.
      await expect(api.get("/refresh-trigger")).resolves.toMatchObject({
        status: 200,
      });

      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(tokens.access).toBe("refreshed-a");
      const afterRefresh = { ...tokens };

      const retryHeaders: unknown[] = [];

      adapter.mockImplementation(async (config) => {
        retryHeaders.push(config.headers.get("Authorization"));

        if (retryOutcome === "401") {
          throw unauthorized(config);
        }

        return response(config);
      });

      first.pending.reject(unauthorized(firstConfig));
      second.pending.reject(unauthorized(secondConfig));

      const settled = await results;

      expect(settled.map((result) => result.status)).toEqual(
        retryOutcome === "success"
          ? ["fulfilled", "fulfilled"]
          : ["rejected", "rejected"],
      );

      if (retryOutcome === "401") {
        for (const result of settled) {
          if (result.status === "rejected") {
            expect(result.reason).toMatchObject({
              response: { status: 401 },
            });
          }
        }
      }

      expect(retryHeaders).toEqual([
        "Bearer refreshed-a",
        "Bearer refreshed-a",
      ]);
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(setTokens).toHaveBeenCalledTimes(1);
      expect(logout).not.toHaveBeenCalled();
      expect(tokens).toEqual(afterRefresh);
      expect(tokens.sessionGeneration).toBe(generation);

      // Two delayed originals, the triggering request and its retry,
      // then one retry for each delayed request.
      expect(adapter).toHaveBeenCalledTimes(6);
    },
  );
});

describe("shared refresh service", () => {
  test.each(["direct", "api"] as const)(
    "%s caller starts the refresh shared by both entry points",
    async (firstCaller) => {
      const baseURL = api.defaults.baseURL;
      if (!baseURL) throw new Error("API base URL is missing");

      expireInitialTokens();
      const pending = queueRefresh();
      const before = { ...tokens };

      const startDirect = () =>
        Promise.allSettled([
          getSessionRefresh(baseURL, before.sessionGeneration),
        ]);

      const startApi = () => Promise.allSettled([api.get("/users/me")]);

      const first = firstCaller === "direct" ? startDirect() : startApi();

      await flushRequests();

      const second = firstCaller === "direct" ? startApi() : startDirect();

      await flushRequests();
      const refreshCountWhilePending = jest.mocked(axios.post).mock.calls
        .length;

      pending.resolve(refreshResponse("shared-access"));
      const settled = await Promise.all([first, second]);

      expect(refreshCountWhilePending).toBe(1);
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(settled.map(([result]) => result.status)).toEqual([
        "fulfilled",
        "fulfilled",
      ]);

      expect(tokens).toEqual({
        ...before,
        access: "shared-access",
      });
      expect(setTokens).toHaveBeenCalledTimes(1);
      expect(logout).not.toHaveBeenCalled();

      // One original resource request and one retry.
      expect(adapter).toHaveBeenCalledTimes(2);
      expect(adapter.mock.calls[1][0].headers.get("Authorization")).toBe(
        "Bearer shared-access",
      );
    },
  );

  test("shared temporary failure preserves the session and permits another attempt", async () => {
    const baseURL = api.defaults.baseURL;
    if (!baseURL) throw new Error("API base URL is missing");

    expireInitialTokens();
    const pending = queueRefresh();
    const before = { ...tokens };
    const failure = new AxiosError("Network error", "ERR_NETWORK");

    const results = Promise.allSettled([
      getSessionRefresh(baseURL, before.sessionGeneration),
      api.get("/users/me"),
    ]);

    await flushRequests();
    pending.reject(failure);

    expect(await results).toEqual([
      { status: "rejected", reason: failure },
      { status: "rejected", reason: failure },
    ]);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(tokens).toEqual(before);
    expect(setTokens).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();

    jest
      .mocked(axios.post)
      .mockResolvedValueOnce(refreshResponse("recovered-access"));

    await expect(
      getSessionRefresh(baseURL, before.sessionGeneration),
    ).resolves.toBe("recovered-access");

    expect(axios.post).toHaveBeenCalledTimes(2);
    expect(setTokens).toHaveBeenCalledTimes(1);
    expect(tokens).toEqual({
      ...before,
      access: "recovered-access",
    });
    expect(logout).not.toHaveBeenCalled();
  });
});

describe.each([
  { name: "user", load: loadUserRequest },
  { name: "profile", load: loadProfileRequest },
])("$name request eligibility", ({ load }) => {
  test("does not dispatch an already ineligible request", async () => {
    const before = { ...tokens };
    const results = await Promise.allSettled([load(() => false)]);

    expectCanceled(results[0]);
    expect(adapter).not.toHaveBeenCalled();
    expect(axios.post).not.toHaveBeenCalled();
    expect(setTokens).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
    expect(tokens).toEqual(before);
  });

  test.each(["success", "401"] as const)(
    "rejects a late %s after its caller becomes ineligible",
    async (outcome) => {
      const queued = queueRequest();
      const before = { ...tokens };
      let eligible = true;

      const results = Promise.allSettled([load(() => eligible)]);

      const config = await queued.started.promise;
      eligible = false;

      if (outcome === "success") {
        queued.pending.resolve(response(config));
      } else {
        queued.pending.reject(unauthorized(config));
      }

      expectCanceled((await results)[0]);
      expect(adapter).toHaveBeenCalledTimes(1);
      expect(axios.post).not.toHaveBeenCalled();
      expect(setTokens).not.toHaveBeenCalled();
      expect(logout).not.toHaveBeenCalled();
      expect(tokens).toEqual(before);
    },
  );

  test.each(["success", "rejection", "temporary"] as const)(
    "another API consumer keeps shared refresh eligible for %s",
    async (outcome) => {
      expireInitialTokens();
      const refresh = queueRefresh();
      const before = { ...tokens };
      let eligible = true;

      const owned = Promise.allSettled([load(() => eligible)]);

      await flushRequests();

      const other = Promise.allSettled([api.get("/other-consumer")]);

      await flushRequests();
      eligible = false;

      const failure =
        outcome === "rejection"
          ? unauthorized({ headers: new AxiosHeaders() })
          : new AxiosError("Network error", "ERR_NETWORK");

      if (outcome === "success") {
        refresh.resolve(refreshResponse("refreshed-a"));
      } else {
        refresh.reject(failure);
      }

      const [ownedResult] = await owned;
      const [otherResult] = await other;

      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(setTokens).toHaveBeenCalledTimes(outcome === "success" ? 1 : 0);
      expect(logout).toHaveBeenCalledTimes(outcome === "rejection" ? 1 : 0);

      if (outcome === "success") {
        expectCanceled(ownedResult);
        expect(otherResult.status).toBe("fulfilled");
        expect(adapter).toHaveBeenCalledTimes(3);
        expect(tokens).toEqual({
          ...before,
          access: "refreshed-a",
        });
      } else {
        // Preserve the existing shared-refresh rejection behavior.
        expect(ownedResult).toEqual({
          status: "rejected",
          reason: failure,
        });
        expect(otherResult).toEqual({
          status: "rejected",
          reason: failure,
        });
        expect(adapter).toHaveBeenCalledTimes(2);

        if (outcome === "temporary") {
          expect(tokens).toEqual(before);
        } else {
          expect(tokens).toEqual({
            access: null,
            refresh: null,
            hydrated: true,
            sessionGeneration: before.sessionGeneration + 1,
          });
        }
      }
    },
  );

  test("retains the eligibility guard on a retried resource request", async () => {
    const retryStarted = deferred<InternalAxiosRequestConfig>();
    const retryResponse = deferred<AxiosResponse>();
    let eligible = true;

    adapter.mockImplementation(async (config) => {
      if (config.headers.get("Authorization") === "Bearer access-a") {
        throw unauthorized(config);
      }

      retryStarted.resolve(config);
      return retryResponse.promise;
    });

    jest
      .mocked(axios.post)
      .mockResolvedValueOnce(refreshResponse("refreshed-a"));

    const results = Promise.allSettled([load(() => eligible)]);

    const config = await retryStarted.promise;
    eligible = false;
    retryResponse.resolve(response(config));

    expectCanceled((await results)[0]);
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2);

    // Refresh completed while the caller was still eligible.
    expect(setTokens).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
  });
});
