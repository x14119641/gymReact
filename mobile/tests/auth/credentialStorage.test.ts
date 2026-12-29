import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import * as SecureStore from "expo-secure-store";
import {
  AUTH_STORAGE_KEY,
  readStoredCredentials,
} from "@/src/services/credentialStorage";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const user = {
  id: 1,
  email: "a@example.com",
  username: "account-a",
};

const credentials = {
  accessToken: "access-a",
  refreshToken: "refresh-a",
  user,
};

const clearedCredentials = {
  accessToken: null,
  refreshToken: null,
  user: null,
};

function record(state: unknown = credentials): string {
  return JSON.stringify({ state, version: 0 });
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
});

afterEach(() => {
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});

describe("stored credential reads", () => {
  test.each([
    { name: "absent key", raw: null },
    { name: "existing cleared record", raw: record(clearedCredentials) },
  ])("recognizes $name as missing", async ({ raw }) => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(raw);

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "missing",
    });

    expect(SecureStore.getItemAsync).toHaveBeenCalledWith(AUTH_STORAGE_KEY);
  });

  test.each([
    {
      name: "existing version-zero record",
      raw: record(),
      expected: credentials,
    },
    {
      name: "refresh-only session with cached identity",
      raw: record({ ...credentials, accessToken: null }),
      expected: { ...credentials, accessToken: null },
    },
    {
      name: "access-only session with cached identity",
      raw: record({ ...credentials, refreshToken: null }),
      expected: { ...credentials, refreshToken: null },
    },
    {
      name: "credentials without a cached user",
      raw: record({ ...credentials, user: null }),
      expected: { ...credentials, user: null },
    },
    {
      name: "compatible envelope without a version",
      raw: JSON.stringify({ state: credentials }),
      expected: credentials,
    },
  ])("preserves $name", async ({ raw, expected }) => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(raw);

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "valid",
      credentials: expected,
    });
  });

  test("returns only supported credential and user fields", async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(
      record({
        ...credentials,
        sessionGeneration: 999,
        hydrated: true,
        setHydrated: "not-an-action",
        user: { ...user, unexpected: true },
      }),
    );

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "valid",
      credentials,
    });
  });

  test.each([
    { name: "broken JSON", raw: "{" },
    { name: "JSON null", raw: "null" },
    { name: "array envelope", raw: "[]" },
    { name: "primitive envelope", raw: '"invalid"' },
    { name: "missing state", raw: "{}" },
    { name: "array state", raw: record([]) },
    {
      name: "missing refresh-token field",
      raw: record({ accessToken: "access-a", user }),
    },
    {
      name: "numeric access token",
      raw: record({ ...credentials, accessToken: 123 }),
    },
    {
      name: "empty access token",
      raw: record({ ...credentials, accessToken: "" }),
    },
    {
      name: "blank refresh token",
      raw: record({ ...credentials, refreshToken: "   " }),
    },
    {
      name: "invalid cached user ID",
      raw: record({ ...credentials, user: { ...user, id: "1" } }),
    },
    {
      name: "incomplete cached user",
      raw: record({
        ...credentials,
        user: { id: 1, email: "a@example.com" },
      }),
    },
    {
      name: "missing cached-user field",
      raw: record({
        accessToken: "access-a",
        refreshToken: "refresh-a",
      }),
    },
    {
      name: "cached identity without any credentials",
      raw: record({ ...clearedCredentials, user }),
    },
    {
      name: "unsupported version",
      raw: JSON.stringify({ state: credentials, version: 1 }),
    },
    {
      name: "invalid version type",
      raw: JSON.stringify({ state: credentials, version: "0" }),
    },
  ])("classifies $name as malformed", async ({ raw }) => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(raw);

    await expect(readStoredCredentials()).resolves.toMatchObject({
      status: "malformed",
    });
  });

  test("distinguishes a rejected read from missing or malformed data", async () => {
    jest
      .mocked(SecureStore.getItemAsync)
      .mockRejectedValueOnce(new Error("SecureStore unavailable"));

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "unreadable",
    });
  });

  test("allows a later explicit read after an unreadable result", async () => {
    jest
      .mocked(SecureStore.getItemAsync)
      .mockRejectedValueOnce(new Error("SecureStore unavailable"))
      .mockResolvedValueOnce(record());

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "unreadable",
    });

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "valid",
      credentials,
    });

    expect(SecureStore.getItemAsync).toHaveBeenCalledTimes(2);
  });
});