import type { CredentialMutationResult } from "./credentialStorage";

export type AuthMutationReturn =
  | void
  | CredentialMutationResult
  | Promise<void | CredentialMutationResult>;

export type Tokens = {
  access: string | null;
  refresh: string | null;
  hydrated: boolean;
  sessionGeneration: number;
};

let getTokensFn: (() => Tokens) | null = null;
let logoutFn: (() => AuthMutationReturn) | null = null;
let setTokensFn:
  | ((access: string, refresh?: string | null) => AuthMutationReturn)
  | null = null;

export function setAuthRuntime(opts: {
  getTokens: () => Tokens;
  logout: () => AuthMutationReturn;
  setTokens: (access: string, refresh?: string | null) => AuthMutationReturn;
}) {
  getTokensFn = opts.getTokens;
  logoutFn = opts.logout;
  setTokensFn = opts.setTokens;
}

export function getTokens() {
  if (!getTokensFn) {
    return {
      access: null,
      refresh: null,
      hydrated: false,
      sessionGeneration: 0,
    };
  }

  return getTokensFn();
}

export function runtimeLogout(): AuthMutationReturn {
  if (logoutFn) return logoutFn();
}

export function runtimeSetTokens(
  access: string,
  refresh?: string | null,
): AuthMutationReturn {
  if (setTokensFn) return setTokensFn(access, refresh ?? null);
}
