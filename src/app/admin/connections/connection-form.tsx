"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/lib/form-state";
import { createConnectionAction } from "./actions";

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
      className="surface management-card portal-form"
    >
      <div>
        <h2>Add connection</h2>
        <p>
          {platform === "GOODWE"
            ? "GoodWe uses an unofficial read-only connection for live readings. Alarms and backfill are unavailable."
            : "Use the installer’s Northbound API account. Credentials are encrypted when saved."}
        </p>
      </div>

      <div className="mt-5 space-y-4">
        <label>
          Platform
          <select
            name="platform"
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
          >
            <option value="FUSIONSOLAR">FusionSolar</option>
            <option value="SOLIS" disabled>
              SolisCloud (coming soon)
            </option>
            <option value="GOODWE">GoodWe (unofficial)</option>
          </select>
        </label>

        <label>
          Label
          <input
            name="label"
            required
            maxLength={80}
            placeholder="e.g. Evosolar installer account"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Region
            <select name="region" defaultValue="intl">
              <option value="intl">International</option>
              <option value="eu">Europe</option>
            </select>
          </label>
          <label>
            Username
            <input
              name="userName"
              required
              maxLength={200}
              autoComplete="off"
            />
          </label>
        </div>

        <label>
          {platform === "GOODWE" ? "Browser account password" : "System code"}
          <input
            name="systemCode"
            type="password"
            required
            maxLength={500}
            autoComplete="new-password"
          />
        </label>

        {platform === "FUSIONSOLAR" && <label>
          Base URL (optional)
          <input
            name="baseUrl"
            type="url"
            maxLength={500}
            placeholder="Use default endpoint"
          />
        </label>}
      </div>

      {state?.error ? (
        <p
          role="alert"
        >
          {state.error}
        </p>
      ) : null}
      {state?.success ? (
        <p
          role="status"
        >
          {state.success}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="primary"
      >
        {pending ? "Saving..." : "Save connection"}
      </button>
    </form>
  );
}
