import {
  ArrowRight,
  Baby,
  CircleCheck,
  HeartPulse,
  Lock,
  Stethoscope,
  Users,
} from "lucide-react";
import Link from "next/link";
import Faq from "@/components/landing-page/faq";
import Logo from "@/components/logo";
import ThemeToggle from "@/components/theme-toggle";
import { ButtonLink, Card } from "@/components/ui";
import { getProfile } from "@/lib/auth";
import { BRAND, SERVICES } from "@/lib/brand";
import { demoEnabled } from "@/lib/demo";
import { IconTile } from "@/components/ui/icon-tile";
import { FAQ, FEATURES, liftClass, STEPS, TEAM } from "@/constants";
import ProductPreview from "@/components/landing-page/product-preview";
import NavbarLinks from "@/components/landing-page/navbar-link";
import { twMerge } from "tailwind-merge";
import Reveal from "@/components/landing-page/reveal-content";

const DEPARTMENT_ICONS = [Stethoscope, Baby, HeartPulse, Users];

const HOMES: Record<string, string> = {
  admin: "/admin",
  doctor: "/doctor",
  nurse: "/nurse",
  receptionist: "/reception",
  patient: "/dashboard",
};
const dashboardFor = (role: string) => HOMES[role] ?? "/dashboard";

export default async function Home() {
  const profile = await getProfile();
  const demo = demoEnabled();
  const primaryHref = profile ? dashboardFor(profile.role) : "/login";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/80 backdrop-blur-md">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-5">
          <Link href="/" aria-label={`${BRAND.name} home`}>
            <Logo />
          </Link>
          <NavbarLinks />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <ButtonLink href={primaryHref} className="shrink-0">
              {profile ? (
                <>
                  <span className="sm:hidden">Account</span>
                  <span className="hidden sm:inline">Go to your account</span>
                </>
              ) : demo ? (
                "Try the demo"
              ) : (
                "Sign in"
              )}
            </ButtonLink>
          </div>
        </nav>
      </header>

      <main>
        {/* The first screen animates when the page loads. Everything below rises into place as you scroll to it (<Reveal>). */}
        <section className="bg-mesh">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 sm:px-5 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:py-24">
            <div>
              <p className="fade-up inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3.5 py-1.5 text-sm font-medium text-brand-700 backdrop-blur">
                <HeartPulse className="h-4 w-4" /> {BRAND.tagline}
              </p>
              <h1
                className="fade-up mt-5 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl"
                style={{ ["--delay" as string]: "0.08s" }}
              >
                Book your clinic visit{" "}
                <span className="bg-linear-to-r from-brand-600 to-brand-500 bg-clip-text text-transparent">
                  in a few clicks.
                </span>
              </h1>
              <p
                className="fade-up mt-5 max-w-lg text-base text-muted sm:text-lg"
                style={{ ["--delay" as string]: "0.16s" }}
              >
                Find an open time, tell your doctor why you are coming, and
                manage everything online.
              </p>
              <div
                className="fade-up mt-8 flex flex-col gap-3 min-[480px]:flex-row min-[480px]:flex-wrap"
                style={{ ["--delay" as string]: "0.24s" }}
              >
                <ButtonLink href={primaryHref} className="w-full min-[480px]:w-auto">
                  {profile
                    ? "Book an appointment"
                    : demo
                      ? "Try the demo"
                      : "Book an appointment"}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </ButtonLink>
                <ButtonLink href="#how" variant="secondary" className="w-full min-[480px]:w-auto">
                  See how it works
                </ButtonLink>
              </div>
              <ul
                className="fade-up mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted"
                style={{ ["--delay" as string]: "0.32s" }}
              >
                {[
                  "Free cancellation up to 24 hours before",
                  "Times update live",
                  "Your records stay private",
                ].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <CircleCheck
                      aria-hidden
                      className="h-4 w-4 text-brand-600"
                    />{" "}
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <ProductPreview />
          </div>
        </section>

        <section
          id="how"
          className="scroll-mt-20 border-y border-line bg-surface"
        >
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-5 sm:py-16">
            <Reveal>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                How it works
              </h2>
            </Reveal>
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative">
                  <Reveal delay={i * 0.12}>
                    <div className="flex items-center gap-4">
                      <IconTile className="h-12 w-12">
                        <s.Icon className="h-6 w-6" />
                      </IconTile>
                      <span className="text-sm font-semibold text-muted">
                        Step {i + 1}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                    <p className="mt-1.5 text-muted">{s.text}</p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-5 sm:py-16"
          id="features"
        >
          <div className="grid gap-5 md:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={i * 0.12} className="h-full">
                <Card lift className="h-full cursor-default">
                  <IconTile>
                    <f.Icon className="h-5 w-5" />
                  </IconTile>
                  <h3 className="mt-4 font-semibold">{f.title}</h3>
                  <p className="mt-2 text-muted">{f.text}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </section>

        <section
          id="team"
          className="scroll-mt-20 border-y border-line bg-surface"
        >
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-5 sm:py-16">
            <Reveal>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Built for the whole team
              </h2>
              <p className="mt-3 max-w-2xl text-muted">
                The same system serves everyone who touches a visit, each with
                their own screens and only the access their job needs.
              </p>
            </Reveal>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {TEAM.map((t, i) => (
                <Reveal key={t.role} delay={i * 0.08} className="h-full">
                  <div
                    className={twMerge(
                      `rounded-2xl border border-line bg-canvas p-5 ${liftClass}`,
                      "h-full cursor-default",
                    )}
                  >
                    <IconTile>
                      <t.Icon className="h-5 w-5" />
                    </IconTile>
                    <h3 className="mt-4 font-semibold">{t.role}</h3>
                    <p className="mt-1 text-sm text-muted">{t.text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <Reveal delay={0.2}>
              <p className="mt-6 flex items-center gap-2 text-sm text-muted">
                <Lock aria-hidden className="h-4 w-4" /> Staff sign in with
                two-step verification, and every record opened or changed is
                logged.
              </p>
            </Reveal>
          </div>
        </section>

        <section
          id="departments"
          className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-5 sm:py-16"
        >
          <Reveal>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Our departments
            </h2>
          </Reveal>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map((s, i) => {
              const Icon = DEPARTMENT_ICONS[i % DEPARTMENT_ICONS.length];
              return (
                <Reveal key={s.title} delay={i * 0.1} className="h-full">
                  <div
                    className={twMerge(
                      `rounded-2xl border border-transparent bg-brand-50 p-5 ${liftClass}`,
                      "h-full cursor-default",
                    )}
                  >
                    <Icon aria-hidden className="h-6 w-6 text-brand-700" />
                    <h3 className="mt-3 font-semibold text-brand-800">
                      {s.title}
                    </h3>
                    <p className="mt-1 text-sm text-muted">{s.text}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 pb-12 sm:px-5 sm:pb-16">
          <Reveal>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Questions</h2>
          </Reveal>
          <Reveal delay={0.1} className="mt-8">
            <Faq items={FAQ} />
          </Reveal>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-5 sm:pb-20">
          <Reveal>
            <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-hero-from to-hero-to px-5 py-10 text-center sm:px-8 sm:py-14 text-white shadow-soft">
              <div
                aria-hidden
                className="pointer-events-none absolute -left-10 -top-10 h-48 w-48 rounded-full bg-white/10 blur-2xl"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -bottom-12 -right-8 h-56 w-56 rounded-full bg-white/10 blur-2xl"
              />
              <h2 className="relative text-2xl font-semibold tracking-tight sm:text-3xl">
                Ready when you are
              </h2>
              <p className="relative mx-auto mt-3 max-w-md text-white/80">
                Find a time that works for you in under a minute.
              </p>
              <div className="relative mt-7">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-teal-900 transition hover:bg-teal-50"
                >
                  {profile
                    ? "Book an appointment"
                    : demo
                      ? "Try the demo"
                      : "Sign in to book"}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:px-5 text-sm text-muted md:flex-row md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-2 max-w-md">
              This is a demo project with fake data. It is not a real clinic, so
              please do not enter real personal or medical information.
            </p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <ThemeToggle />
            <p>
              {BRAND.email} · {BRAND.phone}
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
