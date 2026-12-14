import type {
  AlarmSeverity,
  ConnectionStatus,
  HealthStatus,
} from "@prisma/client";
import { Badge, type BadgeTone } from "./badge";

const healthTones: Record<HealthStatus, BadgeTone> = {
  ONLINE: "green",
  OFFLINE: "slate",
  FAULT: "red",
  UNKNOWN: "amber",
};

const healthDots: Record<HealthStatus, string> = {
  ONLINE: "bg-emerald-400",
  OFFLINE: "bg-slate-500",
  FAULT: "bg-red-400",
  UNKNOWN: "bg-amber-400",
};

export function HealthBadge({ health }: { health: HealthStatus }) {
  return (
    <Badge tone={healthTones[health]}>
      <span
        aria-hidden
        className={`h-1.5 w-1.5 rounded-full ${healthDots[health]}`}
      />
      {health.charAt(0) + health.slice(1).toLowerCase()}
    </Badge>
  );
}

const connectionTones: Record<ConnectionStatus, BadgeTone> = {
  OK: "green",
  AUTH_ERROR: "red",
  RATE_LIMITED: "amber",
  ERROR: "red",
};

export function ConnectionStatusBadge({
  status,
}: {
  status: ConnectionStatus;
}) {
  const label =
    status === "AUTH_ERROR"
      ? "Auth error"
      : status === "RATE_LIMITED"
        ? "Rate limited"
        : status.charAt(0) + status.slice(1).toLowerCase();

  return <Badge tone={connectionTones[status]}>{label}</Badge>;
}

const severityTones: Record<AlarmSeverity, BadgeTone> = {
  CRITICAL: "red",
  WARNING: "amber",
  INFO: "blue",
};

export function SeverityBadge({
  severity,
}: {
  severity: AlarmSeverity;
}) {
  return (
    <Badge tone={severityTones[severity]}>
      {severity.charAt(0) + severity.slice(1).toLowerCase()}
    </Badge>
  );
}
