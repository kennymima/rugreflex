import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  isValidArdWorkerAuthorization: vi.fn(),
  processArdMarketJob: vi.fn(),
  rpc: vi.fn(),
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

describe("ARD worker heartbeat protection", () => {
  it("does not process a job when its heartbeat fails", async () => {
    mocks.isValidArdWorkerAuthorization.mockReturnValue(true);
    mocks.processArdMarketJob.mockResolvedValue({});
    mocks.rpc
      .mockResolvedValueOnce({
        data: [{
          id: "job-1",
          user_id: "user-1",
          asset_id: "asset-1",
          job_type: "market",
        }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: { message: "lease expired" },
      })
      .mockResolvedValueOnce({ data: null, error: null });

    mocks.createAdminClient.mockResolvedValue({ rpc: mocks.rpc });

    const response = await POST(new Request(
      "http://localhost/api/ard/worker",
      { method: "POST", headers: { authorization: "Bearer test-secret" } },
    ));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.processArdMarketJob).not.toHaveBeenCalled();
    expect(mocks.rpc.mock.calls[2][0]).toBe("ard_fail_monitoring_job");
    expect(mocks.rpc.mock.calls[2][1].p_error_code).toBe(
      "ARD_JOB_HEARTBEAT_FAILED",
    );
    expect(body.results.failed).toBe(1);
  });
});
