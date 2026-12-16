"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/form-state";
import {
  deleteConnectionAction,
  enqueueConnectionJobAction,
  getConnectionJobAction,
} from "./actions";

type PendingAction = "test" | "sync" | "backfill" | "delete" | null;

const buttonClass =
  "rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-solar-400/60 disabled:cursor-not-allowed disabled:opacity-50";

export function ConnectionActions({
  connectionId,
  connectionLabel,
}: {
  connectionId: string;
  connectionLabel: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [result, setResult] = useState<ActionResult | null>(null);

  function run(
    action: PendingAction,
    task: (id: string) => Promise<ActionResult>,
  ) {
    if (isPending) return;

    setResult(null);
    setPendingAction(action);
    startTransition(async () => {
      try {
        const next = await task(connectionId);
        setResult(next);
        if (next.ok) router.refresh();
      } catch {
        setResult({ ok: false, message: "Action failed. Try again." });
      } finally {
        setPendingAction(null);
      }
    });
  }

  async function queued(type: "TEST" | "SYNC" | "BACKFILL"): Promise<ActionResult> {
    const queuedJob = await enqueueConnectionJobAction(connectionId, type);
    if (!queuedJob.ok || !queuedJob.jobId) return queuedJob;
    setResult({ ok: true, message: queuedJob.message });
    for (let attempt = 0; attempt < 120; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const job = await getConnectionJobAction(queuedJob.jobId);
      if (job.status === "SUCCEEDED" || job.status === "FAILED") {
        return { ok: job.status === "SUCCEEDED", message: job.message ?? "Request finished." };
      }
    }
    return { ok: false, message: "Still waiting for the worker. Check the connection before retrying." };
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => run("test", () => queued("TEST"))}
          className={buttonClass}
        >
          {pendingAction === "test" ? "Testing..." : "Test"}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => run("sync", () => queued("SYNC"))}
          className={buttonClass}
        >
          {pendingAction === "sync" ? "Syncing..." : "Sync now"}
        </button>
        <button
          type="button"
          disabled={isPending}
          title="Import the last 30 days of daily energy so rankings work from day one"
          onClick={() => run("backfill", () => queued("BACKFILL"))}
          className={buttonClass}
        >
          {pendingAction === "backfill" ? "Importing..." : "Backfill history"}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (
              window.confirm(
                `Delete "${connectionLabel}" and every plant, reading and alarm synced from it?`,
              )
            ) {
              run("delete", deleteConnectionAction);
            }
          }}
          className={`${buttonClass} border-red-400/20 text-red-300 hover:border-red-400/30 hover:text-red-200`}
        >
          {pendingAction === "delete" ? "Deleting..." : "Delete"}
        </button>
      </div>

      {result ? (
        <p
          role={result.ok ? "status" : "alert"}
          className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
            result.ok
              ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-300"
              : "border-red-400/20 bg-red-400/5 text-red-300"
          }`}
        >
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
