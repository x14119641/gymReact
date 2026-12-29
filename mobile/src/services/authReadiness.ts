import { isAxiosError, isCancel } from "axios";
import { isCachedUser } from "./credentialStorage";

export type ProfileAvailability = "unknown" | "missing" | "present";

type AccountState = {
  hydrated: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  user: unknown;
};

export function selectAccountId(state: AccountState): number | null {
  return state.hydrated &&
    (state.accessToken || state.refreshToken) &&
    isCachedUser(state.user)
    ? state.user.id
    : null;
}

export function isTemporaryAuthFailure(error: unknown): boolean {
  if (isCancel(error) || !isAxiosError(error)) return false;

  if (error.response) {
    const status = error.response.status;
    return status === 408 || status === 429 || (status >= 500 && status <= 599);
  }

  return ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"].includes(
    error.code ?? "",
  );
}

export function getAuthDestination(
  state: AccountState & { initialization: { status: string } },
  profile: ProfileAvailability,
): "loading" | "recovery" | "auth" | "onboarding" | "tabs" {
  const status = state.initialization.status;

  if (status === "initializing") return "loading";

  if (status === "signed-out") {
    return state.accessToken || state.refreshToken ? "loading" : "auth";
  }

  if (selectAccountId(state) === null) return "recovery";

  // Unknown profile availability must not force offline onboarding.
  if (status === "offline") return "tabs";

  if (status === "ready") {
    if (profile === "present") return "tabs";
    if (profile === "missing") return "onboarding";
  }

  return "recovery";
}
