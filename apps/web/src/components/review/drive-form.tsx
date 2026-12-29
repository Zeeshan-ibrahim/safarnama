"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Message } from "@/components/notice";
import {
  EMPTY,
  PlaceField,
  type PlaceValue,
  resolvePlace,
} from "@/components/plan/place-field";

export function DriveForm({
  add,
}: {
  add: (start: string, end: string) => Promise<string | null>;
}) {
  const [start, setStart] = useState<PlaceValue>(EMPTY);
  const [end, setEnd] = useState<PlaceValue>(EMPTY);
  const [errors, setErrors] = useState<{
    start?: string;
    end?: string;
    form?: string;
  }>({});
  const [pending, begin] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    begin(async () => {
      const [a, b] = await Promise.all([
        resolvePlace(start),
        resolvePlace(end),
      ]);
      if (!a.ref || !b.ref) {
        setErrors({
          start: a.ref ? undefined : (a.error ?? "Choose where it starts."),
          end: b.ref ? undefined : (b.error ?? "Choose where it ends."),
        });
        return;
      }
      const error = await add(a.ref, b.ref); // leaves the page when it worked
      setErrors(error ? { form: error } : {});
    });
  }

  return (
    <form
      onSubmit={submit}
      className="border-line mt-6 space-y-5 rounded-2xl border p-5"
    >
      <PlaceField
        label="From"
        placeholder="City or place"
        value={start}
        error={errors.start}
        onChange={(value) => {
          setStart(value);
          setErrors({});
        }}
      />
      <PlaceField
        label="To"
        placeholder="City or place"
        value={end}
        error={errors.end}
        onChange={(value) => {
          setEnd(value);
          setErrors({});
        }}
      />
      {errors.form && (
        <div role="alert">
          <Message tone="alert">Not saved. {errors.form}</Message>
        </div>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn btn-main min-h-12"
      >
        {pending ? "Saving…" : "Add this drive"}
      </button>
    </form>
  );
}
