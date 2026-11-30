import { isAxiosError } from "axios";
import { requestTokenRefresh, type RefreshResponse } from "./authRefresh";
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
      let refreshedTokens: RefreshResponse;

      try {
        refreshedTokens = await requestTokenRefresh(
          DEFAULT_BASE_URL,
          refreshToken,
        );
      } catch (error: unknown) {
        if (!isCurrent()) return;

        if (isAxiosError(error) && error.response?.status === 401) {
          await useAuth.getState().logout();
        }

        return;
      }

      if (!isCurrent()) return;

      await useAuth
        .getState()
        .setTokens(
          refreshedTokens.access_token,
          refreshedTokens.refresh_token ?? refreshToken,
        );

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

    // End this attempt without clearing the session.
    // User/profile failures are not refresh credential rejection.
  } finally {
    if (isCurrent()) {
      onComplete();
    }
  }
}
