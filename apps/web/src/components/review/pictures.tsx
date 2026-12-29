"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Dialog } from "@/components/dialog";
import { Message } from "@/components/notice";
import { Photo } from "@/components/place-picture";
import { formatDate } from "@/lib/format";
import { MAX_PICTURES, type TeamPicture } from "@/lib/pictures";
import { shrink } from "@/lib/shrink";

type Result = Promise<string | null>;
const FAILED = "The server didn't respond. Please try again.";

export function Pictures({
  place,
  pictures,
  add,
  makeMain,
  remove,
}: {
  place: string;
  pictures: TeamPicture[];
  add: (form: FormData) => Result;
  makeMain: (id: string) => Result;
  remove: (id: string) => Result;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [removing, setRemoving] = useState<TeamPicture | null>(null);
  const [pending, start] = useTransition();

  function run(change: () => Result, done: string, after?: () => void) {
    setError(null);
    setMessage("");
    start(async () => {
      const problem = await change().catch(() => FAILED);
      setError(problem);
      if (problem === null) {
        setMessage(done);
        after?.();
      }
    });
  }

  async function upload(file: File | undefined, alt: string): Result {
    if (!file) return "Choose a picture.";
    const body = new FormData();
    try {
      body.set("file", await shrink(file), "picture.jpg");
    } catch {
      return "This browser can't read that file. Save the picture as a JPEG and try again.";
    }
    body.set("alt", alt);
    return add(body);
  }

  return (
    <section
      aria-labelledby="pictures"
      className="border-line my-6 rounded-2xl border p-5"
    >
      <h2 id="pictures" className="text-subheading">
        Pictures ({pictures.length} of {MAX_PICTURES})
      </h2>
      <p className="text-muted mt-1">
        Travellers see these straight away. The first is the main one.
      </p>
      {pictures.length > 0 && (
        <ul className="mt-4 grid gap-5 sm:grid-cols-2">
          {pictures.map((picture, i) => (
            <li key={picture.id}>
              <Photo
                picture={picture}
                sizes="(min-width: 40rem) 18rem, 85vw"
                className="aspect-[8/5] w-full rounded-lg"
              />
              <p className="mt-2 text-sm break-words">{picture.alt}</p>
              <p className="text-muted text-sm">
                {picture.uploader}, {formatDate(picture.created_at)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {i === 0 ? (
                  <span className="text-pine mr-2 text-sm font-semibold">
                    Main picture
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={`Make main: ${picture.alt}`}
                    onClick={() =>
                      run(() => makeMain(picture.id), "Main picture changed.")
                    }
                    className="btn btn-second px-3 text-sm"
                  >
                    Make main
                  </button>
                )}
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`Remove: ${picture.alt}`}
                  onClick={() => setRemoving(picture)}
                  className="btn btn-second px-3 text-sm"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {pictures.length < MAX_PICTURES && (
        <form
          ref={form}
          // Not `action`: React would clear the choice when it fails.
          onSubmit={(event) => {
            event.preventDefault();
            const { file, alt } = event.currentTarget
              .elements as unknown as Record<"file" | "alt", HTMLInputElement>;
            run(
              () => upload(file.files?.[0], alt.value),
              "Picture added.",
              () => form.current?.reset(),
            );
          }}
          className="mt-5 space-y-4"
        >
          <label className="label">
            Add a picture
            <input
              type="file"
              name="file"
              accept="image/*"
              required
              className="field file:bg-panel mt-1.5 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:px-3 file:py-1 file:font-semibold"
            />
          </label>
          <label className="label">
            What does it show?
            <input
              name="alt"
              required
              maxLength={200}
              placeholder={`For example: ${place} in summer`}
              className="field mt-1.5"
            />
            <span className="text-muted mt-1 block font-normal">
              Read aloud to people who can&apos;t see the picture.
            </span>
          </label>
          <button
            type="submit"
            disabled={pending}
            className="btn btn-main min-h-12"
          >
            <ImagePlus aria-hidden="true" className="size-5" />
            {pending ? "Please wait…" : "Add picture"}
          </button>
        </form>
      )}
      {error && !removing && (
        <div role="alert" className="mt-4">
          <Message tone="alert">{error}</Message>
        </div>
      )}
      <p role="status" className="mt-3 font-medium empty:hidden">
        {message}
      </p>
      {removing && (
        <Dialog
          title="Remove this picture?"
          onClose={() => {
            setRemoving(null);
            setError(null);
          }}
        >
          <p className="mt-3 break-words">
            &quot;{removing.alt}&quot; is deleted for good. You can&apos;t bring
            it back.
          </p>
          {error && (
            <div role="alert" className="mt-4">
              <Message tone="alert">{error}</Message>
            </div>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(
                () => remove(removing.id),
                "Picture removed.",
                () => setRemoving(null),
              )
            }
            className="btn bg-alert text-page mt-5 min-h-12 w-full"
          >
            {pending ? "Please wait…" : "Remove picture"}
          </button>
          <button
            type="button"
            onClick={() => setRemoving(null)}
            className="btn btn-second mt-3 min-h-12 w-full"
          >
            Cancel
          </button>
        </Dialog>
      )}
    </section>
  );
}
