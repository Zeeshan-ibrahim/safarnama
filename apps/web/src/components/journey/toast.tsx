import { type ReactNode, useEffect, useState } from "react";

const SHOWN_MS = 10_000;

export const TOAST_ACTION =
  "flex min-h-11 cursor-pointer items-center px-3 font-bold underline underline-offset-4";

/** Goes away by itself, but not while someone is about to use it. */
export function Toast({
  text,
  children,
}: {
  text: string;
  children: ReactNode; // one button or link
}) {
  const [gone, setGone] = useState(false);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => setGone(true), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [held]);
  if (gone) return null;
  return (
    <div
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="bg-ink text-page pointer-events-auto flex w-full max-w-md items-center gap-4 rounded-lg py-1 pr-1 pl-4 shadow-lg"
    >
      <span className="flex-1 py-2 text-sm">{text}</span>
      {children}
    </div>
  );
}
