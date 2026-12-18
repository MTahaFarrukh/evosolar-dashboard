"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ConnectionStatus } from "@prisma/client";
import { useReadingClock } from "@/components/dashboard/live-controls";
import { connectionErrors } from "@/components/dashboard/overview-data";
import { getFreshness } from "@/lib/freshness";
import { formatDateTime } from "@/lib/format";
import type { ActionResult } from "@/lib/form-state";
import {
  deleteConnectionAction,
  enqueueConnectionJobAction,
  getConnectionJobAction,
} from "./actions";

type PendingAction = "test" | "sync" | "backfill" | "delete" | null;

export function ConnectionActions({
  connectionId,
  connectionLabel,
  status, lastSyncAt, lastError, initialTime, supportsBackfill,
}: {
  connectionId: string;
  connectionLabel: string;
  status: ConnectionStatus;
  lastSyncAt: Date | null;
  lastError: string | null;
  initialTime: number;
  supportsBackfill: boolean;
}) {
  const router = useRouter();
  const freshness = getFreshness(lastSyncAt, useReadingClock(initialTime));
  const [phase, setPhase] = useState<"Submitting" | "Queued" | "Running">("Submitting");
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [result, setResult] = useState<ActionResult | null>(null);

  const isPending = pendingAction !== null;
  const busy = { sync: "Syncing", test: "Testing", backfill: "Importing", delete: "Deleting" };
  const idle = status !== "OK" ? connectionErrors[status] :
    { none: "Awaiting first sync", fresh: "Healthy", stale: "Stale" }[freshness.state];
  const label = !pendingAction ? idle : phase === "Running" ? busy[pendingAction] : phase;

  async function run(
    action: NonNullable<PendingAction>,
    task: (id: string) => Promise<ActionResult>,
  ) {
    if (isPending) return;

    setResult(null);
    setPendingAction(action);
    setPhase(action === "delete" ? "Running" : "Submitting");
    try {
      const next = await task(connectionId);
      setResult(next);
      router.refresh();
    } catch {
      setResult({ ok: false, message: "Action failed. Try again." });
    } finally {
      setPendingAction(null);
    }
  }

  async function queued(type: "TEST" | "SYNC" | "BACKFILL"): Promise<ActionResult> {
    const queuedJob = await enqueueConnectionJobAction(connectionId, type);
    if (!queuedJob.ok || !queuedJob.jobId) return queuedJob;
    setPhase("Queued");
    for (let attempt = 0; attempt < 120; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const job = await getConnectionJobAction(queuedJob.jobId);
      if (job.status === "RUNNING") setPhase("Running");
      if (job.status === "SUCCEEDED" || job.status === "FAILED") {
        return { ok: job.status === "SUCCEEDED", message: job.message ?? "Request finished." };
      }
    }
    return { ok: false, message: "Still waiting for the worker. Check the connection before retrying." };
  }

  return (
    <div className="connection-actions">
      <div className="source-state">
        <span role="status" className="status"
          data-state={isPending ? "busy" : status === "OK" ? freshness.state : "issue"}>
          {label}
        </span>
        <p>{isPending && phase === "Queued" ? "Waiting for the worker" :
          lastSyncAt && `Last sync ${formatDateTime(lastSyncAt)} PKT`}</p>
      </div>
      {lastError && !isPending && !result && <p role="alert">{lastError}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => run("test", () => queued("TEST"))}
        >
          Test
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => run("sync", () => queued("SYNC"))}
        >
          Sync now
        </button>
        {supportsBackfill && (
          <button type="button" disabled={isPending} title="Import 30 days of daily energy"
            onClick={() => run("backfill", () => queued("BACKFILL"))}>
            Backfill history
          </button>
        )}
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
          className="danger"
        >
          {pendingAction === "delete" ? "Deleting..." : "Delete"}
        </button>
      </div>

      {result ? (
        <p
          role={result.ok ? "status" : "alert"}
          className="feedback"
        >
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
