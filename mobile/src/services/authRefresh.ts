import axios from "axios";

const REFRESH_TIMEOUT_MS = 15_000;

export type RefreshResponse = {
  access_token: string;
  refresh_token?: string;
};

function isRefreshResponse(value: unknown): value is RefreshResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  if (
    !("access_token" in value) ||
    typeof value.access_token !== "string" ||
    value.access_token.trim().length === 0
  ) {
    return false;
  }

  return (
    !("refresh_token" in value) ||
    (typeof value.refresh_token === "string" &&
      value.refresh_token.trim().length > 0)
  );
}

export async function requestTokenRefresh(
  baseURL: string,
  refreshToken: string,
): Promise<RefreshResponse> {
  const response = await axios.post<unknown>(
    `${baseURL}/auth/refresh`,
    { refresh_token: refreshToken },
    {
      headers: { "Content-Type": "application/json" },
      timeout: REFRESH_TIMEOUT_MS,
    },
  );

  if (!isRefreshResponse(response.data)) {
    throw new Error("Invalid refresh response");
  }

  return response.data;
}
