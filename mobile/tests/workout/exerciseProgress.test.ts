import { describe, expect, test } from "@jest/globals";

import { isSetLogged } from "@/src/features/workout/utils/exerciseProgress";
import type { WorkoutSet } from "@/src/types/workout";

function createSet(patch: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id: "set-1",
    reps: null,
    weightKg: null,
    durationSeconds: null,
    ...patch,
  };
}

describe("isSetLogged", () => {
  describe("repetition validation", () => {
    test.each([1, 8, 20])(
      "accepts %p positive integer repetitions without weight",
      (reps) => {
        expect(isSetLogged(createSet({ reps }), "reps")).toBe(true);
      },
    );

    test.each([null, 0, -1, 1.5, NaN, Infinity, -Infinity])(
      "rejects %p repetitions",
      (reps) => {
        expect(isSetLogged(createSet({ reps }), "reps")).toBe(false);
      },
    );
  });

  describe("weight validation", () => {
    test.each([null, 0, 12.5])(
      "accepts weight %p for otherwise valid reps and duration sets",
      (weightKg) => {
        const repetitionSet = createSet({ reps: 8, weightKg });
        const durationSet = createSet({ durationSeconds: 30, weightKg });

        expect(isSetLogged(repetitionSet, "reps")).toBe(true);
        expect(isSetLogged(durationSet, "duration")).toBe(true);
      },
    );

    test.each([-1, NaN, Infinity, -Infinity])(
      "rejects weight %p for both tracking types",
      (weightKg) => {
        const repetitionSet = createSet({ reps: 8, weightKg });
        const durationSet = createSet({ durationSeconds: 30, weightKg });

        expect(isSetLogged(repetitionSet, "reps")).toBe(false);
        expect(isSetLogged(durationSet, "duration")).toBe(false);
      },
    );
  });

  describe("duration validation", () => {
    test.each([0.5, 1, 60])(
      "accepts %p positive finite seconds without weight",
      (durationSeconds) => {
        expect(isSetLogged(createSet({ durationSeconds }), "duration")).toBe(
          true,
        );
      },
    );

    test.each([null, 0, -1, NaN, Infinity, -Infinity])(
      "rejects %p seconds",
      (durationSeconds) => {
        expect(isSetLogged(createSet({ durationSeconds }), "duration")).toBe(
          false,
        );
      },
    );
  });

  describe("tracking type", () => {
    test("duration alone does not log a repetition-based set", () => {
      const set = createSet({ durationSeconds: 30 });

      expect(isSetLogged(set, "reps")).toBe(false);
    });

    test("repetitions alone do not log a duration-based set", () => {
      const set = createSet({ reps: 8 });

      expect(isSetLogged(set, "duration")).toBe(false);
    });
  });
});
