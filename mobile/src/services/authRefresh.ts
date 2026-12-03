import axios, { CanceledError, isAxiosError } from "axios";
import { getTokens, runtimeLogout, runtimeSetTokens } from "./authRuntime";

const REFRESH_TIMEOUT_MS = 15_000;

export type RefreshResponse = {
  access_token: string;
  refresh_token?: string;
};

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

export async function requestTokenRefresh(
  baseURL: string,
  refreshToken: string,
): Promise<RefreshResponse> {
  const response = await axios.post<unknown>(
    `${baseURL}/auth/refresh`,
    { refresh_token: refreshToken },
    {
      headers: { "Content-Type": "application/json" },
      timeout: REFRESH_TIMEOUT_MS,
    },
  );

  if (!isRefreshResponse(response.data)) {
    throw new Error("Invalid refresh response");
  }

  return response.data;
}

type RefreshConsumer = () => boolean;

type RefreshOperation = {
  generation: number;
  consumers: RefreshConsumer[];
  promise: Promise<string>;
};

let activeRefresh: RefreshOperation | null = null;

function assertRefreshOwner(generation: number, consumers: RefreshConsumer[]) {
  if (getTokens().sessionGeneration !== generation) {
    throw new CanceledError("Refresh belongs to an obsolete session");
  }

  if (!consumers.some((isEligible) => isEligible())) {
    throw new CanceledError("Refresh has no eligible consumers");
  }
}

async function refreshForSession(
  baseURL: string,
  generation: number,
  consumers: RefreshConsumer[],
): Promise<string> {
  assertRefreshOwner(generation, consumers);

  const { refresh, hydrated } = getTokens();

  if (!hydrated || !refresh) {
    throw new Error("No refresh token is available");
  }

  let refreshedTokens: RefreshResponse;

  try {
    refreshedTokens = await requestTokenRefresh(baseURL, refresh);
  } catch (error: unknown) {
    // An obsolete refresh must never clear the replacement session.
    assertRefreshOwner(generation, consumers);

    if (isAxiosError(error) && error.response?.status === 401) {
      void runtimeLogout();
    }

    throw error;
  }

  assertRefreshOwner(generation, consumers);

  void runtimeSetTokens(
    refreshedTokens.access_token,
    refreshedTokens.refresh_token ?? null,
  );

  assertRefreshOwner(generation, consumers);

  return refreshedTokens.access_token;
}

export function getSessionRefresh(
  baseURL: string,
  generation: number,
  isEligible: RefreshConsumer = () => true,
): Promise<string> {
  if (getTokens().sessionGeneration !== generation || !isEligible()) {
    return Promise.reject(
      new CanceledError("Refresh caller is no longer active"),
    );
  }

  if (activeRefresh?.generation === generation) {
    activeRefresh.consumers.push(isEligible);
    return activeRefresh.promise;
  }

  const consumers = [isEligible];

  const operation: RefreshOperation = {
    generation,
    consumers,
    promise: refreshForSession(baseURL, generation, consumers),
  };

  activeRefresh = operation;

  operation.promise = operation.promise.finally(() => {
    // An old refresh must not remove a newer session's operation.
    if (activeRefresh === operation) {
      activeRefresh = null;
    }
  });

  return operation.promise;
}
