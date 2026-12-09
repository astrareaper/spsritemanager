"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

export function LoginButton() {
  const [loading, setLoading] = useState(false);

  async function login() {
    setLoading(true);
    await getSupabase().auth.signInWithOAuth({
      provider: "discord",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <button
      onClick={login}
      disabled={loading}
      className="flex items-center gap-3 rounded-2xl bg-[#5865F2] px-6 py-3.5 text-lg font-semibold text-white shadow-lg shadow-[#5865F2]/30 transition hover:bg-[#4752c4] disabled:opacity-60"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 fill-current">
        <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.3 18.3 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18a19.9 19.9 0 0 0 6 3l1.3-2a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.8 19.8 0 0 0 6-3c.5-5.1-.8-9.6-3.6-13.6ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" />
      </svg>
      {loading ? "Opening Discord…" : "Log in with Discord"}
    </button>
  );
}
