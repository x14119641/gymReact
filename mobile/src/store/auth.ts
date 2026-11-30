import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  loadMe as loadMeApi,
  login as loginApi,
  register as registerAPI,
} from "../services/auth";
import { authBridge } from "../services/authBridge";
import type { User } from "@/src/types/user";
import { userProfileRecord } from "./profile";
import { useWorkoutSessionStore } from "./workoutSessionStore";

const secureStorage = {
  getItem: async (key: string) => (await SecureStore.getItemAsync(key)) ?? null,
  setItem: async (key: string, value: string) => {
    await SecureStore.setItemAsync(key, value);
  },
  removeItem: async (key: string) => {
    await SecureStore.deleteItemAsync(key);
  },
};

type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;

  hydrated: boolean;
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

  setHydrated: (v: boolean) => void;
};

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => {
      // register callbacks once when store is created
      authBridge.setOnLogout(() => get().logout());
      authBridge.setOnAccessToken((t) => get().setAccessToken(t));

      return {
        accessToken: null,
        refreshToken: null,
        user: null,
        hydrated: false,
        sessionGeneration: 0,
        setHydrated: (v) => set({ hydrated: v }),

        setTokens: async (access, refresh) => {
          authBridge.setAccessToken(access);
          authBridge.setRefreshToken(refresh);
          set({ accessToken: access, refreshToken: refresh });
        },

        // 🔧 change this to accept null too
        setAccessToken: async (token) => {
          authBridge.setAccessToken(token);
          set({ accessToken: token });
        },

        loadMe: async () => {
          const token = get().accessToken;
          if (!token) {
            set({ user: null });
            return;
          }
          try {
            const res = await loadMeApi();
            set({ user: res.data });
          } catch (error: any) {
            console.log("Error in loadME: ", error);
            set({ user: null, accessToken: null, refreshToken: null });
          }
        },

        doLogin: async (identifier, password) => {
          const res = await loginApi(identifier, password);
          console.log("LOGIN tokens:", {
            access: !!res.data.access_token,
            refresh: !!res.data.refresh_token,
          });
          await get().setTokens(res.data.access_token, res.data.refresh_token);
          console.log("BRIDGE tokens:", {
            access: !!authBridge.getAccessToken(),
            refresh: !!authBridge.getRefreshToken(),
          });
          await get().loadMe();
        },
        doRegister: async (email, username, password) => {
          await registerAPI(email, username, password);
          await get().doLogin(email, password);
        },

        clearSession: () => {
          authBridge.setAccessToken(null);
          authBridge.setRefreshToken(null);

          set((state) => ({
            user: null,
            accessToken: null,
            refreshToken: null,
            sessionGeneration: state.sessionGeneration + 1,
          }));

          userProfileRecord.getState().clearProfile();
          useWorkoutSessionStore.getState().resetWorkout();
        },

        logout: async () => {
          get().clearSession();
        },
      };
    },
    {
      name: "auth-secure",
      storage: createJSONStorage(() => secureStorage),
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
      }),

      onRehydrateStorage: () => (state) => {
        if (!state) return;
        authBridge.setAccessToken(state.accessToken);
        authBridge.setRefreshToken(state.refreshToken);
        state.setHydrated(true);
      },
    },
  ),
);
