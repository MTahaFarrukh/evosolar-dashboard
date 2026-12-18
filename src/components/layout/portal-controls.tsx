"use client";

import { Icon } from "@/components/dashboard/icons";

export function ThemeSwitch() {
  function toggle() {
    const root = document.documentElement;
    const dark = getComputedStyle(root).getPropertyValue("--portal-mode").trim() === "dark";
    root.dataset.theme = dark ? "light" : "dark";
    try {
      localStorage.setItem("evosolar-theme", root.dataset.theme);
    } catch {
      // The active page can still switch themes when storage is disabled.
    }
  }

  return (
    <button className="icon-button theme-switch" onClick={toggle}>
      <span><Icon name="moon" size={20} /><span className="sr-only">Switch to dark theme</span></span>
      <span><Icon name="sun" size={20} /><span className="sr-only">Switch to light theme</span></span>
    </button>
  );
}

export function Wordmark() {
  return (
    <>
      <svg aria-hidden="true" viewBox="0 0 40 40" width="38" height="38">
        <circle cx="20" cy="20" r="11" fill="currentColor" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 30} 20 20)`} d="M20 2v3.6" stroke="currentColor" strokeWidth="3.3" strokeLinecap="round" />
        ))}
      </svg>
      EvoSolar
    </>
  );
}
