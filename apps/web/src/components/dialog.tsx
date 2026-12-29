"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

/** A sheet from the bottom on phones, a box in the middle on wide screens. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    // Removing it from the page closes it, so there is nothing to clean up.
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop: the content fills the dialog itself.
        if (event.target === dialog.current) dialog.current.close();
      }}
      className="bg-page text-ink m-0 mt-auto w-full max-w-none rounded-t-2xl backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="text-heading min-w-0 break-words">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className="hover:bg-panel flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
