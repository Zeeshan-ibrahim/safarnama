"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/** A button that opens a small list below the header. */
export function HeaderMenu({
  label,
  button,
  className = "",
  buttonClass,
  children,
}: {
  label: string;
  button: ReactNode;
  className?: string;
  buttonClass: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={box} className={className}>
      <button
        ref={toggle}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`cursor-pointer ${buttonClass}`}
      >
        {button}
      </button>
      {open && (
        <div
          // Any choice in the list closes it, also a link to the page you are on.
          onClick={(event) => {
            if ((event.target as Element).closest("a")) setOpen(false);
          }}
          className="border-line bg-page absolute top-full right-0 z-50 w-full border-b p-2 shadow-lg md:mt-1 md:w-56 md:rounded-lg md:border"
        >
          {children}
        </div>
      )}
    </div>
  );
}
