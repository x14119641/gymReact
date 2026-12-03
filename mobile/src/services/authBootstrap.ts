import { getSessionRefresh } from "./authRefresh";
import { Platform } from "react-native";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";

const DEFAULT_BASE_URL =
  Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://127.0.0.1:8000";

type BootstrapOptions = {
  generation: number;
  isCancelled: () => boolean;
  onComplete: () => void;
};

export async function bootstrapAuth({
  generation,
  isCancelled,
  onComplete,
}: BootstrapOptions): Promise<void> {
  const isCurrent = () =>
    !isCancelled() && useAuth.getState().sessionGeneration === generation;

  if (!isCurrent()) return;

  try {
    const { accessToken, refreshToken } = useAuth.getState();

    if (!accessToken && refreshToken) {
      await getSessionRefresh(DEFAULT_BASE_URL, generation, isCurrent);

      if (!isCurrent()) return;
    }

    await useAuth.getState().loadMe(isCurrent);

    if (!isCurrent()) return;
    if (!useAuth.getState().accessToken) return;

    const profileStatus = userProfileRecord.getState().status;

    if (profileStatus === "idle" || profileStatus === "error") {
      await userProfileRecord.getState().loadProfileMe(isCurrent);
    }
  } catch {
    if (!isCurrent()) return;

    // Refresh credential rejection is handled by the shared coordinator.
    // Other failures end this attempt without clearing the session.
  } finally {
    if (isCurrent()) {
      onComplete();
    }
  }
}
