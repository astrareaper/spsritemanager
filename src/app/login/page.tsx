import type { Metadata } from "next";
import { LoginButton } from "./login-button";

export const metadata: Metadata = { title: "Log in · Sprite Squad" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? error : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 text-center">
      <div>
        <h1 className="font-display text-5xl text-zap drop-shadow-[0_4px_0_rgba(0,0,0,0.5)] sm:text-6xl">
          Sprite Squad
        </h1>
        <p className="mt-3 text-slate-300">Our sprite collection, who has what, and what to pass around.</p>
      </div>

      <LoginButton />

      {message && (
        <p role="alert" className="max-w-sm rounded-lg bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {message.toLowerCase().includes("full") ? "This squad is full. All four spots are taken." : message}
        </p>
      )}
    </main>
  );
}
