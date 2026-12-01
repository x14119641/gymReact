import * as SecureStore from "expo-secure-store";
import type { User } from "@/src/types/user";

export const AUTH_STORAGE_KEY = "auth-secure";

export type PersistedCredentials = {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;
};

export type CredentialReadResult =
  | { status: "missing" }
  | { status: "valid"; credentials: PersistedCredentials }
  | {
      status: "malformed";
      reason: "invalid-json" | "invalid-record" | "unsupported-version";
    }
  | { status: "unreadable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isToken(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" && value.trim().length > 0)
  );
}

function isCachedUser(value: unknown): value is User {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    typeof value.email === "string" &&
    typeof value.username === "string"
  );
}

function decodeCredentials(raw: string | null): CredentialReadResult {
  if (raw === null) {
    return { status: "missing" };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "malformed", reason: "invalid-json" };
  }

  if (!isRecord(parsed)) {
    return { status: "malformed", reason: "invalid-record" };
  }

  // Existing Zustand records use version 0.
  // Also accept the same envelope without an explicit version.
  if ("version" in parsed && parsed.version !== 0) {
    return { status: "malformed", reason: "unsupported-version" };
  }

  if (!isRecord(parsed.state)) {
    return { status: "malformed", reason: "invalid-record" };
  }

  const { accessToken, refreshToken, user } = parsed.state;

  if (
    !isToken(accessToken) ||
    !isToken(refreshToken) ||
    (user !== null && !isCachedUser(user))
  ) {
    return { status: "malformed", reason: "invalid-record" };
  }

  if (accessToken === null && refreshToken === null) {
    return user === null
      ? { status: "missing" }
      : { status: "malformed", reason: "invalid-record" };
  }

  // Select fields explicitly: persisted data cannot restore store actions,
  // session generations, hydration flags or unexpected user properties.
  return {
    status: "valid",
    credentials: {
      accessToken,
      refreshToken,
      user:
        user === null
          ? null
          : {
              id: user.id,
              email: user.email,
              username: user.username,
            },
    },
  };
}

export async function readStoredCredentials(): Promise<CredentialReadResult> {
  let raw: string | null;

  try {
    raw = await SecureStore.getItemAsync(AUTH_STORAGE_KEY);
  } catch {
    return { status: "unreadable" };
  }

  return decodeCredentials(raw);
}
