import { create } from "zustand";
import {
  clearStoredCredentials,
  readStoredCredentials,
  writeStoredCredentials,
  type CredentialMutationResult,
  type CredentialReadResult,
  isCachedUser,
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
import { selectAccountId } from "../services/authReadiness";
import { initializeAuth } from "../services/authBootstrap";

type RestorationStatus = "idle" | "reading" | CredentialReadResult["status"];

type StorageOwner = {
  operationId: number;
  sessionGeneration: number;
};

type CredentialStorageState =
  | { status: "idle" }
  | (StorageOwner &
      (
        | {
            operation: CredentialMutationResult["operation"];
            status: "pending";
          }
        | CredentialMutationResult
      ));

type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;

  hydrated: boolean;
  restorationStatus: RestorationStatus;
  credentialStorage: CredentialStorageState;
  sessionGeneration: number;

  initialization: InitializationState;
  beginInitialization: (owner: InitializationOwner) => void;
  finishInitialization: (
    owner: InitializationOwner,
    outcome: InitializationOutcome,
  ) => void;

  clearSession: () => Promise<CredentialMutationResult>;

  setTokens: (
    access: string,
    refresh: string,
  ) => Promise<CredentialMutationResult>;

  setAccessToken: (token: string | null) => Promise<CredentialMutationResult>;

  doLogin: (identifier: string, password: string) => Promise<void>;
  doRegister: (
    email: string,
    username: string,
    password: string,
  ) => Promise<void>;

  loadMe: (isEligible?: () => boolean) => Promise<void>;
  logout: () => Promise<CredentialMutationResult>;

  restoreCredentials: (
    isEligible?: () => boolean,
    retry?: boolean,
  ) => Promise<void>;
};

export type InitializationStage =
  | "credentials"
  | "refresh"
  | "user"
  | "profile";

export type InitializationOutcome =
  | { status: "signed-out" }
  | { status: "ready" }
  | {
      status: "recovery-required";
      reason: InitializationStage | "identity" | "cancelled" | "timeout";
    }
  | { status: "offline" };

export type InitializationOwner = {
  attemptId: number;
  sessionGeneration: number;
};

type InitializationState = {
  attemptId: number | null;
} & ({ status: "initializing" } | InitializationOutcome);

export const useAuth = create<AuthState>()((set, get) => {
  let restorationAttempt = 0;
  let credentialRevision = 0;
  let storageOperationId = 0;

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

  const persistCredentials = (
    operation: CredentialMutationResult["operation"],
  ): Promise<CredentialMutationResult> => {
    const owner: StorageOwner = {
      operationId: ++storageOperationId,
      sessionGeneration: get().sessionGeneration,
    };

    // The boundary captures the serialized snapshot immediately.
    const completion =
      operation === "clear"
        ? clearStoredCredentials()
        : writeStoredCredentials(get());

    set({
      credentialStorage: {
        ...owner,
        operation,
        status: "pending",
      },
    });

    return completion.then((result) => {
      const current = get();
      const storage = current.credentialStorage;

      if (
        current.sessionGeneration === owner.sessionGeneration &&
        storage.status !== "idle" &&
        storage.operationId === owner.operationId
      ) {
        set({
          credentialStorage: {
            ...owner,
            ...result,
          },
        });
      }

      // Each caller receives its own result, even if its owner is obsolete.
      return result;
    });
  };

  authBridge.setOnLogout(() => get().logout());
  authBridge.setOnAccessToken((token) => get().setAccessToken(token));

  return {
    accessToken: null,
    refreshToken: null,
    user: null,
    hydrated: false,
    restorationStatus: "idle",
    credentialStorage: { status: "idle" },
    sessionGeneration: 0,
    initialization: {
      status: "initializing",
      attemptId: null,
    },

    beginInitialization: (owner) => {
      const state = get();

      if (
        state.sessionGeneration !== owner.sessionGeneration ||
        (state.initialization.attemptId !== null &&
          owner.attemptId <= state.initialization.attemptId)
      ) {
        return;
      }

      set({
        initialization: {
          status: "initializing",
          attemptId: owner.attemptId,
        },
      });
    },
    finishInitialization: (owner, outcome) => {
      const state = get();

      if (
        state.sessionGeneration !== owner.sessionGeneration ||
        state.initialization.attemptId !== owner.attemptId ||
        state.initialization.status !== "initializing"
      ) {
        return;
      }

      set({
        initialization: {
          ...outcome,
          attemptId: owner.attemptId,
        },
      });
    },

    restoreCredentials: async (isEligible = () => true, retry = false) => {
      const state = get();
      const canRetry =
        retry &&
        !state.accessToken &&
        !state.refreshToken &&
        (state.restorationStatus === "unreadable" ||
          state.restorationStatus === "malformed");

      if (!isEligible() || (state.hydrated && !canRetry)) return;

      const attempt = ++restorationAttempt;
      const revision = credentialRevision;
      const generation = get().sessionGeneration;

      set({ hydrated: false, restorationStatus: "reading" });

      if (!isEligible()) return;

      const result = await readStoredCredentials();

      if (
        attempt !== restorationAttempt ||
        revision !== credentialRevision ||
        generation !== get().sessionGeneration ||
        !isEligible()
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

    setTokens: (access, refresh) => {
      const hydration = supersedeRestoration();

      authBridge.setAccessToken(access);
      authBridge.setRefreshToken(refresh);

      set({
        ...hydration,
        accessToken: access,
        refreshToken: refresh,
      });

      return persistCredentials("write");
    },

    setAccessToken: (token) => {
      const hydration = supersedeRestoration();

      authBridge.setAccessToken(token);

      set({
        ...hydration,
        accessToken: token,
      });

      return persistCredentials("write");
    },

    loadMe: async (isEligible = () => true) => {
      const { accessToken: token, sessionGeneration: generation } = get();

      const canCommit = () =>
        get().sessionGeneration === generation && isEligible();

      if (!token || !canCommit()) return;

      let res: Awaited<ReturnType<typeof loadMeApi>>;

      try {
        res = await loadMeApi(canCommit);
      } catch (error: unknown) {
        if (!canCommit()) return;

        throw error;
      }

      if (!canCommit()) return;

      const expectedAccountId = selectAccountId(get());

      if (
        !isCachedUser(res.data) ||
        (expectedAccountId !== null && res.data.id !== expectedAccountId)
      ) {
        // Preserve credentials for explicit verification, but invalidate
        // all work and cached data belonging to the previous identity.
        set((state) => ({
          user: null,
          sessionGeneration: state.sessionGeneration + 1,
          initialization: {
            status: "recovery-required",
            reason: "identity",
            attemptId: null,
          } as const,
        }));

        userProfileRecord.getState().clearProfile();
        useWorkoutSessionStore.getState().resetWorkout();

        if (get().sessionGeneration === generation + 1) {
          void persistCredentials("write");
        }

        throw new Error("Unable to verify account identity");
      }

      set({
        ...supersedeRestoration(),
        user: res.data,
      });

      // Store subscribers may synchronously invalidate this operation.
      if (!canCommit()) return;

      // User loading finishes independently of durable storage.
      void persistCredentials("write");
    },

    doLogin: async (identifier, password) => {
      void get().clearSession();
      const generation = get().sessionGeneration;

      try {
        const res = await loginApi(identifier, password);

        if (get().sessionGeneration !== generation) return;

        void get().setTokens(res.data.access_token, res.data.refresh_token);

        if (get().sessionGeneration !== generation) return;

        await initializeAuth().completion;
      } catch (error: unknown) {
        if (get().sessionGeneration !== generation) return;

        throw error;
      }
    },

    doRegister: async (email, username, password) => {
      void get().clearSession();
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
        initialization: {
          status: "signed-out" as const,
          attemptId: null,
        },
      }));

      userProfileRecord.getState().clearProfile();
      useWorkoutSessionStore.getState().resetWorkout();

      return persistCredentials("clear");
    },

    logout: () => get().clearSession(),
  };
});
