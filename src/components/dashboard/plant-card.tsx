import Link from "next/link";
import { formatDateTime, formatKwp, formatPlatform } from "@/lib/format";
import { Icon } from "./icons";
import type { DisplayPlant } from "./overview-data";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function Reading({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) return <span aria-label="Unavailable">—</span>;
  const text = value > 0 && value < 0.01 ? "<0.01" : number.format(value);
  return <>{text} <small>{unit}</small></>;
}

export function PlantStatus({ plant }: { plant: DisplayPlant }) {
  const { reportOnly, freshness, health } = plant;
  const stale = freshness.state === "stale";
  const issue = health === "OFFLINE" || health === "FAULT";
  let status = "Awaiting data";
  if (reportOnly) status = "CSV history";
  else if (stale) status = "Stale";
  else if (freshness.state === "fresh") {
    status = { ONLINE: "Online", OFFLINE: "Offline", FAULT: "Fault", UNKNOWN: "Updated" }[health];
  }

  return (
    <span className="status" data-state={reportOnly ? "csv" : issue && !stale ? "issue" : freshness.state}>
      {status}
    </span>
  );
}

export function PlantCard({ plant }: { plant: DisplayPlant }) {
  const { reportOnly, freshness } = plant;
  const stale = freshness.state === "stale";
  return (
    <Link className="surface plant" href={`/dashboard/plants/${plant.id}`}>
      <div className="plant-top">
        <span className="tile-icon"><Icon name={reportOnly ? "report" : "panel"} size={22} /></span>
        <div>
          <h3>{plant.name}</h3>
          <p>{formatPlatform(plant.platform)} · {formatKwp(plant.capacityKwp)}</p>
        </div>
        <Icon name="arrow" />
      </div>
      <div className="plant-readings">
        <div>
          <p>Current output</p>
          <strong><Reading value={plant.current} unit="kW" /></strong>
        </div>
        <div>
          <p>Today’s yield</p>
          <strong><Reading value={plant.today} unit="kWh" /></strong>
        </div>
      </div>
      <div className="plant-bottom">
        <PlantStatus plant={plant} />
        <span>{reportOnly ? "Daily reports only" : stale
          ? formatDateTime(plant.lastReadingAt) + " PKT"
          : plant.lastReadingAt && `Synced ${freshness.ago}`}</span>
      </div>
      <span className="sr-only">View plant details</span>
    </Link>
  );
}
