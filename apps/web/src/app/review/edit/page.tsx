import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceUnavailable } from "@/components/notice";
import { PlaceForm } from "@/components/review/place-form";
import { Visibility } from "@/components/review/visibility";
import { changeLabel, profileValues } from "@/lib/changes";
import type { SearchParams } from "@/lib/filters";
import { formatDate, safeHttpUrl } from "@/lib/format";
import {
  getOptions,
  getPlaceProfile,
  requireAccess,
} from "@/lib/review-server";
import { editPlace, setHidden } from "../actions";

export const metadata: Metadata = { title: "Edit", robots: { index: false } };

export default async function EditPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { ref } = await searchParams;
  const [place, options] = await Promise.all([
    getPlaceProfile(typeof ref === "string" ? ref : ""),
    getOptions(),
  ]);
  if (!place.ok || !options.ok) {
    const failure = place.ok ? options : place;
    if (failure.ok) return null;
    requireAccess(failure);
    if (failure.reason !== "unavailable") notFound();
    return <ServiceUnavailable failure={failure} title="We can't load this" />;
  }
  const { data } = place;
  return (
    <div className="max-w-2xl">
      <Link
        href={`/review/item?${new URLSearchParams({ ref: data.ref })}`}
        className="link"
      >
        Back to {data.name}
      </Link>
      <h1 className="text-title mt-4">Edit {data.name}</h1>
      <p className="text-muted mt-2">
        Its name, type and where it belongs. Travellers see changes straight
        away.
      </p>
      <PlaceForm
        kind={data.kind}
        options={options.data}
        isNew={false}
        initial={profileValues(data)}
        save={editPlace.bind(null, { ref: data.ref, kind: data.kind })}
      />
      <Visibility
        key={String(data.hidden)}
        hidden={data.hidden}
        save={setHidden.bind(null, { ref: data.ref, hidden: !data.hidden })}
      />
      {data.history.length > 0 && (
        <section aria-labelledby="changes" className="mt-10">
          <h2 id="changes" className="text-subheading">
            Earlier changes
          </h2>
          <ul className="mt-3 space-y-4">
            {data.history.map((change) => {
              const url = safeHttpUrl(change.source_url);
              return (
                <li
                  key={change.created_at}
                  className="border-line border-t pt-3"
                >
                  <p>
                    {changeLabel(change.values)} by {change.editor},{" "}
                    {formatDate(change.created_at)}
                    {url && (
                      <>
                        {" · "}
                        <a
                          href={url}
                          rel="noopener noreferrer"
                          className="link"
                        >
                          Link
                        </a>
                      </>
                    )}
                  </p>
                  {change.note && <p className="text-muted">{change.note}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
