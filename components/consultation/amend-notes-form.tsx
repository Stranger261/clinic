"use client";

import { useActionState } from "react";
import SubmitButton from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { type AmendState, amendNotes } from "@/lib/actions/record";
import { inputClass } from "@/constants";

const input = `${inputClass} block w-full`;

export default function AmendNotesForm({
  visitId,
  patientId,
  initial,
}: {
  visitId: number;
  patientId: string;
  initial: Record<string, string>;
}) {
  const [state, formAction] = useActionState<AmendState, FormData>(
    amendNotes,
    {},
  );
  const v = (name: string) => state.values?.[name] ?? initial[name] ?? "";

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="visitId" value={visitId} />
      <input type="hidden" name="patientId" value={patientId} />
      {state.error && (
        <div role="alert">
          <Notice kind="error">{state.error}</Notice>
        </div>
      )}
      {state.saved && (
        <div role="status">
          <Notice kind="success">
            Correction saved. The earlier version is kept in the history.
          </Notice>
        </div>
      )}
      <label className="block text-sm font-medium">
        <span className="mb-1 block">Complaint</span>
        <textarea
          name="chiefComplaint"
          rows={2}
          maxLength={500}
          defaultValue={v("chiefComplaint")}
          className={input}
        />
      </label>
      <label className="block text-sm font-medium">
        <span className="mb-1 block">Findings</span>
        <textarea
          name="findings"
          rows={3}
          maxLength={2000}
          defaultValue={v("findings")}
          className={input}
        />
      </label>
      <label className="block text-sm font-medium">
        <span className="mb-1 block">Diagnosis</span>
        <textarea
          name="diagnosis"
          rows={2}
          maxLength={500}
          required
          defaultValue={v("diagnosis")}
          className={input}
        />
      </label>
      <label className="block text-sm font-medium">
        <span className="mb-1 block">Plan</span>
        <textarea
          name="plan"
          rows={3}
          maxLength={2000}
          defaultValue={v("plan")}
          className={input}
        />
      </label>
      <label className="block text-sm font-medium">
        <span className="mb-1 block">Why are you correcting this?</span>
        <input
          name="reason"
          required
          minLength={5}
          maxLength={300}
          defaultValue={v("reason")}
          className={input}
        />
      </label>
      <SubmitButton size="sm" pendingLabel="Saving...">
        Save correction
      </SubmitButton>
    </form>
  );
}
