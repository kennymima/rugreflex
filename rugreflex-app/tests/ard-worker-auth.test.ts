import { afterEach, describe, expect, it } from "vitest";
import { isValidArdWorkerAuthorization } from "@/lib/ard/worker-auth";

const secret = "ard-local-test-secret-0123456789";

afterEach(() => {
  delete process.env.ARD_WORKER_SECRET;
});

describe("ARD worker authorization", () => {
  it("rejects a missing configured secret", () => {
    expect(isValidArdWorkerAuthorization(`Bearer ${secret}`)).toBe(false);
  });

  it("rejects secrets shorter than 32 characters", () => {
    process.env.ARD_WORKER_SECRET = "short-secret";
    expect(isValidArdWorkerAuthorization("Bearer short-secret")).toBe(false);
  });

  it("rejects a missing or incorrectly formatted bearer token", () => {
    process.env.ARD_WORKER_SECRET = secret;
    expect(isValidArdWorkerAuthorization(null)).toBe(false);
    expect(isValidArdWorkerAuthorization(secret)).toBe(false);
  });

  it("rejects an incorrect token", () => {
    process.env.ARD_WORKER_SECRET = secret;
    expect(isValidArdWorkerAuthorization(`Bearer ${secret}wrong`)).toBe(false);
  });

  it("accepts the exact configured bearer token", () => {
    process.env.ARD_WORKER_SECRET = secret;
    expect(isValidArdWorkerAuthorization(`Bearer ${secret}`)).toBe(true);
  });
});
