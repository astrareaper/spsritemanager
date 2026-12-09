"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import type { Slot } from "@/lib/types";
import { FullScreenMessage } from "./full-screen-message";
import { SignOutButton } from "./sign-out-button";

export function ClaimScreen({ slots, onClaimed }: { slots: Slot[]; onClaimed: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = slots.filter((s) => !s.claimed_by);

  if (open.length === 0) {
    return (
      <FullScreenMessage
        title="This squad is full"
        body="All four spots have already been claimed. If you think that's a mistake, ask the squad to free a spot."
      >
        <SignOutButton className="border border-white/15" />
      </FullScreenMessage>
    );
  }

  async function claim(name: string) {
    setBusy(name);
    setError(null);
    const { error: err } = await getSupabase().rpc("claim_slot", { p_player_name: name });
    if (err) {
      setError(err.message);
      setBusy(null);
      return;
    }
    await onClaimed();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="text-center">
        <p className="text-sm uppercase tracking-widest text-slate-400">One-time setup</p>
        <h1 className="mt-1 font-display text-4xl text-zap">Who are you?</h1>
        <p className="mt-3 text-slate-300">
          Pick your name from the old spreadsheet. Your sprites come with you, and the app will show your Discord
          name from now on.
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-3">
        {open.map((s) => (
          <li key={s.player_name}>
            <button
              onClick={() => claim(s.player_name)}
              disabled={busy !== null}
              className="w-full rounded-2xl border border-white/10 bg-night-800 px-4 py-6 font-display text-2xl transition hover:-translate-y-0.5 hover:border-zap hover:bg-night-700 disabled:opacity-50"
            >
              {busy === s.player_name ? "Claiming…" : s.player_name}
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          {error}
        </p>
      )}

      <p className="text-center text-xs text-slate-500">
        You can only claim one name, and it can&apos;t be changed later from the app.
      </p>
      <div className="flex justify-center">
        <SignOutButton />
      </div>
    </main>
  );
}
