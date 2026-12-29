import { getSessionRefresh } from "./authRefresh";
import { Platform } from "react-native";
import {
  useAuth,
  type InitializationOutcome,
  type InitializationOwner,
  type InitializationStage,
} from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { isTemporaryAuthFailure, selectAccountId } from "./authReadiness";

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

    if (
      !useAuth.getState().accessToken ||
      selectAccountId(useAuth.getState()) === null
    ) {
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
    if (userProfileRecord.getState().availability === "unknown") {
      return { status: "recovery-required", reason: "profile" };
    }

    return { status: "ready" };
  } catch (error: unknown) {
    if (!isCurrent()) return null;

    if (
      isTemporaryAuthFailure(error) &&
      selectAccountId(useAuth.getState()) !== null
    ) {
      return { status: "offline" };
    }

    return { status: "recovery-required", reason: stage };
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

export const AUTH_INITIALIZATION_TIMEOUT_MS = 30_000;

function startInitialization(retryCredentials = false): AuthInitializationRun {
  if (activeInitialization && ownsInitialization(activeInitialization.owner)) {
    return activeInitialization.run;
  }

  const owner: InitializationOwner = {
    attemptId: ++nextInitializationAttemptId,
    sessionGeneration: useAuth.getState().sessionGeneration,
  };

  const isCurrent = () => ownsInitialization(owner);

  let stopWaiting!: () => void;
  const interrupted = new Promise<void>((resolve) => {
    stopWaiting = resolve;
  });

  const finish = (outcome: InitializationOutcome) => {
    useAuth.getState().finishInitialization(owner, outcome);
  };

  const timeout = setTimeout(() => {
    finish(
      selectAccountId(useAuth.getState()) !== null
        ? { status: "offline" }
        : { status: "recovery-required", reason: "timeout" },
    );
    stopWaiting();
  }, AUTH_INITIALIZATION_TIMEOUT_MS);

  // Logout, replacement and cancellation also end the caller's wait.
  const unsubscribe = useAuth.subscribe(() => {
    if (!isCurrent()) stopWaiting();
  });

  const work = Promise.resolve().then(async () => {
    if (!isCurrent()) return;

    await useAuth.getState().restoreCredentials(isCurrent, retryCredentials);

    if (!isCurrent()) return;

    const outcome = await runBootstrap(
      owner.sessionGeneration,
      isCurrent,
      true,
    );

    if (outcome) finish(outcome);
  });

  // Bound waiting for initialization, never native credential mutations.
  const completion = Promise.race([work, interrupted]).finally(() => {
    clearTimeout(timeout);
    unsubscribe();

    if (activeInitialization?.owner === owner) {
      activeInitialization = null;
    }
  });

  const run: AuthInitializationRun = {
    attemptId: owner.attemptId,
    completion,
    cancel: () => {
      finish({ status: "recovery-required", reason: "cancelled" });
      stopWaiting();
    },
  };

  // Register before publishing so synchronous subscribers can join.
  activeInitialization = { owner, run };
  useAuth.getState().beginInitialization(owner);

  return run;
}

export function initializeAuth(): AuthInitializationRun {
  return startInitialization();
}

export function retryAuthInitialization(): AuthInitializationRun | null {
  const { status } = useAuth.getState().initialization;

  if (status === "initializing") return initializeAuth();
  if (
    status !== "recovery-required" &&
    status !== "offline" &&
    status !== "ready"
  ) {
    return null;
  }

  return startInitialization(true);
}
