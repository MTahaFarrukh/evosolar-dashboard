"use client";

import { useActionState } from "react";
import {
  assignPlantToClientAction,
  unassignPlantAction,
} from "@/app/admin/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";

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
    <form action={formAction} className="assignment">
      <div className="flex items-center gap-2">
        <input type="hidden" name="plantId" value={plantId} />
        <select
          name="clientId"
          required
          defaultValue=""
          aria-label="Select client"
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
      className="assignment client-assignment"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input type="hidden" name="clientId" value={clientId} />
        <select
          name="plantId"
          required
          defaultValue=""
          aria-label="Select an unassigned plant"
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
    <form action={formAction} className="assignment">
      <input type="hidden" name="plantId" value={plantId} />
      <SubmitButton variant="secondary" pendingLabel="Removing...">
        Unassign
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
