"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { buttonClass } from "@/constants";
import { formatDay, formatTime } from "@/lib/clinic";

export type AuditEntry = {
  logged_at: string;
  actor_name: string | null;
  actor_role: string | null;
  patient_name: string | null;
  action: string;
  detail: string | null;
};

const ACTIONS: Record<string, string> = {
  viewed_record: "Opened a patient record",
  amended_notes: "Corrected visit notes",
  finished_prescription: "Stopped a prescription",
  added_correction: "Added a prescription after a visit",
  reception_cancelled: "Cancelled an appointment",
  reception_moved: "Moved an appointment",
  reception_no_show: "Marked a no-show",
  doctor_day_cancelled: "Cancelled a doctor's whole day",
  reception_undid_check_in: "Undid a check-in",
};

const actionLabel = (e: AuditEntry) => ACTIONS[e.action] ?? e.action;
const who = (e: AuditEntry) =>
  `${e.actor_name || "Unknown"}${e.actor_role ? ` (${e.actor_role})` : ""}`;
const when = (e: AuditEntry) =>
  `${formatDay(e.logged_at)}, ${formatTime(e.logged_at)}`;

// Desktop (md and up) keeps the table. On phones each entry is a card instead of a
// sideways-scrolling table row; tapping a card opens the full entry in a dialog,
// which is where a long Detail can be read without truncation.
export default function AuditLogList({ entries }: { entries: AuditEntry[] }) {
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selected && !dialog.open) dialog.showModal();
    if (!selected && dialog.open) dialog.close();
  }, [selected]);

  return (
    <>
      {/* Phones: cards */}
      <ul className="space-y-3 md:hidden">
        {entries.map((e, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => setSelected(e)}
              className="w-full rounded-2xl border border-line bg-surface p-4 text-left shadow-sm transition active:bg-brand-50"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="font-semibold">{actionLabel(e)}</span>
                <ChevronRight
                  aria-hidden
                  className="mt-0.5 h-4 w-4 shrink-0 text-muted"
                />
              </span>
              <span className="mt-1 block text-sm text-muted">{when(e)}</span>
              <span className="mt-3 block space-y-1 text-sm">
                <span className="block">
                  <span className="text-muted">Who: </span>
                  {who(e)}
                </span>
                <span className="block">
                  <span className="text-muted">Patient: </span>
                  {e.patient_name || "-"}
                </span>
              </span>
              {e.detail && (
                <span className="mt-2 line-clamp-2 block text-sm text-muted">
                  {e.detail}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {/* md and up: the original table, unchanged */}
      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm md:block">
        <table className="w-full min-w-160 text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Who</th>
              <th className="px-4 py-3 font-medium">What</th>
              <th className="px-4 py-3 font-medium">Patient</th>
              <th className="px-4 py-3 font-medium">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((e, i) => (
              <tr key={i} className="align-top">
                <td className="whitespace-nowrap px-4 py-3">{when(e)}</td>
                <td className="px-4 py-3">
                  {e.actor_name || "Unknown"}
                  {e.actor_role && (
                    <span className="text-muted"> ({e.actor_role})</span>
                  )}
                </td>
                <td className="px-4 py-3">{actionLabel(e)}</td>
                <td className="px-4 py-3">{e.patient_name || "-"}</td>
                <td className="px-4 py-3 text-muted">{e.detail || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Full entry, opened from a card. Native <dialog>: Esc and the backdrop close it. */}
      <dialog
        ref={dialogRef}
        onClose={() => setSelected(null)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setSelected(null);
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-0 text-ink shadow-soft backdrop:bg-ink/40"
      >
        {selected && (
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold">{actionLabel(selected)}</h2>
              <form method="dialog">
                <button
                  type="submit"
                  aria-label="Close"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line transition hover:bg-brand-50"
                >
                  <X aria-hidden className="h-4 w-4" />
                </button>
              </form>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="font-medium text-muted">When</dt>
                <dd className="mt-0.5">{when(selected)}</dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Who</dt>
                <dd className="mt-0.5">{who(selected)}</dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Patient</dt>
                <dd className="mt-0.5">{selected.patient_name || "-"}</dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Detail</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words">
                  {selected.detail || "No detail recorded."}
                </dd>
              </div>
            </dl>
            <form method="dialog" className="mt-5">
              <button
                type="submit"
                className={`${buttonClass("secondary")} w-full`}
              >
                Close
              </button>
            </form>
          </div>
        )}
      </dialog>
    </>
  );
}
