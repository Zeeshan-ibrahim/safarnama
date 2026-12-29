import type { ReactNode } from "react";
import { BASIS_LABEL, type FormValues } from "@/lib/review";

export const FIELD = "field mt-1.5";
export const LABEL = "label";

export function Group({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="mt-6">
      <legend className="font-semibold">{title}</legend>
      {hint && <p className="text-muted text-sm">{hint}</p>}
      <div className="mt-2 grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function Radio({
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
    <label className="flex min-h-11 items-center gap-3">
      <input
        type="radio"
        name={name}
        value={value}
        required
        checked={checked}
        onChange={() => onChange(value)}
        className="accent-pine size-5 shrink-0"
      />
      {label}
    </label>
  );
}

/** How someone knows, with the link they checked. Every answer and change needs it. */
export function Evidence({
  initial,
  basis,
  onBasis,
  noteLabel,
  noteRequired = false,
}: {
  initial: FormValues;
  basis: string;
  onBasis: (basis: string) => void;
  noteLabel: string;
  noteRequired?: boolean;
}) {
  return (
    <>
      <fieldset className="mt-6">
        <legend className="font-semibold">How do you know?</legend>
        <div className="mt-1">
          {Object.entries(BASIS_LABEL).map(([value, label]) => (
            <Radio
              key={value}
              name="basis"
              value={value}
              label={label}
              checked={basis === value}
              onChange={onBasis}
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
          {noteLabel}
          <textarea
            name="note"
            rows={3}
            required={noteRequired}
            maxLength={1000}
            defaultValue={initial.note}
            className={FIELD}
          />
        </label>
      </div>
    </>
  );
}
