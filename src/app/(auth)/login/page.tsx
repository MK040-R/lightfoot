import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/auth/context";
import { homeFor } from "@/lib/auth/resolve";
import { LoginForms } from "./login-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const ctx = await getContext();
  if (ctx) redirect(homeFor(ctx.actor));
  const { as } = await searchParams;
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-4">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-xs">
        <div className="mb-6">
          <div className="text-xl font-bold tracking-tight text-brand">Lightfoot</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Sign in</h1>
        </div>
        <LoginForms initial={as === "staff" ? "staff" : "member"} />
      </div>
    </div>
  );
}
