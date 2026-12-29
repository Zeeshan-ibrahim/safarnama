import type { Metadata } from "next";
import Link from "next/link";
import { ServiceUnavailable } from "@/components/notice";
import { DriveForm } from "@/components/review/drive-form";
import { PlaceForm } from "@/components/review/place-form";
import type { SearchParams } from "@/lib/filters";
import { listHref } from "@/lib/review";
import { getOptions, requireAccess } from "@/lib/review-server";
import { addDrive, addPlace } from "../actions";

export const metadata: Metadata = { title: "Add", robots: { index: false } };

const TEXT = {
  destination: {
    title: "Add a destination",
    text: "A town or valley that people travel to and stay in.",
  },
  attraction: {
    title: "Add an attraction",
    text: "Something to see near one of our destinations. The drive to it is added too.",
  },
  drive: {
    title: "Add a drive",
    text: "Choose where it starts and ends. After that, say how long it takes.",
  },
};

export default async function AddPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [{ type }, options] = await Promise.all([searchParams, getOptions()]);
  if (!options.ok) {
    requireAccess(options);
    return <ServiceUnavailable failure={options} title="We can't load this" />;
  }
  const kind = type === "destination" || type === "drive" ? type : "attraction";
  const { title, text } = TEXT[kind];
  return (
    <div className="max-w-2xl">
      <Link href={listHref(kind)} className="link">
        Back to the list
      </Link>
      <h1 className="text-title mt-4">{title}</h1>
      <p className="text-muted mt-2">
        {text} {kind !== "drive" && "Travellers see it straight away."}
      </p>
      {kind === "drive" ? (
        <DriveForm add={addDrive} />
      ) : (
        <PlaceForm
          kind={kind}
          options={options.data}
          isNew
          initial={{}}
          save={addPlace.bind(null, kind)}
        />
      )}
    </div>
  );
}
