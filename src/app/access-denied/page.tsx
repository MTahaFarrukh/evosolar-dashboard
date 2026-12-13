import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { SignOutButton } from "@/components/auth/sign-out-button";

export const metadata = {
  title: "Account not linked",
};

export default function AccessDeniedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-navy-900 p-8 text-center">
        <div className="flex justify-center">
          <Logo className="h-12 w-12" />
        </div>
        <h1 className="mt-6 text-xl font-semibold text-white">
          Account not linked
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          This account is not linked to a client yet. Ask your EvoSolar
          administrator to finish setting it up.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <SignOutButton />
          <Link
            href="/login"
            className="text-xs font-medium text-solar-400 hover:text-solar-300"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
