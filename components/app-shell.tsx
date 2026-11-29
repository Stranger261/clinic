import { LogOut } from "lucide-react";
import Link from "next/link";
import DemoBar from "@/components/demo-bar";
import Logo from "@/components/logo";
import NavLinks, { type NavLink } from "@/components/nav-links";
import SubmitButton from "@/components/submit-button";
import ThemeToggle from "@/components/theme-toggle";
import { signOut } from "@/lib/actions/auth";

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

export default function AppShell({
  title,
  name,
  links = [],
  children,
}: {
  title: string;
  name: string;
  links?: NavLink[];
  children: React.ReactNode;
}) {
  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-lg bg-surface px-4 py-2 font-semibold focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50"
      >
        Skip to main content
      </a>
      <DemoBar />
      <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 pt-3 sm:px-5">
          <Link href="/" aria-label="Home">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="hidden items-center gap-2.5 sm:flex">
              <span
                aria-hidden
                className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800"
              >
                {initials(name) || "?"}
              </span>
              <span className="text-sm leading-tight">
                <span className="block font-medium">{name || "Signed in"}</span>
                <span className="block text-xs text-muted">{title}</span>
              </span>
            </span>
            <form action={signOut}>
              <SubmitButton
                variant="secondary"
                size="sm"
                pendingLabel="Signing out..."
              >
                <LogOut aria-hidden className="h-4 w-4 mr-1" />
                <span className="hidden sm:inline">Sign out</span>
                <span className="sr-only sm:hidden">Sign out</span>
              </SubmitButton>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4 sm:px-5">
          <NavLinks links={links} />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 py-6 sm:px-5 sm:py-8">
        {children}
      </main>
    </>
  );
}
