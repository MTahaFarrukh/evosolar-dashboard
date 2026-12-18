"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/lib/form-state";
import { createConnectionAction } from "./actions";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-white/10 bg-navy-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-solar-400/50 focus:outline-none focus:ring-1 focus:ring-solar-400/40";

export function ConnectionForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    createConnectionAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [platform, setPlatform] = useState("FUSIONSOLAR");

  useEffect(() => {
    if (state?.success) {
      formRef.current?.reset();
      setPlatform("FUSIONSOLAR");
    }
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="rounded-2xl border border-white/10 bg-navy-900 p-5"
    >
      <div>
        <h2 className="text-sm font-semibold text-white">Add connection</h2>
        <p className="mt-1 text-xs text-slate-500">
          GoodWe uses an unofficial read-only integration; alarms and history are not supported yet. Credentials are encrypted and never shown again.
        </p>
      </div>

      <div className="mt-5 space-y-4">
        <label className="block text-xs font-medium text-slate-400">
          Platform
          <select
            name="platform"
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
            className={inputClass}
          >
            <option value="FUSIONSOLAR">FusionSolar</option>
            <option value="SOLIS" disabled>
              SolisCloud (coming soon)
            </option>
            <option value="GOODWE">GoodWe (unofficial)</option>
          </select>
        </label>

        <label className="block text-xs font-medium text-slate-400">
          Label
          <input
            name="label"
            required
            maxLength={80}
            placeholder="e.g. Evosolar installer account"
            className={inputClass}
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-slate-400">
            Region
            <select name="region" defaultValue="intl" className={inputClass}>
              <option value="intl">International</option>
              <option value="eu">Europe</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-400">
            Username
            <input
              name="userName"
              required
              maxLength={200}
              autoComplete="off"
              className={inputClass}
            />
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-400">
          {platform === "GOODWE" ? "Browser account password" : "System code"}
          <input
            name="systemCode"
            type="password"
            required
            maxLength={500}
            autoComplete="new-password"
            className={inputClass}
          />
        </label>

        <label className="block text-xs font-medium text-slate-400">
          Base URL <span className="text-slate-600">(leave blank for the approved endpoint)</span>
          <input
            name="baseUrl"
            disabled={platform === "GOODWE"}
            type="url"
            maxLength={500}
            placeholder="https://intl.fusionsolar.huawei.com/thirdData"
            className={inputClass}
          />
        </label>
      </div>

      {state?.error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-red-400/20 bg-red-400/5 px-3 py-2 text-xs text-red-300"
        >
          {state.error}
        </p>
      ) : null}
      {state?.success ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-300"
        >
          {state.success}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-solar-400 px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-solar-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-solar-400/60 disabled:cursor-not-allowed disabled:bg-solar-400/50"
      >
        {pending ? "Saving..." : "Save connection"}
      </button>
    </form>
  );
}
