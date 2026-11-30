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
