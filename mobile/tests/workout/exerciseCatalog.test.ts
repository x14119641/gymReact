import { describe, expect, test } from "@jest/globals";

import { exercises } from "@/src/mocks/exercises.mock";

describe("exercise catalog", () => {
  test("does not contain duplicate exercise IDs", () => {
    const ids = exercises.map((exercise) => exercise.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  test.each(exercises)(
    "$id has a valid identity, tracking type and default configuration",
    (exercise) => {
      expect(exercise.id.trim()).not.toBe("");
      expect(["reps", "duration"]).toContain(exercise.trackingType);

      const config = exercise.defaultConfig;

      expect(Number.isInteger(config.targetSets)).toBe(true);
      expect(config.targetSets).toBeGreaterThan(0);

      expect(Number.isInteger(config.restSeconds)).toBe(true);
      expect(config.restSeconds).toBeGreaterThanOrEqual(0);

      if (exercise.trackingType === "reps") {
        expect(Number.isInteger(config.targetRepsMin)).toBe(true);
        expect(config.targetRepsMin).toBeGreaterThan(0);

        expect(Number.isInteger(config.targetRepsMax)).toBe(true);
        expect(config.targetRepsMax).toBeGreaterThanOrEqual(
          config.targetRepsMin as number,
        );
      } else {
        expect(config.targetRepsMin).toBeNull();
        expect(config.targetRepsMax).toBeNull();
      }
    },
  );

  test("identifies plank as a duration-based exercise", () => {
    const plank = exercises.find((exercise) => exercise.id === "plank");

    expect(plank).toBeDefined();
    expect(plank?.trackingType).toBe("duration");
  });
});
