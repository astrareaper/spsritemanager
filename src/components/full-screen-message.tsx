import type { ReactNode } from "react";

export function FullScreenMessage({
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-3xl text-zap">{title}</h1>
      {body && <p className="max-w-md text-slate-300">{body}</p>}
      {children}
    </main>
  );
}
