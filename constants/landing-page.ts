import {
  CalendarCheck,
  ClipboardList,
  ConciergeBell,
  HeartPulse,
  ShieldCheck,
  Stethoscope,
  UserRound,
  Zap,
} from "lucide-react";

export const STEPS = [
  {
    title: "Choose a day",
    text: "Pick a date and a department to see every open time across our doctors.",
    Icon: CalendarCheck,
  },
  {
    title: "Pick a time",
    text: "Select a slot and tell us why you are visiting, in a few clicks.",
    Icon: Zap,
  },
  {
    title: "Manage it online",
    text: "See your appointments, cancel, or ask to reschedule from your account.",
    Icon: ClipboardList,
  },
];

export const FEATURES = [
  {
    title: "Open times at a glance",
    text: "Only slots that are really free are shown, and they update live, so there is no back and forth.",
    Icon: CalendarCheck,
  },
  {
    title: "Flexible when plans change",
    text: "Cancel up to 24 hours before. Inside that window, request an urgent reschedule for staff to review.",
    Icon: Zap,
  },
  {
    title: "Your doctor is prepared",
    text: "Choose a reason for the visit and add a short note, so your doctor knows what to expect.",
    Icon: Stethoscope,
  },
];

export const FAQ = [
  {
    q: "Can I cancel or change my appointment?",
    a: "You can cancel up to 24 hours before the visit. Closer than that, you can send an emergency reschedule request with a reason, and a doctor or admin will review it.",
  },
  {
    q: "Do I need an account to book?",
    a: "Yes, you sign in so your appointments stay private and easy to manage. In the demo, you can try every role without an account.",
  },
  {
    q: "How do follow-up visits work?",
    a: "Your doctor advises when to come back during your visit. You then book the exact time yourself.",
  },
  {
    q: "Is this a real clinic?",
    a: "No. This is a demo project with fake data. Please do not enter real personal or medical information.",
  },
];

export const navItemClass =
  "rounded-full px-3 py-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]";

export const TEAM = [
  {
    role: "Patients",
    text: "Book, reschedule, and see their visits and prescriptions.",
    Icon: UserRound,
  },
  {
    role: "Reception",
    text: "Check people in, move or cancel appointments.",
    Icon: ConciergeBell,
  },
  {
    role: "Nurses",
    text: "Record vitals before the doctor sees the patient.",
    Icon: HeartPulse,
  },
  {
    role: "Doctors",
    text: "Run the day, write notes, and prescribe.",
    Icon: Stethoscope,
  },
  {
    role: "Admins",
    text: "Manage staff and review the audit log.",
    Icon: ShieldCheck,
  },
];

// A picture of the booking screen, built from the same colours as the real one. It is decoration, so screen readers skip it.
export const MINI_DAYS = [
  "p",
  "p",
  "s",
  "p",
  "f",
  "x",
  "x",
  "p",
  "p",
  "p",
  "s",
  "s",
  "f",
  "x",
  "p",
  "s",
  "p",
  "p",
  "f",
  "x",
  "x",
  "p",
  "p",
  "s",
  "p",
  "p",
  "x",
  "x",
] as const;
export const MINI_TONE = {
  p: "bg-green-50 text-green-900",
  s: "bg-amber-50 text-amber-900",
  f: "bg-red-50 text-red-900",
  x: "bg-slate-100 text-slate-500",
} as const;
