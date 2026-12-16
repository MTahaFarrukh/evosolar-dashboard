"use client";

import { useActionState } from "react";
import {
  assignPlantToClientAction,
  unassignPlantAction,
} from "@/app/admin/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";

const selectClass =
  "rounded-lg border border-white/10 bg-navy-950/60 text-xs text-white focus:border-solar-400/50 focus:outline-none focus:ring-1 focus:ring-solar-400/40";

function FormMessage({ state }: { state: FormState }) {
  if (!state?.error) return null;
  return (
    <p role="alert" className="text-[11px] text-red-300">
      {state.error}
    </p>
  );
}

/** Plants page: one plant, pick which client it belongs to. */
export function AssignClientToPlantForm({
  plantId,
  clients,
}: {
  plantId: string;
  clients: Array<{ id: string; name: string }>;
}) {
  const [state, formAction] = useActionState(assignPlantToClientAction, null);

  return (
    <form action={formAction} className="space-y-1.5">
      <div className="flex items-center gap-2">
        <input type="hidden" name="plantId" value={plantId} />
        <select
          name="clientId"
          required
          defaultValue=""
          className={`${selectClass} max-w-40 px-2.5 py-1.5`}
        >
          <option value="" disabled>
            Select client
          </option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
        <SubmitButton variant="secondary" pendingLabel="Assigning...">
          Assign
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** Clients page: one client, pick one of the unassigned plants. */
export function AssignPlantToClientForm({
  clientId,
  plants,
}: {
  clientId: string;
  plants: Array<{ id: string; name: string; externalCode: string }>;
}) {
  const [state, formAction] = useActionState(assignPlantToClientAction, null);

  return (
    <form
      action={formAction}
      className="mt-4 space-y-1.5 border-t border-white/5 pt-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input type="hidden" name="clientId" value={clientId} />
        <select
          name="plantId"
          required
          defaultValue=""
          className={`${selectClass} min-w-0 flex-1 px-3 py-2`}
        >
          <option value="" disabled>
            Choose an unassigned plant...
          </option>
          {plants.map((plant) => (
            <option key={plant.id} value={plant.id}>
              {plant.name} ({plant.externalCode})
            </option>
          ))}
        </select>
        <SubmitButton variant="secondary" pendingLabel="Assigning...">
          Assign plant
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function UnassignPlantForm({ plantId }: { plantId: string }) {
  const [state, formAction] = useActionState(unassignPlantAction, null);

  return (
    <form action={formAction} className="space-y-1.5">
      <input type="hidden" name="plantId" value={plantId} />
      <SubmitButton variant="secondary" pendingLabel="Removing...">
        Unassign
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
