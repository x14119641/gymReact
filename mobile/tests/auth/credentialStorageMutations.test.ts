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
  clearStoredCredentials,
  readStoredCredentials,
  writeStoredCredentials,
  type CredentialMutationResult,
  type PersistedCredentials,
} from "@/src/services/credentialStorage";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const credentialsA: PersistedCredentials = {
  accessToken: "access-a",
  refreshToken: "refresh-a",
  user: {
    id: 1,
    email: "a@example.com",
    username: "account-a",
  },
};

const credentialsB: PersistedCredentials = {
  accessToken: "access-b",
  refreshToken: "refresh-b",
  user: {
    id: 2,
    email: "b@example.com",
    username: "account-b",
  },
};

const newerCredentialsB: PersistedCredentials = {
  ...credentialsB,
  accessToken: "newer-access-b",
};

const clearedCredentials: PersistedCredentials = {
  accessToken: null,
  refreshToken: null,
  user: null,
};

function record(state: PersistedCredentials): string {
  return JSON.stringify({ state, version: 0 });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

let disk: Map<string, string>;
let operations: Promise<CredentialMutationResult>[];
let releaseGates: (() => void)[];

function gate() {
  const pending = deferred<void>();
  releaseGates.push(() => pending.resolve(undefined));
  return pending;
}

function write(credentials: PersistedCredentials) {
  const completion = writeStoredCredentials(credentials);
  operations.push(completion);
  return completion;
}

function clear() {
  const completion = clearStoredCredentials();
  operations.push(completion);
  return completion;
}

beforeEach(() => {
  jest.resetAllMocks();

  disk = new Map();
  operations = [];
  releaseGates = [];

  jest
    .mocked(SecureStore.getItemAsync)
    .mockImplementation(async (key) => disk.get(key) ?? null);

  jest
    .mocked(SecureStore.setItemAsync)
    .mockImplementation(async (key, value) => {
      disk.set(key, value);
    });

  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => {
    disk.delete(key);
  });
});

afterEach(async () => {
  // Release outstanding native calls even if an assertion failed.
  for (const release of releaseGates) {
    release();
  }

  try {
    await Promise.all(operations);
  } finally {
    jest.restoreAllMocks();
  }
});

describe("ordered credential mutations", () => {
  test("writes the compatible envelope and round-trips through the reader", async () => {
    await expect(write(credentialsA)).resolves.toEqual({
      operation: "write",
      status: "succeeded",
    });

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      AUTH_STORAGE_KEY,
      record(credentialsA),
    );
    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsA));

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "valid",
      credentials: credentialsA,
    });

    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  test("runs multiple writes in submission order", async () => {
    const started = deferred<void>();
    const pending = gate();

    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementationOnce(async (key, value) => {
        started.resolve(undefined);
        await pending.promise;
        disk.set(key, value);
      });

    const first = write(credentialsA);
    await started.promise;

    const second = write(credentialsB);
    const third = write(newerCredentialsB);

    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
    expect(disk.has(AUTH_STORAGE_KEY)).toBe(false);

    pending.resolve(undefined);

    await expect(Promise.all([first, second, third])).resolves.toEqual([
      { operation: "write", status: "succeeded" },
      { operation: "write", status: "succeeded" },
      { operation: "write", status: "succeeded" },
    ]);

    expect(
      jest.mocked(SecureStore.setItemAsync).mock.calls.map((call) => call[1]),
    ).toEqual([
      record(credentialsA),
      record(credentialsB),
      record(newerCredentialsB),
    ]);

    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(newerCredentialsB));
  });

  test("captures serialized snapshots before queued objects are mutated", async () => {
    const started = deferred<void>();
    const pending = gate();

    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementationOnce(async (key, value) => {
        started.resolve(undefined);
        await pending.promise;
        disk.set(key, value);
      });

    const first = write(credentialsA);
    await started.promise;

    const queuedUser = {
      id: 2,
      email: "b@example.com",
      username: "original-name",
    };

    const queuedCredentials: PersistedCredentials = {
      ...credentialsB,
      user: queuedUser,
    };

    const expected = record(queuedCredentials);
    const second = write(queuedCredentials);

    queuedCredentials.accessToken = "changed-after-submission";
    queuedCredentials.refreshToken = "changed-refresh";
    queuedUser.username = "changed-name";

    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);

    pending.resolve(undefined);
    await Promise.all([first, second]);

    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      AUTH_STORAGE_KEY,
      expected,
    );
    expect(disk.get(AUTH_STORAGE_KEY)).toBe(expected);
  });

  test("handles a preparation error from a credential getter", async () => {
    let getterCalled = false;

    const brokenCredentials: PersistedCredentials = {
      get accessToken(): string {
        getterCalled = true;
        throw new Error("Cannot read credentials");
      },
      refreshToken: "refresh-a",
      user: null,
    };

    const failed = write(brokenCredentials);

    // Preparation must happen during submission, before queue execution.
    expect(getterCalled).toBe(true);

    await expect(failed).resolves.toEqual({
      operation: "write",
      status: "failed",
      reason: "preparation-failed",
    });

    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();

    await expect(write(credentialsB)).resolves.toEqual({
      operation: "write",
      status: "succeeded",
    });
    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsB));
  });

  test.each(["write", "clear"] as const)(
    "%s serialization failure leaves the queue usable",
    async (operation) => {
      const stringify = jest
        .spyOn(JSON, "stringify")
        .mockImplementationOnce(() => {
          throw new Error("Serialization failed");
        });

      const failed = operation === "write" ? write(credentialsA) : clear();

      // Restoring immediately also verifies serialization was not deferred.
      stringify.mockRestore();

      await expect(failed).resolves.toEqual({
        operation,
        status: "failed",
        reason: "preparation-failed",
      });

      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();

      await expect(write(credentialsB)).resolves.toEqual({
        operation: "write",
        status: "succeeded",
      });
      expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsB));
    },
  );

  test.each(["rejection", "synchronous throw"] as const)(
    "a native write %s does not block the next write",
    async (failure) => {
      if (failure === "rejection") {
        jest
          .mocked(SecureStore.setItemAsync)
          .mockRejectedValueOnce(new Error("Write failed"));
      } else {
        jest.mocked(SecureStore.setItemAsync).mockImplementationOnce(() => {
          throw new Error("Write failed");
        });
      }

      const failed = write(credentialsA);
      const next = write(credentialsB);

      await expect(failed).resolves.toEqual({
        operation: "write",
        status: "failed",
        reason: "storage-failed",
      });
      await expect(next).resolves.toEqual({
        operation: "write",
        status: "succeeded",
      });

      expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsB));
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    },
  );

  test("clearing waits for an older write and leaves no restorable session", async () => {
    disk.set(AUTH_STORAGE_KEY, record(credentialsA));

    const started = deferred<void>();
    const pending = gate();

    jest
      .mocked(SecureStore.setItemAsync)
      .mockImplementationOnce(async (key, value) => {
        started.resolve(undefined);
        await pending.promise;
        disk.set(key, value);
      });

    const olderWrite = write(credentialsB);
    await started.promise;

    const clearing = clear();

    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsA));

    pending.resolve(undefined);

    await expect(Promise.all([olderWrite, clearing])).resolves.toEqual([
      { operation: "write", status: "succeeded" },
      { operation: "clear", status: "succeeded" },
    ]);

    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(clearedCredentials));
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "missing",
    });
  });

  test("deletes the record when the clearing write fails", async () => {
    disk.set(AUTH_STORAGE_KEY, record(credentialsA));

    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Clearing write failed"));

    await expect(clear()).resolves.toEqual({
      operation: "clear",
      status: "succeeded",
    });

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(AUTH_STORAGE_KEY);
    expect(disk.has(AUTH_STORAGE_KEY)).toBe(false);

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "missing",
    });
  });

  test("fallback deletion holds the queue before a newer account is saved", async () => {
    disk.set(AUTH_STORAGE_KEY, record(credentialsA));

    const deletionStarted = deferred<void>();
    const pendingDeletion = gate();

    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Clearing write failed"));

    jest
      .mocked(SecureStore.deleteItemAsync)
      .mockImplementationOnce(async (key) => {
        deletionStarted.resolve(undefined);
        await pendingDeletion.promise;
        disk.delete(key);
      });

    const clearing = clear();
    const newerWrite = write(credentialsB);

    await deletionStarted.promise;

    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsA));

    pendingDeletion.resolve(undefined);

    await expect(Promise.all([clearing, newerWrite])).resolves.toEqual([
      { operation: "clear", status: "succeeded" },
      { operation: "write", status: "succeeded" },
    ]);

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsB));

    await expect(readStoredCredentials()).resolves.toEqual({
      status: "valid",
      credentials: credentialsB,
    });
  });

  test.each(["rejection", "synchronous throw"] as const)(
    "failed clearing with deletion %s reports the restart risk and permits retry",
    async (failure) => {
      disk.set(AUTH_STORAGE_KEY, record(credentialsA));

      jest
        .mocked(SecureStore.setItemAsync)
        .mockRejectedValueOnce(new Error("Clearing write failed"));

      if (failure === "rejection") {
        jest
          .mocked(SecureStore.deleteItemAsync)
          .mockRejectedValueOnce(new Error("Deletion failed"));
      } else {
        jest.mocked(SecureStore.deleteItemAsync).mockImplementationOnce(() => {
          throw new Error("Deletion failed");
        });
      }

      await expect(clear()).resolves.toEqual({
        operation: "clear",
        status: "failed",
        reason: "storage-failed",
      });

      expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
      expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(credentialsA));

      // A fresh read still finds the old credentials. Failure must not
      // be reported as durable logout.
      await expect(readStoredCredentials()).resolves.toEqual({
        status: "valid",
        credentials: credentialsA,
      });

      await expect(clear()).resolves.toEqual({
        operation: "clear",
        status: "succeeded",
      });

      expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(clearedCredentials));
      expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);

      await expect(readStoredCredentials()).resolves.toEqual({
        status: "missing",
      });
    },
  );

  test("an intentionally ignored failed write still allows clearing", async () => {
    disk.set(AUTH_STORAGE_KEY, record(credentialsA));

    jest
      .mocked(SecureStore.setItemAsync)
      .mockRejectedValueOnce(new Error("Write failed"));

    void write(credentialsB);

    await expect(clear()).resolves.toEqual({
      operation: "clear",
      status: "succeeded",
    });

    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(2);
    expect(disk.get(AUTH_STORAGE_KEY)).toBe(record(clearedCredentials));
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });
});
