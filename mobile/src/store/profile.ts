import { create } from "zustand";
import type { ProfileUserRecord } from "@/src/types/user";
import { loadMyProfile, submitOnboarding } from "../services/profile";
import { getTokens } from "../services/authRuntime";
import type { OnboardingAnswers } from "../features/onboarding/model/types";

type ProfileStatus = "idle" | "loading" | "ready" | "missing" | "error";

type ProfileRecordState = {
  status: ProfileStatus;
  profile: ProfileUserRecord | null;
  error: string | null;

  loadProfileMe: (isEligible?: () => boolean) => Promise<void>;
  clearProfile: () => void;
  completeOnboarding: (answers: OnboardingAnswers) => Promise<void>;
};

export const userProfileRecord = create<ProfileRecordState>()((set, get) => ({
  status: "idle",
  profile: null,
  error: null,

  clearProfile: () => set({ status: "idle", profile: null, error: null }),

  loadProfileMe: async (isEligible = () => true) => {
    const { access, hydrated, sessionGeneration: generation } = getTokens();

    const canCommit = () =>
      getTokens().sessionGeneration === generation && isEligible();

    if (!hydrated || !access || !canCommit()) return;

    set({ status: "loading", error: null });

    if (!canCommit()) return;

    try {
      const res = await loadMyProfile(canCommit);

      if (!canCommit()) return;

      const isMissing =
        res == null ||
        (typeof res === "object" &&
          !Array.isArray(res) &&
          Object.keys(res).length === 0);

      if (isMissing) {
        set({ status: "missing", profile: null });
        return;
      }

      set({ status: "ready", profile: res });
    } catch (error: unknown) {
      if (!canCommit()) return;

      set({
        status: "error",
        error:
          error instanceof Error
            ? error.message
            : "Unable to load your profile.",
      });

      throw error;
    }
  },
  completeOnboarding: async (answers) => {
    const { access, hydrated, sessionGeneration: generation } = getTokens();

    if (!hydrated || !access) return;

    try {
      await submitOnboarding(answers);

      if (getTokens().sessionGeneration !== generation) return;

      await get().loadProfileMe();
    } catch (error: unknown) {
      if (getTokens().sessionGeneration !== generation) return;

      throw error;
    }
  },
}));
