"use client";

import { type ReactNode, useActionState, useState } from "react";
import type { SaveState } from "@/app/review/actions";
import { MONTHS } from "@/lib/format";
import { BASIS_LABEL, type FormValues, type ItemType } from "@/lib/review";

const FIELD =
  "mt-1 block w-full rounded-md border border-field bg-page px-3 py-2 font-normal";
const LABEL = "text-sm font-medium";

function Group({ title, hint, children }: GroupProps) {
  return (
    <fieldset className="mt-6">
      <legend className="font-semibold">{title}</legend>
      {hint && <p className="text-muted text-sm">{hint}</p>}
      <div className="mt-2 grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
interface GroupProps {
  title: string;
  hint?: string;
  children: ReactNode;
}

function Radio({
  name,
  value,
  label,
  checked,
  onChange,
}: {
  name: string;
  value: string;
  label: string;
  checked: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="radio"
        name={name}
        value={value}
        required
        checked={checked}
        onChange={() => onChange(value)}
        className="accent-accent size-4 shrink-0"
      />
      {label}
    </label>
  );
}

function Fields({ type, initial }: { type: ItemType; initial: FormValues }) {
  const [outcome, setOutcome] = useState(initial.outcome ?? "confirmed");
  const [basis, setBasis] = useState(initial.basis ?? "");
  const [access, setAccess] = useState(initial.access ?? "");
  const confirming = outcome === "confirmed";
  const place = type === "destination" || type === "attraction";

  const number = (name: string, label: string, props = {}) => (
    <label className={LABEL}>
      {label}
      <input
        type="number"
        inputMode="decimal"
        name={name}
        defaultValue={initial[name]}
        className={FIELD}
        {...props}
      />
    </label>
  );
  const month = (name: string, label: string) => (
    <label className={LABEL}>
      {label}
      <select name={name} defaultValue={initial[name]} className={FIELD}>
        <option value="">Not checked</option>
        {MONTHS.map((m, i) => (
          <option key={m} value={i + 1}>
            {m}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <>
      <fieldset>
        <legend className="font-semibold">Is it right?</legend>
        <div className="mt-2 space-y-2">
          <Radio
            name="outcome"
            value="confirmed"
            label={
              type === "stop"
                ? "Confirm: it is there and open"
                : "Confirm: the details below are right"
            }
            checked={confirming}
            onChange={setOutcome}
          />
          <Radio
            name="outcome"
            value="problem"
            label={
              type === "stop"
                ? "Problem: closed, or not there"
                : "Problem: something is wrong and I don't know the right answer"
            }
            checked={!confirming}
            onChange={setOutcome}
          />
        </div>
      </fieldset>

      {confirming && place && (
        <>
          <Group
            title="Map point"
            hint="Correct it if the pin is in the wrong place."
          >
            {number("lat", "Latitude", { step: "any", min: -90, max: 90 })}
            {number("lon", "Longitude", { step: "any", min: -180, max: 180 })}
          </Group>
          <Group
            title="Open months"
            hint="When people can normally get there. Leave empty if you didn't check."
          >
            {month("season_start", "First month")}
            {month("season_end", "Last month")}
            <label className={`${LABEL} sm:col-span-2`}>
              Note about the season (travellers will see this)
              <input
                name="season_note"
                maxLength={1000}
                defaultValue={initial.season_note}
                className={FIELD}
              />
            </label>
          </Group>
        </>
      )}
      {confirming && type === "attraction" && (
        <Group
          title="Time people spend there, in minutes"
          hint="Leave empty if you didn't check."
        >
          {number("visit_min_minutes", "Shortest visit", { min: 1 })}
          {number("visit_max_minutes", "Longest visit", { min: 1 })}
        </Group>
      )}
      {confirming && type === "drive" && (
        <>
          <fieldset className="mt-6">
            <legend className="font-semibold">How do people get there?</legend>
            <div className="mt-2 space-y-2">
              {(
                [
                  ["car", "A normal car is fine"],
                  ["jeep", "It needs a jeep or 4x4"],
                  ["no_road", "There is no road to it"],
                ] as const
              ).map(([value, label]) => (
                <Radio
                  key={value}
                  name="access"
                  value={value}
                  label={label}
                  checked={access === value}
                  onChange={setAccess}
                />
              ))}
            </div>
          </fieldset>
          {access !== "no_road" && (
            <Group
              title="Usual drive time"
              hint="In good weather, without breaks."
            >
              {number("drive_hours", "Hours", { min: 0, max: 47 })}
              {number("drive_rest", "Minutes", { min: 0, max: 59 })}
            </Group>
          )}
        </>
      )}

      <fieldset className="mt-6">
        <legend className="font-semibold">How do you know?</legend>
        <div className="mt-2 space-y-2">
          {Object.entries(BASIS_LABEL).map(([value, label]) => (
            <Radio
              key={value}
              name="basis"
              value={value}
              label={label}
              checked={basis === value}
              onChange={setBasis}
            />
          ))}
        </div>
      </fieldset>
      <div className="mt-6 grid gap-4">
        <label className={LABEL}>
          Link you checked{basis === "online" ? "" : " (optional)"}
          <input
            type="url"
            name="source_url"
            required={basis === "online"}
            maxLength={2000}
            defaultValue={initial.source_url}
            aria-describedby="link-hint"
            className={FIELD}
          />
        </label>
        <p id="link-hint" className="text-muted -mt-3 text-sm">
          Please don&apos;t copy times or map points from Google Maps. Its terms
          don&apos;t allow it.
        </p>
        <label className={LABEL}>
          {confirming
            ? "Note for the team (optional)"
            : "What is wrong? (for the team)"}
          <textarea
            name="note"
            rows={3}
            required={!confirming}
            maxLength={1000}
            defaultValue={initial.note}
            className={FIELD}
          />
        </label>
        <label className={LABEL}>
          Your name
          <input
            name="reviewer"
            required
            maxLength={80}
            autoComplete="name"
            defaultValue={initial.reviewer}
            className={FIELD}
          />
        </label>
      </div>
    </>
  );
}

export function ReviewForm({
  type,
  initial,
  save,
}: {
  type: ItemType;
  initial: FormValues;
  save: (previous: SaveState, form: FormData) => Promise<SaveState>;
}) {
  const [state, action, pending] = useActionState(save, {
    attempt: 0,
    error: null,
    values: initial,
  });
  return (
    <form action={action} className="border-line rounded-lg border p-5">
      {/* React clears the form after each attempt, so rebuild it with what was typed. */}
      <Fields key={state.attempt} type={type} initial={state.values} />
      {state.error && (
        <p role="alert" className="mt-4 font-medium">
          Not saved. {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="bg-accent text-page mt-5 rounded-md px-4 py-2 font-medium disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
