"use client";

import { useEffect } from "react";
import { useSquad } from "./squad-provider";

export function ErrorToast() {
  const { error, clearError } = useSquad();

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(clearError, 6000);
    return () => clearTimeout(t);
  }, [error, clearError]);

  if (!error) return null;
  return (
    <div role="alert" className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
      <button
        onClick={clearError}
        className="max-w-md rounded-xl bg-rose-600 px-4 py-3 text-left text-sm text-white shadow-xl"
      >
        {error}
      </button>
    </div>
  );
}
