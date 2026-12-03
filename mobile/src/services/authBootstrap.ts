import { getSessionRefresh } from "./authRefresh";
import { Platform } from "react-native";
import {
  useAuth,
  type InitializationOutcome,
  type InitializationOwner,
  type InitializationStage,
} from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";

const DEFAULT_BASE_URL =
  Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://127.0.0.1:8000";

type BootstrapOptions = {
  generation: number;
  isCancelled: () => boolean;
  onComplete: () => void;
};

async function runBootstrap(
  generation: number,
  isCurrent: () => boolean,
  takeOverLoading = false,
): Promise<InitializationOutcome | null> {
  if (!isCurrent()) return null;

  let stage: InitializationStage = "credentials";

  try {
    const { accessToken, refreshToken, hydrated, restorationStatus } =
      useAuth.getState();

    if (!hydrated) {
      return {
        status: "recovery-required",
        reason: "credentials",
      };
    }

    if (!accessToken && !refreshToken) {
      if (
        restorationStatus === "unreadable" ||
        restorationStatus === "malformed"
      ) {
        return {
          status: "recovery-required",
          reason: "credentials",
        };
      }

      return { status: "signed-out" };
    }

    if (!accessToken && refreshToken) {
      stage = "refresh";

      await getSessionRefresh(DEFAULT_BASE_URL, generation, isCurrent);

      if (!isCurrent()) return null;
    }

    stage = "user";
    await useAuth.getState().loadMe(isCurrent);

    if (!isCurrent()) return null;

    if (!useAuth.getState().accessToken) {
      return {
        status: "recovery-required",
        reason: "user",
      };
    }

    stage = "profile";
    const profileStatus = userProfileRecord.getState().status;

    if (
      profileStatus === "idle" ||
      profileStatus === "error" ||
      (takeOverLoading && profileStatus === "loading")
    ) {
      await userProfileRecord.getState().loadProfileMe(isCurrent);
    }

    if (!isCurrent()) return null;

    return { status: "ready" };
  } catch {
    if (!isCurrent()) return null;

    // Definitive refresh rejection already clears the session.
    // Other failures preserve credentials and identify the failed stage.
    return {
      status: "recovery-required",
      reason: stage,
    };
  }
}

// Compatibility entry point for the current root layout.
// It does not publish the new initialization lifecycle.
export async function bootstrapAuth({
  generation,
  isCancelled,
  onComplete,
}: BootstrapOptions): Promise<void> {
  const isCurrent = () =>
    !isCancelled() && useAuth.getState().sessionGeneration === generation;

  if (!isCurrent()) return;

  try {
    await runBootstrap(generation, isCurrent);
  } finally {
    if (isCurrent()) {
      onComplete();
    }
  }
}

export type AuthInitializationRun = {
  attemptId: number;
  completion: Promise<void>;
  cancel: () => void;
};

type ActiveInitialization = {
  owner: InitializationOwner;
  run: AuthInitializationRun;
};

let nextInitializationAttemptId = 0;
let activeInitialization: ActiveInitialization | null = null;

function ownsInitialization(owner: InitializationOwner): boolean {
  const state = useAuth.getState();

  return (
    state.sessionGeneration === owner.sessionGeneration &&
    state.initialization.attemptId === owner.attemptId &&
    state.initialization.status === "initializing"
  );
}

export function initializeAuth(): AuthInitializationRun {
  if (activeInitialization && ownsInitialization(activeInitialization.owner)) {
    return activeInitialization.run;
  }

  const owner: InitializationOwner = {
    attemptId: ++nextInitializationAttemptId,
    sessionGeneration: useAuth.getState().sessionGeneration,
  };

  const completion = Promise.resolve()
    .then(async () => {
      if (!ownsInitialization(owner)) return;

      const outcome = await runBootstrap(
        owner.sessionGeneration,
        () => ownsInitialization(owner),
        true,
      );

      if (outcome) {
        useAuth.getState().finishInitialization(owner, outcome);
      }
    })
    .finally(() => {
      // An older run must not remove its replacement.
      if (activeInitialization?.owner === owner) {
        activeInitialization = null;
      }
    });

  const run: AuthInitializationRun = {
    attemptId: owner.attemptId,
    completion,
    cancel: () => {
      useAuth.getState().finishInitialization(owner, {
        status: "recovery-required",
        reason: "cancelled",
      });
    },
  };

  // Register before publishing state so synchronous subscribers can join.
  activeInitialization = { owner, run };
  useAuth.getState().beginInitialization(owner);

  return run;
}
