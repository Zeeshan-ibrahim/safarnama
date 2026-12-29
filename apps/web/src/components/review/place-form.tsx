"use client";

import { useActionState, useState } from "react";
import type { SaveState } from "@/app/review/actions";
import { Message } from "@/components/notice";
import { NEW_REGION, type Options, type PlaceProfile } from "@/lib/changes";
import type { FormValues } from "@/lib/review";
import { Evidence, FIELD, Group, LABEL } from "./form-parts";
import { PointFields } from "./point-fields";

interface Shared {
  kind: PlaceProfile["kind"];
  options: Options;
  /** An existing place has its map point in the form for checking it. */
  isNew: boolean;
}

function Fields({
  kind,
  options,
  isNew,
  initial,
}: Shared & { initial: FormValues }) {
  const [region, setRegion] = useState(initial.region ?? "");
  const [basis, setBasis] = useState(initial.basis ?? "");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={LABEL}>
          Name in English
          <input
            name="name"
            required
            maxLength={200}
            defaultValue={initial.name}
            className={FIELD}
          />
        </label>
        <label className={LABEL}>
          Type
          <input
            name="category"
            required
            maxLength={100}
            list="types"
            defaultValue={initial.category}
            aria-describedby="type-hint"
            className={FIELD}
          />
          <datalist id="types">
            {options.categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          <span id="type-hint" className="text-muted mt-1 block font-normal">
            For a pass, write &quot;mountain pass&quot;. Travellers are then
            warned about it.
          </span>
        </label>
        <label className={`${LABEL} sm:col-span-2`}>
          Other names, with commas between them (optional)
          <input
            name="aliases"
            defaultValue={initial.aliases}
            className={FIELD}
          />
          <span className="text-muted mt-1 block font-normal">
            Other spellings and the Urdu name. People can search for these.
          </span>
        </label>
        {kind === "attraction" ? (
          <label className={LABEL}>
            Which destination is it near?
            <select
              name="parent"
              required
              defaultValue={initial.parent ?? ""}
              className={FIELD}
            >
              <option value="">Choose</option>
              {options.destinations.map(({ slug, name }) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className={LABEL}>
            Region
            <select
              name="region"
              required
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              className={FIELD}
            >
              <option value="">Choose</option>
              {options.regions.map(({ slug, name }) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
              <option value={NEW_REGION}>A new region</option>
            </select>
          </label>
        )}
        {kind === "destination" && region === NEW_REGION && (
          <div>
            <label className={LABEL}>
              Name of the new region
              <input
                name="region_name"
                required
                maxLength={200}
                defaultValue={initial.region_name}
                className={FIELD}
              />
            </label>
            <label className="mt-2 flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="mountainous"
                defaultChecked={initial.mountainous !== "off"}
                className="accent-pine size-5 shrink-0"
              />
              It has mountain roads
            </label>
          </div>
        )}
      </div>
      {isNew && (
        <Group title="Map point">
          <PointFields lat={initial.lat} lon={initial.lon} required />
        </Group>
      )}
      <Evidence
        initial={initial}
        basis={basis}
        onBasis={setBasis}
        noteLabel="Note for the team (optional)"
      />
    </>
  );
}

export function PlaceForm({
  initial,
  save,
  ...shared
}: Shared & {
  initial: FormValues;
  save: (previous: SaveState, form: FormData) => Promise<SaveState>;
}) {
  const [state, action, pending] = useActionState(save, {
    attempt: 0,
    error: null,
    values: initial,
  });
  return (
    <form action={action} className="border-line mt-6 rounded-2xl border p-5">
      {/* React clears the form after each attempt, so rebuild it with what was typed. */}
      <Fields key={state.attempt} {...shared} initial={state.values} />
      {state.error && (
        <div role="alert" className="mt-4">
          <Message tone="alert">Not saved. {state.error}</Message>
        </div>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn btn-main mt-5 min-h-12"
      >
        {pending
          ? "Saving…"
          : shared.isNew
            ? `Add this ${shared.kind}`
            : "Save"}
      </button>
    </form>
  );
}
