"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSquad } from "./squad-provider";
import { Avatar } from "./avatar";
import { SignOutButton } from "./sign-out-button";
import { ProgressBar } from "./progress-bar";
import { SeasonSwitcher } from "./season-switcher";
import { useSeason } from "./season-context";

const TABS = [
  { href: "/", label: "Collection", short: "Sprites" },
  { href: "/library", label: "Library", short: "Library" },
  { href: "/trades", label: "Trades", short: "Trades" },
  { href: "/squad", label: "Squad", short: "Squad" },
  { href: "/achievements", label: "Achievements", short: "Medals" },
] as const;

export function AppHeader() {
  const pathname = usePathname();
  const { me, spritesByUser } = useSquad();
  const { visibleSprites, selectedSeason } = useSeason();
  const owned = spritesByUser.get(me.id);
  const mine = visibleSprites.filter((s) => owned?.has(s.id)).length;

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-night-950/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <Link href="/" className="font-display text-2xl text-zap">
          Sprite Squad
        </Link>

        <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto">
          {TABS.map((t) => {
            const active = t.href === "/" ? pathname === "/" : pathname.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`flex-1 rounded-lg px-2 py-1.5 text-center text-sm font-semibold transition sm:flex-none sm:px-3 ${
                  active ? "bg-zap text-night-950" : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="sm:hidden">{t.short}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <div className="hidden w-36 sm:block">
            <div className="mb-1 flex justify-between text-xs text-slate-400">
              <span className="truncate">You · {selectedSeason?.short ?? "All"}</span>
              <span className="tabular-nums">
                {mine}/{visibleSprites.length}
              </span>
            </div>
            <ProgressBar value={mine} max={visibleSprites.length} color={me.color} />
          </div>
          <Avatar name={me.display_name} url={me.avatar_url} color={me.color} size={34} />
          <SignOutButton />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-6">
        <SeasonSwitcher />
      </div>
    </header>
  );
}
