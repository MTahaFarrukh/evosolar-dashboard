"use client";

import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/form-state";
import { createClientAction } from "./actions";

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
      className="surface management-card portal-form"
    >
      <div>
        <h2>Add client</h2>
        <p>
          Creates the client account and a login limited to that client&apos;s
          plants.
        </p>
      </div>

      <div className="mt-5 space-y-4">
        <label>
          Client name
          <input
            name="name"
            required
            maxLength={100}
            placeholder="e.g. Acme Industries"
          />
        </label>
        <label>
          Login email
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
          />
        </label>
        <label>
          Temporary password (10+ characters)
          <input
            name="password"
            type="password"
            required
            minLength={10}
            maxLength={200}
            autoComplete="new-password"
          />
        </label>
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
        {pending ? "Creating..." : "Create client"}
      </button>
    </form>
  );
}
