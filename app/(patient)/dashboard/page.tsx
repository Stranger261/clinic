import Link from "next/link";
import { Card, EmptyState, StatusBadge } from "@/components/ui";
import { getProfile } from "@/lib/auth";
import { formatTime, nowIso, reasonLabel } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import {
  Appointment,
  buttonClass,
  liftClass,
  patientNumber,
  ProfileRow,
  quickActions,
} from "@/constants";
import {
  ArrowRight,
  CalendarCheck,
  CalendarPlus,
  CircleAlert,
  Hash,
  LucideIcon,
  Mail,
  Phone,
  Pill,
  Stethoscope,
} from "lucide-react";
import DateTile from "@/components/calendar/date-tile";
import { IconTile } from "@/components/ui/icon-tile";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const me = await getProfile();
  const supabase = await createClient();

  const [
    { data: apptData },
    { data: profData },
    { data: complete },
    { data: emailRow },
    { data: rxData },
  ] = await Promise.all([
    supabase.rpc("my_appointments"),
    supabase.rpc("get_my_patient_profile"),
    supabase.rpc("patient_profile_complete"),
    supabase
      .from("profiles")
      .select("email")
      .eq("id", me?.id ?? "")
      .single(),
    supabase.rpc("my_prescriptions"),
  ]);

  const appointments = (apptData ?? []) as Appointment[];
  const profile = ((profData ?? []) as ProfileRow[])[0];
  const email = (emailRow as { email: string | null } | null)?.email;

  const now = Date.parse(nowIso());
  const upcoming = appointments
    .filter(
      (a) =>
        a.status === "confirmed" && !a.outcome && Date.parse(a.slot_end) >= now,
    )
    .sort((a, b) => Date.parse(a.slot_start) - Date.parse(b.slot_start));
  const next = upcoming[0];
  const pastVisits = appointments.filter(
    (a) => a.outcome === "completed",
  ).length;
  const activePrescriptions = ((rxData ?? []) as { status: string }[]).filter(
    (r) => r.status === "active",
  ).length;
  const firstName =
    (profile?.full_name ?? me?.full_name ?? "").trim().split(" ")[0] || "there";

  const chips = [
    profile?.patient_no != null
      ? { Icon: Hash, text: `Patient no. ${patientNumber(profile.patient_no)}` }
      : null,
    profile?.phone ? { Icon: Phone, text: profile.phone } : null,
    email ? { Icon: Mail, text: email } : null,
  ].filter((c): c is { Icon: LucideIcon; text: string } => c !== null);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-hero-from to-hero-to p-5 text-white shadow-soft sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl"
        />
        <div className="relative grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 text-white/80">
              Manage your health and upcoming appointments.
            </p>
            {chips.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-2 text-sm">
                {chips.map(({ Icon, text }) => (
                  <li
                    key={text}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5"
                  >
                    <Icon aria-hidden className="h-3.5 w-3.5" /> {text}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
            {next ? (
              <div className="flex items-center gap-4">
                <DateTile iso={next.slot_start} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                    Next appointment
                  </p>
                  <p className="mt-0.5 text-lg font-semibold">
                    {formatTime(next.slot_start)}
                  </p>
                  <p className="truncate text-sm text-white/85">
                    {next.doctor_name || "Doctor"}, {next.department_name}
                  </p>
                  <p className="truncate text-sm text-white/70">
                    Reason: {reasonLabel(next.visit_reason)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                    Next appointment
                  </p>
                  <p className="mt-0.5 font-semibold">Nothing booked yet</p>
                </div>
                <Link
                  href="/book"
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-teal-900 transition hover:bg-teal-50"
                >
                  Book now <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {complete !== true && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900"
        >
          <span className="flex items-center gap-2.5">
            <CircleAlert aria-hidden className="h-4 w-4 shrink-0" />
            Your profile is not complete yet. We need your details before you
            can book.
          </span>
          <Link href="/profile" className={buttonClass("secondary", "sm")}>
            Complete profile
          </Link>
        </div>
      )}

      <section className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
        <Link href="/appointments" className="block">
          <Card lift className="h-full">
            <IconTile>
              <CalendarCheck className="h-5 w-5" />
            </IconTile>
            <p className="mt-4 text-sm text-muted">Upcoming appointments</p>
            <p className="mt-1 text-3xl font-semibold">{upcoming.length}</p>
            <p className="mt-1 text-sm text-muted">
              {next ? "Your next one is shown above" : "Nothing booked yet"}
            </p>
          </Card>
        </Link>
        <Link href="/history" className="block">
          <Card lift className="h-full">
            <IconTile tone="sky">
              <Stethoscope className="h-5 w-5" />
            </IconTile>
            <p className="mt-4 text-sm text-muted">Past visits</p>
            <p className="mt-1 text-3xl font-semibold">{pastVisits}</p>
            <p className="mt-1 text-sm text-muted">Completed with a doctor</p>
          </Card>
        </Link>
        <Link href="/prescriptions" className="block">
          <Card lift className="h-full">
            <IconTile tone="amber">
              <Pill className="h-5 w-5" />
            </IconTile>
            <p className="mt-4 text-sm text-muted">Active prescriptions</p>
            <p className="mt-1 text-3xl font-semibold">{activePrescriptions}</p>
            <p className="mt-1 text-sm text-muted">
              {activePrescriptions > 0
                ? "Follow your doctor's instructions"
                : "Nothing prescribed right now"}
            </p>
          </Card>
        </Link>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Upcoming appointments</h2>
              <p className="text-sm text-muted">Your scheduled visits</p>
            </div>
            <Link
              href="/appointments"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
            >
              View all <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </div>

          {upcoming.length === 0 ? (
            <EmptyState icon={<CalendarPlus className="h-6 w-6" />}>
              No appointments found.{" "}
              <Link
                href="/book"
                className="font-semibold text-brand-700 underline"
              >
                Book one now
              </Link>
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {upcoming.slice(0, 3).map((a) => (
                <li
                  key={a.appointment_id}
                  className={`flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-soft sm:gap-4 sm:p-4 ${liftClass}`}
                >
                  <DateTile iso={a.slot_start} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {formatTime(a.slot_start)} to {formatTime(a.slot_end)}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {a.doctor_name || "Doctor"}, {a.department_name}
                    </p>
                    <p className="truncate text-sm text-muted">
                      Reason: {reasonLabel(a.visit_reason)}
                    </p>
                  </div>
                  <StatusBadge status={a.visit_stage ?? a.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0">
          <div className="mb-4">
            <h2 className="text-lg font-semibold">Quick actions</h2>
            <p className="text-sm text-muted">Common tasks</p>
          </div>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
            {quickActions.map(({ href, title, text, Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className={`group flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-soft sm:gap-4 sm:p-4 ${liftClass}`}
                >
                  <IconTile>
                    <Icon className="h-5 w-5" />
                  </IconTile>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-sm text-muted [overflow-wrap:anywhere]">{text}</span>
                  </span>
                  <ArrowRight
                    aria-hidden
                    className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand-700"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
