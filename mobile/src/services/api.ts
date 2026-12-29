import {
  AxiosError,
  CanceledError,
  create,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";
import { Platform } from "react-native";
// import { authBridge } from "./authBridge";
import { getTokens, runtimeLogout } from "./authRuntime";
import { getSessionRefresh } from "./authRefresh";

export type AuthRequestConfig = AxiosRequestConfig & {
  _isAuthRequestEligible?: () => boolean;
};

type SessionRequestConfig = InternalAxiosRequestConfig &
  AuthRequestConfig & {
    _retry?: boolean;
    _sessionGeneration?: number;
  };

function isRequestEligible(request: SessionRequestConfig): boolean {
  return (
    !request.signal?.aborted &&
    !request.cancelToken?.reason &&
    (request._isAuthRequestEligible?.() ?? true)
  );
}

const DEFAULT_BASE_URL =
  Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://127.0.0.1:8000";
// const API_URL = process.env.EXPO_BASE_URL ?? BASE_URL;

export const api = create({
  baseURL: DEFAULT_BASE_URL,
  withCredentials: false,
});

// Request Interceptor: add token automatically
api.interceptors.request.use(
  (config) => {
    const request = config as SessionRequestConfig;
    const { access, hydrated, sessionGeneration } = getTokens();

    // Preserve the original owner when Axios retries this request.
    request._sessionGeneration ??= sessionGeneration;

    if (
      request._sessionGeneration !== sessionGeneration ||
      !isRequestEligible(request)
    ) {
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

    if (
      request._sessionGeneration !== getTokens().sessionGeneration ||
      !isRequestEligible(request)
    ) {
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
      generation !== getTokens().sessionGeneration ||
      !isRequestEligible(original)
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
      void runtimeLogout();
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
      await getSessionRefresh(DEFAULT_BASE_URL, generation, () =>
        isRequestEligible(original),
      );
    }

    if (
      getTokens().sessionGeneration !== generation ||
      !isRequestEligible(original)
    ) {
      throw new CanceledError("Request is no longer active", original);
    }

    return api(original);
  },
);
