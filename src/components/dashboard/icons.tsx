const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  panel: "M5 4h14l3 13H2z M10 4 9 17m5-13 1 13M4 10h16M12 17v4m-4 0h8",
  chart: "M4 20V10m5 10V4m5 16v-7m5 7V7",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M21 14A9.5 9.5 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z",
  bolt: "M13 2 4 14h7l-1 8 10-12h-8z",
  bell: "M18 9a6 6 0 1 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20q2 3 4 0",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2",
  down: "m6 9 6 6 6-6",
  arrow: "M5 19 19 5M6 5h13v13",
  refresh: "M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6M4 14a8 8 0 0 0 14 4l3-3m0 6v-6h-6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
  report: "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h6",
  layers: "M2 8 12 3l10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
