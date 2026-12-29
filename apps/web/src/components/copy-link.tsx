"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

export function CopyLink({ link, label }: { link: string; label: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"ready" | "copied" | "by-hand">("ready");

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      // Some browsers refuse. The link is then selected, ready to copy by hand.
      field.current?.select();
      setState("by-hand");
    }
  }

  return (
    <>
      <input
        ref={field}
        readOnly
        aria-label={label}
        value={link}
        onFocus={(event) => event.target.select()}
        className="field bg-panel mt-4 truncate"
      />
      <button
        type="button"
        onClick={copy}
        className="btn btn-main mt-3 min-h-12 w-full"
      >
        {state === "copied" ? (
          <Check aria-hidden="true" className="size-5" />
        ) : (
          <Copy aria-hidden="true" className="size-5" />
        )}
        {state === "copied" ? "Link copied" : "Copy link"}
      </button>
      <p role="status" className="text-muted text-sm">
        {state === "copied" && <span className="sr-only">Link copied</span>}
        {state === "by-hand" && (
          <span className="mt-2 block">
            Your browser didn&apos;t let us copy. The link is selected, so you
            can copy it yourself.
          </span>
        )}
      </p>
    </>
  );
}
