import axios from "axios";
import { Platform } from "react-native";
import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";

const DEFAULT_BASE_URL =
  Platform.OS === "android"
    ? "http://10.0.2.2:8000"
    : "http://127.0.0.1:8000";

type BootstrapOptions = {
  generation: number;
  isCancelled: () => boolean;
  onComplete: () => void;
};

type RefreshResponse = {
  access_token: string;
  refresh_token?: string;
};

export async function bootstrapAuth({
  generation,
  isCancelled,
  onComplete,
}: BootstrapOptions): Promise<void> {
  const isCurrent = () =>
    !isCancelled() &&
    useAuth.getState().sessionGeneration === generation;

  if (!isCurrent()) return;

  try {
    const { accessToken, refreshToken } = useAuth.getState();

    if (!accessToken && refreshToken) {
      const response = await axios.post<RefreshResponse>(
        `${DEFAULT_BASE_URL}/auth/refresh`,
        { refresh_token: refreshToken },
        { headers: { "Content-Type": "application/json" } },
      );

      if (!isCurrent()) return;

      const newAccess = response.data.access_token;
      const newRefresh = response.data.refresh_token ?? refreshToken;

      if (!newAccess) {
        throw new Error("No access_token in refresh response");
      }

      await useAuth.getState().setTokens(newAccess, newRefresh);

      if (!isCurrent()) return;
    }

    if (!useAuth.getState().accessToken) {
      userProfileRecord.getState().clearProfile();
      return;
    }

    await useAuth.getState().loadMe();

    if (!isCurrent()) return;
    if (!useAuth.getState().accessToken) return;

    const profileStatus = userProfileRecord.getState().status;

    if (profileStatus === "idle" || profileStatus === "error") {
      await userProfileRecord.getState().loadProfileMe();
    }
  } catch {
    if (!isCurrent()) return;

    // Preserve the current startup failure policy until Batch 3.
    await useAuth.getState().logout();
  } finally {
    if (isCurrent()) {
      onComplete();
    }
  }
}