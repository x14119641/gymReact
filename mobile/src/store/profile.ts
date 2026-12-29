import { create } from "zustand";
import type { ProfileUserRecord } from "@/src/types/user";
import { loadMyProfile, submitOnboarding } from "../services/profile";
import { getTokens } from "../services/authRuntime";
import type { OnboardingAnswers } from "../features/onboarding/model/types";
import type { ProfileAvailability } from "../services/authReadiness";

type ProfileStatus = "idle" | "loading" | "ready" | "missing" | "error";

type ProfileRecordState = {
  status: ProfileStatus;
  profile: ProfileUserRecord | null;
  error: string | null;
  availability: ProfileAvailability;

  loadProfileMe: (isEligible?: () => boolean) => Promise<void>;
  clearProfile: () => void;
  completeOnboarding: (answers: OnboardingAnswers) => Promise<void>;
};

export const userProfileRecord = create<ProfileRecordState>()((set, get) => ({
  status: "idle",
  profile: null,
  error: null,
  availability: "unknown",

  clearProfile: () =>
    set({
      status: "idle",
      availability: "unknown",
      profile: null,
      error: null,
    }),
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

      // The current backend explicitly returns JSON null for no profile.
      if (res === null) {
        set({
          status: "missing",
          availability: "missing",
          profile: null,
        });
        return;
      }

      if (
        typeof res !== "object" ||
        Array.isArray(res) ||
        typeof res.goal !== "string" ||
        typeof res.days_per_week !== "string" ||
        typeof res.experience_level !== "string" ||
        typeof res.session_length !== "string"
      ) {
        throw new Error("Invalid profile response");
      }

      set({
        status: "ready",
        availability: "present",
        profile: res,
      });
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
