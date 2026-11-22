"use client";

import { useActionState } from "react";
import SubmitButton from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { type NotesState, saveNotes } from "@/lib/actions/consultation";
import { inputClass } from "@/constants";

const input = `${inputClass} block w-full`;

export default function NotesForm({
  visitId,
  initial,
}: {
  visitId: number;
  initial: Record<string, string>;
}) {
  const [state, formAction] = useActionState<NotesState, FormData>(
    saveNotes,
    {},
  );
  const v = (name: string) => state.values?.[name] ?? initial[name] ?? "";

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="visitId" value={visitId} />
      {state.error && (
        <div role="alert">
          <Notice kind="error">{state.error}</Notice>
        </div>
      )}
      {state.saved && (
        <div role="status">
          <Notice kind="success">Notes saved.</Notice>
        </div>
      )}
      <label className="block text-sm font-medium">
        <span className="mb-1 block">Complaint (what the patient reports)</span>
        <textarea
          name="chiefComplaint"
          rows={2}
          maxLength={500}
          defaultValue={v("chiefComplaint")}
          className={input}
        />
      </label>
      <label className="block text-sm font-medium">
        <span className="mb-1 block">Findings (examination)</span>
        <textarea
          name="findings"
          rows={3}
          maxLength={2000}
          defaultValue={v("findings")}
          className={input}
        />
      </label>
      <label className="block text-sm font-medium">
        <span className="mb-1 block">
          Diagnosis (needed to complete the visit)
        </span>
        <textarea
          name="diagnosis"
          rows={2}
          maxLength={500}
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
      <SubmitButton variant="secondary" size="sm" pendingLabel="Saving...">
        Save notes
      </SubmitButton>
    </form>
  );
}
