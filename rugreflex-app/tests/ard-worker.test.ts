import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  isValidArdWorkerAuthorization: vi.fn(),
  processArdMarketJob: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: mocks.createAdminClient,
}));

vi.mock("@/lib/ard/worker-auth", () => ({
  isValidArdWorkerAuthorization: mocks.isValidArdWorkerAuthorization,
}));

vi.mock("@/lib/ard/market-processor", () => ({
  processArdMarketJob: mocks.processArdMarketJob,
}));

import { POST } from "@/app/api/ard/worker/route";

const marketJob = {
  id: "job-1",
  user_id: "user-1",
  asset_id: "asset-1",
  job_type: "market",
};

function makeRequest(authorization = "Bearer test-secret") {
  return new Request("http://localhost/api/ard/worker", {
    method: "POST",
    headers: { authorization },
  });
}

describe("ARD worker POST route", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.isValidArdWorkerAuthorization.mockReturnValue(true);
    mocks.processArdMarketJob.mockResolvedValue({ skipped: false });

    mocks.rpc.mockResolvedValue({ data: null, error: null });

    const query = {
      update: vi.fn(),
      eq: vi.fn(),
      gt: vi.fn(),
      select: vi.fn(),
    };

    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.gt.mockReturnValue(query);
    query.select.mockResolvedValue({
      data: [{ id: "job-1" }],
      error: null,
    });

    mocks.from.mockReturnValue(query);

    mocks.createAdminClient.mockResolvedValue({
      rpc: mocks.rpc,
      from: mocks.from,
    });
  });

  it("rejects unauthorized requests without creating an admin client", async () => {
    mocks.isValidArdWorkerAuthorization.mockReturnValue(false);

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });

  it("returns 500 when claiming jobs fails", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "database error" },
    });

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error).toBe("JOB_CLAIM_FAILED");
  });

  it("returns zero counters when no jobs are available", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: [], error: null });

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.results).toEqual({
      claimed: 0,
      processed: 0,
      paused: 0,
      failed: 0,
      leaseLost: 0,
      failureRecordErrors: 0,
    });
  });

  it("heartbeats, processes, and completes a market job", async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: [marketJob], error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: null });

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.processArdMarketJob).toHaveBeenCalledWith(marketJob);
    expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      "ard_claim_monitoring_jobs",
      "ard_heartbeat_monitoring_job",
      "ard_complete_monitoring_job",
    ]);
    expect(body.results.processed).toBe(1);
    expect(body.results.failed).toBe(0);
  });

  it("pauses unsupported job types while the lease is still owned", async () => {
    const unsupportedJob = { ...marketJob, job_type: "wallet_activity" };
    mocks.rpc.mockResolvedValueOnce({
      data: [unsupportedJob],
      error: null,
    });

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.from).toHaveBeenCalledWith("ard_monitoring_jobs");
    expect(mocks.processArdMarketJob).not.toHaveBeenCalled();
    expect(body.results.paused).toBe(1);
  });

  it("records a processing failure with its ARD error code", async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: [marketJob], error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: null });

    mocks.processArdMarketJob.mockRejectedValue(
      new Error("ARD_MARKET_PROVIDER_TIMEOUT"),
    );

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.rpc.mock.calls[2][0]).toBe("ard_fail_monitoring_job");
    expect(mocks.rpc.mock.calls[2][1].p_error_code).toBe(
      "ARD_MARKET_PROVIDER_TIMEOUT",
    );
    expect(body.results.failed).toBe(1);
  });

  it("records a completion failure instead of counting the job as processed", async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: [marketJob], error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "completion failed" },
      })
      .mockResolvedValueOnce({ data: null, error: null });

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.rpc.mock.calls[3][0]).toBe("ard_fail_monitoring_job");
    expect(mocks.rpc.mock.calls[3][1].p_error_code).toBe(
      "ARD_JOB_COMPLETION_FAILED",
    );
    expect(body.results.processed).toBe(0);
    expect(body.results.failed).toBe(1);
  });

  it("reports when recording a job failure also fails", async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: [marketJob], error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "failure record unavailable" },
      });

    mocks.processArdMarketJob.mockRejectedValue(
      new Error("provider unavailable"),
    );

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.results.failed).toBe(1);
    expect(body.results.failureRecordErrors).toBe(1);
  });
});
