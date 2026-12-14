"use client";

import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/form-state";
import { createClientAction } from "./actions";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-white/10 bg-navy-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-solar-400/50 focus:outline-none focus:ring-1 focus:ring-solar-400/40";

export function ClientForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    createClientAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.success) {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="rounded-2xl border border-white/10 bg-navy-900 p-5"
    >
      <div>
        <h2 className="text-sm font-semibold text-white">Add client</h2>
        <p className="mt-1 text-xs text-slate-500">
          Creates the client account and a login limited to that client&apos;s
          plants.
        </p>
      </div>

      <div className="mt-5 space-y-4">
        <label className="block text-xs font-medium text-slate-400">
          Client name
          <input
            name="name"
            required
            maxLength={100}
            placeholder="e.g. Acme Industries"
            className={inputClass}
          />
        </label>
        <label className="block text-xs font-medium text-slate-400">
          Login email
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            className={inputClass}
          />
        </label>
        <label className="block text-xs font-medium text-slate-400">
          Temporary password
          <input
            name="password"
            type="password"
            required
            minLength={10}
            maxLength={200}
            autoComplete="new-password"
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
        {pending ? "Creating..." : "Create client"}
      </button>
    </form>
  );
}
