"use client";

import { useActionState } from "react";
import { addPrivateConnection } from "./actions";

export function PrivateConnectionForm() {
  const [state, action, pending] = useActionState(addPrivateConnection, null);
  return (
    <form action={action} className="surface management-card portal-form">
      <h2>Add a FusionSolar plant</h2>
      <p>Use a Northbound API account authorized for this station.</p>
      <div className="mt-5 space-y-4">
        <label>Connection label<input name="label" minLength={2} maxLength={80} required /></label>
        <label>Exact station code<input name="stationCode" maxLength={200} required /></label>
        <label>Northbound API username<input name="userName" maxLength={200} autoComplete="off" required /></label>
        <label>System code<input name="systemCode" type="password" maxLength={500} autoComplete="new-password" required /></label>
      </div>
      {state?.error && <p role="alert">{state.error}</p>}
      {state?.success && <p role="status">{state.success}</p>}
      <button className="primary" disabled={pending}>{pending ? "Saving…" : "Add plant"}</button>
    </form>
  );
}
