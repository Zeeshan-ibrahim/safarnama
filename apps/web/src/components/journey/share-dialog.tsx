import { Check, Copy, MessageCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function ShareDialog({
  title,
  href,
  onClose,
}: {
  title: string;
  href: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"ready" | "copied" | "by-hand">("ready");
  const link = new URL(href, window.location.href).toString();

  useEffect(() => {
    // Removing it from the page closes it, so there is nothing to clean up.
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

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
    <dialog
      ref={dialog}
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop: the content fills the dialog itself.
        if (event.target === dialog.current) dialog.current.close();
      }}
      className="bg-page text-ink m-0 mt-auto w-full max-w-none rounded-t-2xl backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="share-title" className="text-heading">
            Share this journey
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className="hover:bg-panel flex size-11 cursor-pointer items-center justify-center rounded-lg"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <p className="mt-3">
          Anyone with this link can see this journey. You don&apos;t need an
          account.
        </p>
        <input
          ref={field}
          readOnly
          aria-label="Link to this journey"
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
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${link}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-second mt-3 min-h-12 w-full"
        >
          <MessageCircle aria-hidden="true" className="size-5" />
          Send on WhatsApp
        </a>
      </div>
    </dialog>
  );
}
