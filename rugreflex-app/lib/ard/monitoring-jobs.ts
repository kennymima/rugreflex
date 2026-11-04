import { createAdminClient } from "@/lib/supabase/server";

const JOB_TYPES = [
  "market",
  "liquidity",
  "wallet_activity",
  "threat_analysis",
] as const;

export async function ensureArdMonitoringJobs(
  userId: string,
  assetId: string,
) {
  const admin = await createAdminClient();

  const jobs = JOB_TYPES.map((job_type) => ({
    user_id: userId,
    asset_id: assetId,
    job_type,
    status: "queued",
    interval_seconds: 60,
    next_run_at: new Date().toISOString(),
  }));

  const { error } = await admin
    .from("ard_monitoring_jobs")
    .upsert(jobs, {
      onConflict: "asset_id,job_type",
      ignoreDuplicates: true,
    });

  if (error) {
    throw new Error("Unable to register ARD monitoring jobs.");
  }

  return { registered: JOB_TYPES.length };
}
