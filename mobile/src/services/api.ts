import axios, {
  AxiosError,
  CanceledError,
  create,
  isAxiosError,
  type InternalAxiosRequestConfig,
} from "axios";
import { Platform } from "react-native";
// import { authBridge } from "./authBridge";
import { getTokens, runtimeLogout, runtimeSetTokens } from "./authRuntime";

type SessionRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _sessionGeneration?: number;
};

const DEFAULT_BASE_URL =
  Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://127.0.0.1:8000";
// const API_URL = process.env.EXPO_BASE_URL ?? BASE_URL;
const REFRESH_TIMEOUT_MS = 15_000;

export const api = create({
  baseURL: DEFAULT_BASE_URL,
  withCredentials: false,
});

type RefreshResponse = {
  access_token: string;
  refresh_token?: string;
};

type RefreshOperation = {
  generation: number;
  promise: Promise<string>;
};

let activeRefresh: RefreshOperation | null = null;

function assertRefreshOwner(generation: number) {
  if (getTokens().sessionGeneration !== generation) {
    throw new CanceledError("Refresh belongs to an obsolete session");
  }
}

function isRefreshResponse(value: unknown): value is RefreshResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  if (
    !("access_token" in value) ||
    typeof value.access_token !== "string" ||
    value.access_token.trim().length === 0
  ) {
    return false;
  }

  return (
    !("refresh_token" in value) ||
    (typeof value.refresh_token === "string" &&
      value.refresh_token.trim().length > 0)
  );
}

async function refreshForSession(generation: number): Promise<string> {
  assertRefreshOwner(generation);

  const { refresh, hydrated } = getTokens();

  if (!hydrated || !refresh) {
    throw new Error("No refresh token is available");
  }

  let data: unknown;

  try {
    const response = await axios.post<unknown>(
      `${DEFAULT_BASE_URL}/auth/refresh`,
      { refresh_token: refresh },
      {
        headers: { "Content-Type": "application/json" },
        timeout: REFRESH_TIMEOUT_MS,
      },
    );

    data = response.data;
  } catch (error: unknown) {
    // An obsolete refresh must never clear the replacement session.
    assertRefreshOwner(generation);

    if (isAxiosError(error) && error.response?.status === 401) {
      await runtimeLogout();
    }

    throw error;
  }

  assertRefreshOwner(generation);

  if (!isRefreshResponse(data)) {
    throw new Error("Invalid refresh response");
  }

  await runtimeSetTokens(data.access_token, data.refresh_token ?? null);

  assertRefreshOwner(generation);

  return data.access_token;
}

function getSessionRefresh(generation: number): Promise<string> {
  if (activeRefresh?.generation === generation) {
    return activeRefresh.promise;
  }

  const operation: RefreshOperation = {
    generation,
    promise: refreshForSession(generation),
  };

  activeRefresh = operation;

  operation.promise = operation.promise.finally(() => {
    // An old refresh may finish after a newer refresh has started.
    if (activeRefresh === operation) {
      activeRefresh = null;
    }
  });

  return operation.promise;
}

// Request Interceptor: add token automatically
api.interceptors.request.use(
  (config) => {
    const request = config as SessionRequestConfig;
    const { access, hydrated, sessionGeneration } = getTokens();

    // Preserve the original owner when Axios retries this request.
    request._sessionGeneration ??= sessionGeneration;

    if (request._sessionGeneration !== sessionGeneration) {
      throw new CanceledError(
        "Request belongs to an obsolete session",
        request,
      );
    }

    if (access && hydrated) {
      request.headers.set("Authorization", `Bearer ${access}`);
    } else {
      request.headers.delete("Authorization");
    }

    return request;
  },
  (error: unknown) => {
    throw error;
  },
  { synchronous: true },
);

// Request interceptor: Handle  / refresh token logic
api.interceptors.response.use(
  (response) => {
    const request = response.config as SessionRequestConfig;

    if (request._sessionGeneration !== getTokens().sessionGeneration) {
      throw new CanceledError(
        "Response belongs to an obsolete session",
        request,
      );
    }

    return response;
  },
  async (error: AxiosError) => {
    const original = error.config as SessionRequestConfig | undefined;

    if (!original) throw error;

    const generation = original._sessionGeneration;

    if (
      generation === undefined ||
      generation !== getTokens().sessionGeneration
    ) {
      throw new CanceledError(
        "Response belongs to an obsolete session",
        original,
      );
    }

    const status = error.response?.status;

    // 1) Only handle 401 once per request
    if (status !== 401 || original._retry) throw error;

    // 2) Never refresh on auth endpoints
    const noRefreshPaths = [
      "/auth/login",
      "/auth/register",
      "/auth/forgot",
      "/auth/reset",
    ];
    if (noRefreshPaths.some((p) => original.url?.includes(p))) {
      throw error;
    }

    // 3) If refresh itself failed -> logout (safety)
    if (original.url?.includes("/auth/refresh")) {
      console.log("[api] on /auth/refresh -> logout");
      await runtimeLogout();
      throw error;
    }

    original._retry = true;

    const { access, hydrated } = getTokens();
    const canRetryWithCurrentToken =
      hydrated &&
      !!access &&
      original.headers.get("Authorization") !== `Bearer ${access}`;

    // Another request may already have refreshed this session.
    if (!canRetryWithCurrentToken) {
      await getSessionRefresh(generation);
    }

    if (getTokens().sessionGeneration !== generation) {
      throw new CanceledError(
        "Request belongs to an obsolete session",
        original,
      );
    }

    return api(original);
  },
);
