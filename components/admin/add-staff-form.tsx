"use client";

import { useState } from "react";
import SubmitButton from "@/components/submit-button";
import { inputClass } from "@/constants";
import { assignStaff } from "@/lib/actions/admin";

type Props = {
  patients: {
    id: string;
    full_name: string | null;
    email: string | null;
  }[];
  departments: {
    id: number;
    name: string;
  }[];
};

export default function AddStaffForm({ patients, departments }: Props) {
  const [selectedRole, setSelectedRole] = useState("");

  return (
    <form action={assignStaff} className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <label className="block w-full min-w-0 text-sm font-medium sm:min-w-64 sm:max-w-md sm:flex-1">
        <span className="mb-1.5 block">User</span>
        <select name="profileId" required className={`${inputClass} block w-full max-w-full`}>
          <option value="">Choose a user</option>
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name || "No name"} ({p.email ?? "no email"})
            </option>
          ))}
        </select>
      </label>

      <label className="block w-full min-w-0 text-sm font-medium sm:w-auto">
        <span className="mb-1.5 block">Role</span>
        <select
          name="role"
          required
          className={`${inputClass} block w-full max-w-full sm:w-auto`}
          value={selectedRole}
          onChange={(e) => setSelectedRole(e.target.value)}
        >
          <option value="">Choose a role</option>
          <option value="doctor">Doctor</option>
          <option value="nurse">Nurse</option>
          <option value="receptionist">Receptionist</option>
        </select>
      </label>

      {selectedRole === "doctor" && (
        <label className="block w-full min-w-0 text-sm font-medium sm:w-auto">
          <span className="mb-1.5 block">Department</span>
          <select name="departmentId" className={`${inputClass} block w-full max-w-full sm:w-auto`}>
            <option value="">None</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <SubmitButton pendingLabel="Saving...">Add</SubmitButton>
    </form>
  );
}
