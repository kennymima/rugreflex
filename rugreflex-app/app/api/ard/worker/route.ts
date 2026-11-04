import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { isValidArdWorkerAuthorization } from "@/lib/ard/worker-auth";
import { processArdMarketJob } from "@/lib/ard/market-processor";

export const runtime = "nodejs";

type ArdJob = {
  id: string;
  user_id: string;
  asset_id: string;
  job_type: string;
};

export async function POST(request: Request) {
  if (
    !isValidArdWorkerAuthorization(
      request.headers.get("authorization"),
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const admin = await createAdminClient();
  const workerId = randomUUID();

  const { data, error } = await admin.rpc(
    "ard_claim_monitoring_jobs",
    {
      p_worker_id: workerId,
      p_batch_size: 10,
      p_lease_seconds: 120,
    },
  );

  if (error) {
    return NextResponse.json(
      { success: false, error: "JOB_CLAIM_FAILED" },
      { status: 500 },
    );
  }

  const jobs = (data ?? []) as ArdJob[];
  const results = {
    claimed: jobs.length,
    processed: 0,
    paused: 0,
    failed: 0,
    leaseLost: 0,
    failureRecordErrors: 0,
  };

  for (const job of jobs) {
    if (job.job_type !== "market") {
      const { data: pausedRows, error: pauseError } = await admin
        .from("ard_monitoring_jobs")
        .update({
          status: "paused",
          lease_owner: null,
          lease_expires_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id)
        .eq("status", "active")
        .eq("lease_owner", workerId)
        .gt("lease_expires_at", new Date().toISOString())
        .select("id");

      if (pauseError) {
        results.failed++;
      } else if (pausedRows?.length === 1) {
        results.paused++;
      } else {
        results.leaseLost++;
      }

      continue;
    }

    try {
      const { error: heartbeatError } = await admin.rpc(
        "ard_heartbeat_monitoring_job",
        {
          p_job_id: job.id,
          p_worker_id: workerId,
          p_lease_seconds: 120,
        },
      );

      if (heartbeatError) {
        throw new Error("ARD_JOB_HEARTBEAT_FAILED");
      }

      await processArdMarketJob(job);

      const { error: completeError } = await admin.rpc(
        "ard_complete_monitoring_job",
        {
          p_job_id: job.id,
          p_worker_id: workerId,
        },
      );

      if (completeError) {
        throw new Error("ARD_JOB_COMPLETION_FAILED");
      }

      results.processed++;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "";

      const errorCode = /^ARD_[A-Z_]+$/.test(message)
        ? message
        : "ARD_WORKER_PROCESSING_FAILED";

      const { error: failError } = await admin.rpc(
        "ard_fail_monitoring_job",
        {
          p_job_id: job.id,
          p_worker_id: workerId,
          p_error_code: errorCode,
        },
      );

      results.failed++;
      if (failError) {
        results.failureRecordErrors++;
      }
    }
  }

  return NextResponse.json({
    success: true,
    workerId,
    results,
  });
}
