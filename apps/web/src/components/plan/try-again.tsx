"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function TryAgain() {
  const router = useRouter();
  const [busy, startRetry] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => startRetry(() => router.refresh())}
      className="btn btn-main mt-6 min-h-12 w-full sm:w-auto"
    >
      {busy ? "Trying again…" : "Try again"}
    </button>
  );
}
