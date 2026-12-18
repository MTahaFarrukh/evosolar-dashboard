"use client";

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="surface portal-message">
      <h1>Plant data could not be loaded</h1>
      <button onClick={reset}>Try again</button>
    </div>
  );
}
