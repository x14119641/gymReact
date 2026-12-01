import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import {
  AUTH_STORAGE_KEY,
  readStoredCredentials,
  type CredentialReadResult,
} from "../services/credentialStorage";
import {
  loadMe as loadMeApi,
  login as loginApi,
  register as registerAPI,
} from "../services/auth";
import { authBridge } from "../services/authBridge";
import type { User } from "@/src/types/user";
import { userProfileRecord } from "./profile";
import { useWorkoutSessionStore } from "./workoutSessionStore";

type RestorationStatus = "idle" | "reading" | CredentialReadResult["status"];

type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;

  hydrated: boolean;
  restorationStatus: RestorationStatus;
  sessionGeneration: number;

  clearSession: () => void;

  setTokens: (access: string, refresh: string) => Promise<void>;
  setAccessToken: (token: string | null) => Promise<void>;

  doLogin: (identifier: string, password: string) => Promise<void>;
  doRegister: (
    email: string,
    username: string,
    password: string,
  ) => Promise<void>;

  loadMe: () => Promise<void>;
  logout: () => Promise<void>;

  restoreCredentials: () => Promise<void>;
};

export const useAuth = create<AuthState>()((set, get) => {
  let restorationAttempt = 0;
  let credentialRevision = 0;

  const supersedeRestoration = () => {
    credentialRevision += 1;

    return {
      hydrated: true,
      restorationStatus:
        get().restorationStatus === "reading"
          ? ("idle" as const)
          : get().restorationStatus,
    };
  };

  const persistCredentials = () => {
    const { accessToken, refreshToken, user } = get();

    void SecureStore.setItemAsync(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        state: { accessToken, refreshToken, user },
        version: 0,
      }),
    ).catch(() => {
      console.warn("[auth] Credential storage write failed.");
    });
  };
  // register callbacks once when store is created
  authBridge.setOnLogout(() => get().logout());
  authBridge.setOnAccessToken((t) => get().setAccessToken(t));

  return {
    accessToken: null,
    refreshToken: null,
    user: null,
    hydrated: false,
    restorationStatus: "idle",
    sessionGeneration: 0,

    restoreCredentials: async () => {
      // Startup restoration does not overwrite an established session.
      if (get().hydrated) return;

      const attempt = ++restorationAttempt;
      const revision = credentialRevision;
      const generation = get().sessionGeneration;

      set({ restorationStatus: "reading" });

      const result = await readStoredCredentials();

      if (
        attempt !== restorationAttempt ||
        revision !== credentialRevision ||
        generation !== get().sessionGeneration
      ) {
        return;
      }

      if (result.status === "valid") {
        authBridge.setAccessToken(result.credentials.accessToken);
        authBridge.setRefreshToken(result.credentials.refreshToken);

        set({
          ...result.credentials,
          hydrated: true,
          restorationStatus: "valid",
        });

        return;
      }

      // Missing, malformed and unreadable results never clear or write.
      set({
        hydrated: true,
        restorationStatus: result.status,
      });
    },

    setTokens: async (access, refresh) => {
      const hydration = supersedeRestoration();

      authBridge.setAccessToken(access);
      authBridge.setRefreshToken(refresh);

      set({
        ...hydration,
        accessToken: access,
        refreshToken: refresh,
      });

      persistCredentials();
    },

    setAccessToken: async (token) => {
      const hydration = supersedeRestoration();

      authBridge.setAccessToken(token);

      set({
        ...hydration,
        accessToken: token,
      });

      persistCredentials();
    },

    loadMe: async () => {
      const { accessToken: token, sessionGeneration: generation } = get();

      if (!token) return;

      let res: Awaited<ReturnType<typeof loadMeApi>>;

      try {
        res = await loadMeApi();
      } catch (error: unknown) {
        if (get().sessionGeneration !== generation) return;

        throw error;
      }

      if (get().sessionGeneration !== generation) return;

      set({
        ...supersedeRestoration(),
        user: res.data,
      });

      persistCredentials();
    },

    doLogin: async (identifier, password) => {
      get().clearSession();
      const generation = get().sessionGeneration;

      try {
        const res = await loginApi(identifier, password);

        if (get().sessionGeneration !== generation) return;

        await get().setTokens(res.data.access_token, res.data.refresh_token);

        if (get().sessionGeneration !== generation) return;

        await get().loadMe();
      } catch (error: unknown) {
        if (get().sessionGeneration !== generation) return;

        throw error;
      }
    },

    doRegister: async (email, username, password) => {
      get().clearSession();
      const generation = get().sessionGeneration;

      try {
        await registerAPI(email, username, password);
      } catch (error: unknown) {
        if (get().sessionGeneration !== generation) return;

        throw error;
      }

      if (get().sessionGeneration !== generation) return;

      await get().doLogin(email, password);
    },

    clearSession: () => {
      const hydration = supersedeRestoration();

      authBridge.setAccessToken(null);
      authBridge.setRefreshToken(null);

      set((state) => ({
        ...hydration,
        restorationStatus: "idle",
        user: null,
        accessToken: null,
        refreshToken: null,
        sessionGeneration: state.sessionGeneration + 1,
      }));

      userProfileRecord.getState().clearProfile();
      useWorkoutSessionStore.getState().resetWorkout();

      persistCredentials();
    },
    logout: async () => {
      get().clearSession();
    },
  };
});

export const initialAuthRestoration = useAuth.getState().restoreCredentials();
