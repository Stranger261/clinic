"use client";

import { useActionState } from "react";
import SubmitButton from "@/components/submit-button";
import { Notice } from "@/components/ui";
import { type RxState, addPrescription } from "@/lib/actions/consultation";
import { inputClass } from "@/constants";

const input = `${inputClass} block w-full`;

export default function PrescriptionForm({
  visitId,
  today,
  correction = false,
}: {
  visitId: number;
  today: string;
  correction?: boolean;
}) {
  const [state, formAction] = useActionState<RxState, FormData>(
    addPrescription,
    {},
  );
  const v = (name: string, fallback = "") => state.values?.[name] ?? fallback;

  return (
    <form
      action={formAction}
      className="space-y-3 rounded-xl border border-line p-4"
    >
      <input type="hidden" name="visitId" value={visitId} />
      <p className="text-sm font-semibold">
        {correction
          ? "Add a prescription after the visit"
          : "Add a prescription"}
      </p>
      {state.error && (
        <div role="alert">
          <Notice kind={state.allergyWarning ? "info" : "error"}>
            {state.error}
          </Notice>
        </div>
      )}
      {state.saved && (
        <div role="status">
          <Notice kind="success">Prescription added.</Notice>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium sm:col-span-2">
          <span className="mb-1 block">Medicine</span>
          <input
            name="medicine"
            required
            maxLength={100}
            defaultValue={v("medicine")}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium">
          <span className="mb-1 block">Dose (e.g. 500 mg)</span>
          <input
            name="dose"
            required
            maxLength={60}
            defaultValue={v("dose")}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium">
          <span className="mb-1 block">How often (e.g. 3 times a day)</span>
          <input
            name="frequency"
            required
            maxLength={60}
            defaultValue={v("frequency")}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium">
          <span className="mb-1 block">For how many days</span>
          <input
            name="durationDays"
            type="number"
            inputMode="numeric"
            min={1}
            max={365}
            required
            defaultValue={v("durationDays")}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium">
          <span className="mb-1 block">Quantity (e.g. 15 tablets)</span>
          <input
            name="quantity"
            required
            maxLength={40}
            defaultValue={v("quantity")}
            className={input}
          />
        </label>
        <label className="block text-sm font-medium">
          <span className="mb-1 block">Start date</span>
          <input
            name="startDate"
            type="date"
            required
            min={today}
            defaultValue={v("startDate", today)}
            className={input}
          />
        </label>
        {correction && (
          <label className="block text-sm font-medium sm:col-span-2">
            <span className="mb-1 block">
              Reason for adding this after the visit
            </span>
            <input
              name="correctionReason"
              required
              minLength={5}
              maxLength={300}
              defaultValue={v("correctionReason")}
              className={input}
            />
          </label>
        )}
        <label className="block text-sm font-medium sm:col-span-2">
          <span className="mb-1 block">Instructions (optional)</span>
          <textarea
            name="instructions"
            rows={2}
            maxLength={300}
            defaultValue={v("instructions")}
            className={input}
          />
        </label>
      </div>

      {state.allergyWarning && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="allergyConfirmed"
            className="mt-0.5 h-4 w-4 accent-brand-600"
          />
          <span>
            I have checked the allergy and still want to prescribe this.
          </span>
        </label>
      )}

      <SubmitButton size="sm" pendingLabel="Adding...">
        Add prescription
      </SubmitButton>
    </form>
  );
}
