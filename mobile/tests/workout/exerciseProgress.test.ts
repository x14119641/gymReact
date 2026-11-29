import { expect, test } from "@jest/globals";
import { isSetLogged } from "@/src/features/workout/utils/exerciseProgress";
import type { WorkoutSet } from "@/src/types/workout";

test("counts a repetition set as logged when weight is ommited", () => {
    const set: WorkoutSet = {
        id:"set-1",
        reps:8,
        weightKg:null,
        durationSeconds:null,
    };

    expect(isSetLogged(set, "reps")).toBe(true)
});