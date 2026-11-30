import axios, {
  AxiosError,
  CanceledError,
  create,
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

async function refreshForSession(generation: number): Promise<string> {
  try {
    assertRefreshOwner(generation);

    const { refresh, hydrated } = getTokens();

    if (!hydrated || !refresh) {
      throw new Error("No refresh token is available");
    }

    const response = await axios.post<RefreshResponse>(
      `${DEFAULT_BASE_URL}/auth/refresh`,
      { refresh_token: refresh },
      { headers: { "Content-Type": "application/json" } },
    );

    assertRefreshOwner(generation);

    await runtimeSetTokens(
      response.data.access_token,
      response.data.refresh_token ?? null,
    );

    assertRefreshOwner(generation);

    return response.data.access_token;
  } catch (error: unknown) {
    // A stale failure must never log out the replacement session.
    assertRefreshOwner(generation);

    // Preserve the current failure policy until Batch 3.
    await runtimeLogout();
    throw error;
  }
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

    await getSessionRefresh(generation);

    if (getTokens().sessionGeneration !== generation) {
      throw new CanceledError(
        "Request belongs to an obsolete session",
        original,
      );
    }

    return api(original);
  },
);
