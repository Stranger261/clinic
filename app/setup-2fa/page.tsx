import Link from "next/link";
import { redirect } from "next/navigation";
import Logo from "@/components/logo";
import SubmitButton from "@/components/submit-button";
import { Card } from "@/components/ui";
import { signOut } from "@/lib/actions/auth";
import { getProfile, homeFor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import TwoFactor from "@/components/2fa/two-factor";

export const metadata = { title: "Set up two-step verification" };

// Staff land here until two-step verification is set up. Everyone else is sent on their way.
export default async function Setup2faPage() {
  const profile = await getProfile();
  if (!profile) redirect("/login");

  const supabase = await createClient();
  const { data: status } = await supabase.rpc("mfa_status");
  if (status === "verify") redirect("/verify-2fa");
  if (status !== "setup") redirect(homeFor(profile.role)); // set up now, or not required: carry on

  return (
    <main className="grid min-h-screen place-items-center px-4 py-8 sm:px-5 sm:py-10">
      <div className="w-full max-w-md space-y-6">
        <Link href="/" aria-label="Back to the home page">
          <Logo />
        </Link>
        <Card className="space-y-5 p-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Set up two-step verification
            </h1>
            <p className="mt-1 text-muted">
              Your role gives access to patients&apos; health details, so
              two-step verification is required before you continue. It takes
              about a minute. You need an authenticator app on your phone, such
              as Google Authenticator, Microsoft Authenticator or 1Password.
            </p>
          </div>
          <TwoFactor disabled={false} required />
          <form action={signOut}>
            <SubmitButton
              variant="ghost"
              size="sm"
              pendingLabel="Signing out..."
              className="w-full"
            >
              Sign out
            </SubmitButton>
          </form>
        </Card>
      </div>
    </main>
  );
}
