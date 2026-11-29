import {
  CalendarDays,
  CalendarPlus,
  FileText,
  LucideIcon,
  Settings,
  UserRound,
} from "lucide-react";

export type Appointment = {
  appointment_id: number;
  status: "confirmed" | "cancelled";
  slot_start: string;
  slot_end: string;
  doctor_name: string;
  department_name: string;
  visit_reason: string | null;
  outcome: "completed" | "no_show" | null;
  visit_stage: "checked_in" | "ready" | "in_consultation" | "completed" | null;
};

export type ProfileRow = {
  full_name: string | null;
  phone: string | null;
  patient_no: number | null;
};

export const patientNumber = (n: number) => `P-${String(n).padStart(6, "0")}`;

export const quickActions: {
  href: string;
  title: string;
  text: string;
  Icon: LucideIcon;
}[] = [
  {
    href: "/book",
    title: "Book an appointment",
    text: "Choose a doctor, a day and a time.",
    Icon: CalendarPlus,
  },
  {
    href: "/appointments",
    title: "My appointments",
    text: "View, cancel or ask to reschedule.",
    Icon: CalendarDays,
  },
  {
    href: "/history",
    title: "Medical history",
    text: "Your past visits and what the doctor found.",
    Icon: FileText,
  },
  {
    href: "/profile",
    title: "My details",
    text: "Keep your contact details up to date.",
    Icon: UserRound,
  },
  {
    href: "/settings",
    title: "Settings",
    text: "Two-step verification and signing out.",
    Icon: Settings,
  },
];
