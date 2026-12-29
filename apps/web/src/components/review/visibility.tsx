"use client";

import { useActionState } from "react";
import { Message } from "@/components/notice";

/** Takes a place out of the app, or brings it back. Nothing is deleted. */
export function Visibility({
  hidden,
  save,
}: {
  hidden: boolean;
  save: (previous: string | null, form: FormData) => Promise<string | null>;
}) {
  const [error, action, pending] = useActionState(save, null);
  return (
    <section
      aria-labelledby="visibility"
      className="border-line mt-6 rounded-2xl border p-5"
    >
      <h2 id="visibility" className="text-subheading">
        {hidden ? "This place is hidden" : "Hide this place"}
      </h2>
      <p className="text-muted mt-1">
        {hidden
          ? "Travellers can't see it or plan a journey to it."
          : "For a place that is wrong or closed for good. Travellers no longer see it. You can bring it back."}
      </p>
      <form action={action} className="mt-4">
        {!hidden && (
          <label className="label">
            Why? (for the team)
            <input
              name="note"
              required
              maxLength={1000}
              className="field mt-1.5"
            />
          </label>
        )}
        {error && (
          <div role="alert" className="mt-4">
            <Message tone="alert">Not saved. {error}</Message>
          </div>
        )}
        <button
          type="submit"
          disabled={pending}
          className={`btn mt-4 ${hidden ? "btn-main" : "btn-second text-alert"}`}
        >
          {pending ? "Saving…" : hidden ? "Show it again" : "Hide this place"}
        </button>
      </form>
    </section>
  );
}
