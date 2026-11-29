import {
  Text,
  View,
  StyleSheet,
  Pressable,
  FlatList,
  TextInput,
  ScrollView,
} from "react-native";
import { BaseLayout } from "@/src/components/BaseLayout";
import { useTheme } from "@/src/theme/ThemeProvider";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { exercises } from "@/src/mocks/exercises.mock";
import { useState } from "react";
import {
  selectActiveSession,
  useWorkoutSessionStore,
} from "@/src/store/workoutSessionStore";

type WeightInputProps = {
  value: number | null;
  onChange: (value: number | null) => void;
  textColor: string;
  placeholderColor: string;
};

function WeightInput({
  value,
  onChange,
  textColor,
  placeholderColor,
}: WeightInputProps) {
  const [text, setText] = useState(value == null ? "" : String(value));

  const handleChange = (input: string) => {
    const normalized = input.replace(",", ".");

    if (!/^\d*(\.\d*)?$/.test(normalized)) return;

    setText(input);

    onChange(
      normalized === "" || normalized === "." ? null : Number(normalized),
    );
  };

  return (
    <TextInput
      value={text}
      onChangeText={handleChange}
      onBlur={() => setText(value == null ? "" : String(value))}
      keyboardType="decimal-pad"
      placeholder="—"
      placeholderTextColor={placeholderColor}
      style={{
        width: "100%",
        height: "100%",
        textAlign: "center",
        color: textColor,
        fontSize: 16,
        fontWeight: "600",
      }}
    />
  );
}

export default function ExerciseScreen() {
  const t = useTheme();

  const router = useRouter();

  const { exerciseId, sessionId, workoutExerciseId } = useLocalSearchParams<{
    exerciseId?: string | string[];
    sessionId?: string | string[];
    workoutExerciseId?: string | string[];
  }>();

  const isCatalogPreview =
    sessionId === undefined && workoutExerciseId === undefined;
  const exercise = exercises.find((item) => item.id === exerciseId);

  const workoutExercise = useWorkoutSessionStore((state) => {
    if (
      typeof sessionId !== "string" ||
      sessionId.trim() === "" ||
      typeof workoutExerciseId !== "string" ||
      workoutExerciseId.trim() === ""
    ) {
      return undefined;
    }

    const session = selectActiveSession(state);

    if (session?.id !== sessionId) return undefined;

    return session.exercises.find(
      (item) => item.id === workoutExerciseId && item.exerciseId === exerciseId,
    );
  });

  const workoutSets = workoutExercise?.sets ?? [];
  const storeUpdateSet = useWorkoutSessionStore((state) => state.updateSet);

  const getCurrentWorkoutExercise = () => {
    const session = useWorkoutSessionStore.getState().activeSession;
    if (typeof sessionId !== "string" || session?.id !== sessionId) {
      return undefined;
    }

    return session.exercises.find(
      (item) => item.id === workoutExerciseId && item.exerciseId === exerciseId,
    );
  };
  const updateSet: typeof storeUpdateSet = (...args) => {
    const currentExercise = getCurrentWorkoutExercise();

    if (!currentExercise || currentExercise.id !== args[0]) return;
    storeUpdateSet(...args);
  };

  const handleAddSet = () => {
    const currentExercise = getCurrentWorkoutExercise();
    if (!currentExercise) return;
    useWorkoutSessionStore.getState().addSet(currentExercise.id);
  };

  const handleDone = () => {
    if (!getCurrentWorkoutExercise()) return;

    router.back();
  };

  const [activeTab, setActiveTab] = useState<"exercise" | "overview">(
    "exercise",
  );

  if (!exercise || (!isCatalogPreview && !workoutExercise)) {
    return (
      <BaseLayout>
        <View style={styles.errorContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={40}
            color={t.colors.textMuted}
          />

          <Text style={{ color: t.colors.text }}>
            {!exercise
              ? "Exercise not found."
              : "This workout exercise is unavailable in the active session."}
          </Text>

          <Pressable onPress={() => router.back()}>
            <Text style={{ color: t.colors.primary }}>Go back</Text>
          </Pressable>
        </View>
      </BaseLayout>
    );
  }

  return (
    <BaseLayout>
      <Pressable
        style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
        onPress={() => router.back()}
      >
        <Ionicons name="arrow-back" size={20} color={t.colors.primary} />
      </Pressable>

      <Text style={[styles.title, { color: t.colors.text }]}>
        {exercise.title}
      </Text>

      <View style={styles.headerDetails}>
        {activeTab === "exercise" && (
          <View style={styles.configurationContent}>
            <View style={styles.configurationHeader}>
              <Text
                style={[styles.sectionLabel, { color: t.colors.textMuted }]}
              >
                WORKOUT CONFIGURATION
              </Text>

              <Ionicons
                name="options-outline"
                size={20}
                color={t.colors.textMuted}
              />
            </View>

            <View style={styles.configurationRow}>
              <View style={styles.configurationItem}>
                <Text
                  style={[styles.configLabel, { color: t.colors.textMuted }]}
                >
                  SETS
                </Text>
                <Text style={[styles.configValue, { color: t.colors.text }]}>
                  {workoutExercise?.config.targetSets != null
                    ? String(workoutExercise.config.targetSets).padStart(2, "0")
                    : "—"}
                </Text>
              </View>
              <View style={styles.configurationItem}>
                <Text
                  style={[styles.configLabel, { color: t.colors.textMuted }]}
                >
                  REP RANGE
                </Text>
                <Text style={[styles.configValue, { color: t.colors.text }]}>
                  {workoutExercise?.config.targetRepsMin != null &&
                  workoutExercise?.config.targetRepsMax != null
                    ? `${workoutExercise.config.targetRepsMin}–${workoutExercise.config.targetRepsMax}`
                    : "—"}
                </Text>
              </View>
              <View style={styles.configurationItem}>
                <Text
                  style={[styles.configLabel, { color: t.colors.textMuted }]}
                >
                  REST
                </Text>
                <Text style={[styles.configValue, { color: t.colors.text }]}>
                  {workoutExercise?.config.restSeconds != null
                    ? `${Math.floor(workoutExercise.config.restSeconds / 60)}:${String(workoutExercise.config.restSeconds % 60).padStart(2, "0")}`
                    : "—"}
                </Text>
              </View>
            </View>
          </View>
        )}

        {activeTab === "overview" && (
          <View style={styles.overviewHeader}>
            <View style={styles.exerciseMetadata}>
              <View
                style={[
                  styles.metadataChip,
                  { backgroundColor: t.colors.surface },
                ]}
              >
                <Ionicons
                  name="body-outline"
                  size={15}
                  color={t.colors.primary}
                />

                <Text style={{ color: t.colors.text }}>{exercise.muscle}</Text>
              </View>

              <View
                style={[
                  styles.metadataChip,
                  { backgroundColor: t.colors.surface },
                ]}
              >
                <Ionicons
                  name="barbell-outline"
                  size={15}
                  color={t.colors.primary}
                />

                <Text style={{ color: t.colors.text }}>
                  {exercise.equipment}
                </Text>
              </View>
            </View>

            <View style={styles.ratingRow}>
              <Text style={[styles.ratingLabel, { color: t.colors.textMuted }]}>
                MY RATING
              </Text>

              <View style={styles.stars}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Ionicons
                    key={star}
                    name="star-outline"
                    size={20}
                    color={t.colors.primary}
                  />
                ))}
              </View>
            </View>
          </View>
        )}
      </View>

      <View style={styles.tabBar}>
        {(["exercise", "overview"] as const).map((tab) => (
          <Pressable
            key={tab}
            onPress={() => setActiveTab(tab)}
            style={[
              styles.tab,
              {
                borderBottomColor:
                  activeTab === tab ? t.colors.primary : t.colors.border,
                borderBottomWidth: activeTab === tab ? 3 : 1,
              },
            ]}
          >
            <Text
              style={{
                color:
                  activeTab === tab ? t.colors.primary : t.colors.textMuted,
                fontWeight: activeTab === tab ? "700" : "500",
              }}
            >
              {tab === "exercise" ? "Exercise" : "Overview"}
            </Text>
          </Pressable>
        ))}
      </View>

      {activeTab === "exercise" && (
        <View style={styles.table}>
          {/* Set table headings */}

          <View style={styles.setRow}>
            <Text
              style={[
                styles.setColumn,
                styles.columnLabel,
                { color: t.colors.textMuted },
              ]}
            >
              SET
            </Text>

            <Text
              style={[
                styles.inputColumn,
                styles.columnLabel,
                { color: t.colors.textMuted },
              ]}
            >
              REPS
            </Text>

            <Text
              style={[
                styles.inputColumn,
                styles.columnLabel,
                { color: t.colors.textMuted },
              ]}
            >
              WEIGHT (KG)
            </Text>
          </View>

          <FlatList
            data={workoutSets}
            keyExtractor={(set) => set.id}
            style={styles.setList}
            contentContainerStyle={styles.setListContent}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item: set, index }) => (
              <View style={styles.setRow}>
                <View style={styles.setColumn}>
                  <View
                    style={[
                      styles.setBadge,
                      { backgroundColor: t.colors.surface },
                    ]}
                  >
                    <Text
                      style={[styles.setBadgeText, { color: t.colors.primary }]}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </Text>
                  </View>
                </View>
                <View style={styles.inputColumn}>
                  <View
                    style={[
                      styles.inputPlaceholder,
                      {
                        backgroundColor: t.colors.surface,
                        borderColor: t.colors.border,
                      },
                    ]}
                  >
                    <TextInput
                      value={set.reps != null ? String(set.reps) : ""}
                      onChangeText={(value) => {
                        if (value.trim() === "") {
                          updateSet(workoutExercise!.id, set.id, {
                            reps: null,
                          });
                          return;
                        }

                        if (!/^\d+$/.test(value)) return;

                        updateSet(workoutExercise!.id, set.id, {
                          reps: Number(value),
                        });
                      }}
                      keyboardType="number-pad"
                      placeholder={
                        workoutExercise?.config.targetRepsMin != null &&
                        workoutExercise?.config.targetRepsMax != null
                          ? `${workoutExercise.config.targetRepsMin}–${workoutExercise.config.targetRepsMax}`
                          : "—"
                      }
                      placeholderTextColor={t.colors.textMuted}
                      style={{
                        width: "100%",
                        height: "100%",
                        textAlign: "center",
                        color: t.colors.text,
                        fontSize: 16,
                        fontWeight: "600",
                      }}
                    />
                  </View>
                  <Text
                    style={[styles.lastTime, { color: t.colors.textMuted }]}
                  >
                    Last: x
                  </Text>
                </View>
                <View style={styles.inputColumn}>
                  <View
                    style={[
                      styles.inputPlaceholder,
                      {
                        backgroundColor: t.colors.surface,
                        borderColor: t.colors.border,
                      },
                    ]}
                  >
                    <WeightInput
                      value={set.weightKg}
                      onChange={(weightKg) => {
                        if (typeof workoutExerciseId !== "string") return;

                        updateSet(workoutExerciseId, set.id, { weightKg });
                      }}
                      textColor={t.colors.text}
                      placeholderColor={t.colors.textMuted}
                    />
                  </View>
                  <Text
                    style={[styles.lastTime, { color: t.colors.textMuted }]}
                  >
                    Last: y kg
                  </Text>
                </View>
              </View>
            )}
            ListFooterComponent={
              workoutExerciseId && workoutExercise ? (
                <Pressable
                  style={[
                    styles.addSetPlaceholder,
                    { borderColor: t.colors.border },
                  ]}
                  onPress={handleAddSet}
                >
                  <Ionicons
                    name="add-outline"
                    size={20}
                    color={t.colors.primary}
                  />
                  <Text style={{ color: t.colors.primary, fontWeight: "600" }}>
                    Add set
                  </Text>
                </Pressable>
              ) : undefined
            }
          />
        </View>
      )}

      {activeTab === "overview" && (
        <ScrollView
          style={{ flex: 1, minHeight: 0 }}
          contentContainerStyle={styles.overviewContent}
        >
          {/* Media placeholder */}

          <View
            style={[
              styles.mediaPlaceholder,
              {
                backgroundColor: t.colors.surface,

                borderColor: t.colors.border,
              },
            ]}
          >
            <Ionicons
              name="play-circle-outline"
              size={44}
              color={t.colors.textMuted}
            />

            <Text style={{ color: t.colors.text }}>Exercise demonstration</Text>

            <Text style={[styles.mediaHint, { color: t.colors.textMuted }]}>
              Video coming later
            </Text>
          </View>

          <View style={styles.overviewSection}>
            <Text style={[styles.overviewHeading, { color: t.colors.text }]}>
              Muscles worked
            </Text>

            <View
              style={[
                styles.musclePlaceholder,

                {
                  backgroundColor: t.colors.surface,

                  borderColor: t.colors.border,
                },
              ]}
            >
              <View style={styles.muscleView}>
                <Ionicons
                  name="body-outline"
                  size={42}
                  color={t.colors.textMuted}
                />

                <Text style={{ color: t.colors.textMuted }}>Front view</Text>
              </View>

              <View style={styles.muscleView}>
                <Ionicons
                  name="body-outline"
                  size={42}
                  color={t.colors.textMuted}
                />

                <Text style={{ color: t.colors.textMuted }}>Back view</Text>
              </View>
            </View>
          </View>

          {/* Instructions placeholder */}

          <View style={styles.overviewSection}>
            <Text style={[styles.overviewHeading, { color: t.colors.text }]}>
              Instructions
            </Text>

            <Text style={{ color: t.colors.textMuted, lineHeight: 22 }}>
              Exercise instructions will be available here.
            </Text>
          </View>
        </ScrollView>
      )}

      {!isCatalogPreview && (
        <View style={styles.doneArea}>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.doneButton,
              { backgroundColor: t.colors.primary },
              pressed && styles.pressed,
            ]}
            onPress={handleDone}
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={22}
              color={t.colors.onPrimary}
            />
            <Text style={[styles.doneText, { color: t.colors.onPrimary }]}>
              Done
            </Text>
          </Pressable>
        </View>
      )}
    </BaseLayout>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    alignSelf: "flex-start",
    padding: 6,
  },

  pressed: { opacity: 0.75 },

  headerDetails: {
    height: 100,
  },

  errorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },

  title: {
    fontSize: 24,
    fontWeight: "700",
    marginTop: 12,
  },

  tabBar: {
    flexDirection: "row",
    marginTop: 16,
  },

  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
  },

  table: {
    flex: 1,
    minHeight: 0,
    marginTop: 12,
    gap: 8,
  },

  setList: {
    flex: 1,
    minHeight: 0,
    marginRight: -6,
    paddingRight: 6,
  },

  setListContent: {
    paddingBottom: 16,
  },

  setRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 5,
  },

  setBadge: {
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },

  setBadgeText: {
    fontSize: 16,
    fontWeight: "700",
  },

  inputPlaceholder: {
    width: "100%",
    height: 42,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },

  addSetPlaceholder: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 10,
    marginTop: 8,
    marginBottom: 8,
  },

  configurationContent: {
    marginTop: 4,
    gap: 6,
  },

  configurationHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.2,
  },

  configurationRow: {
    flexDirection: "row",
    marginTop: 8,
  },

  configurationItem: {
    flex: 1,
    gap: 5,
  },

  configLabel: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.8,
  },

  configValue: {
    fontSize: 22,
    fontWeight: "700",
  },

  setColumn: {
    width: 54,
    justifyContent: "flex-start",
    alignItems: "center",
  },

  inputColumn: {
    flex: 1,
    alignItems: "center",
  },

  columnLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.5,
    textAlign: "center",
  },

  lastTime: {
    fontSize: 12,
    marginTop: 4,
  },

  setDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 64,
    marginTop: 5,
    marginBottom: 5,
  },

  overviewContent: {
    paddingTop: 20,
    paddingBottom: 16,
    gap: 28,
  },

  mediaPlaceholder: {
    height: 190,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  mediaHint: {
    fontSize: 12,
  },

  overviewSection: {
    gap: 14,
  },

  overviewHeading: {
    fontSize: 17,
    fontWeight: "700",
  },

  musclePlaceholder: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 28,
  },

  muscleView: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  exerciseMetadata: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },

  metadataChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },

  overviewHeader: {
    gap: 14,
  },

  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  ratingLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1,
  },

  stars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  doneArea: {
    marginTop: "auto",
    paddingTop: 12,
    paddingBottom: 16,
    flexShrink: 0,
  },

  doneButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },

  doneText: {
    fontWeight: "700",
    fontSize: 16,
  },
});
