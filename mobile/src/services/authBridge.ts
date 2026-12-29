import type { AuthMutationReturn } from "./authRuntime";

let accessToken: string | null = null;
let refreshToken: string | null = null;

let onLogout: (() => AuthMutationReturn) | null = null;
let onAccessToken: ((token: string | null) => AuthMutationReturn) | null = null;

export const authBridge = {
  getAccessToken: () => accessToken,
  getRefreshToken: () => refreshToken,

  setAccessToken: (token: string | null) => {
    accessToken = token;
  },

  setRefreshToken: (token: string | null) => {
    refreshToken = token;
  },

  setOnAccessToken: (fn: typeof onAccessToken) => {
    onAccessToken = fn;
  },

  callSetAccessToken: async (token: string | null) => {
    if (onAccessToken) return onAccessToken(token);
  },

  setOnLogout: (fn: typeof onLogout) => {
    onLogout = fn;
  },

  callLogout: async () => {
    if (onLogout) return onLogout();
  },
};
