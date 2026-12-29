import type { Metadata } from "next";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceUnavailable } from "@/components/notice";
import { CurrentData, History } from "@/components/review-detail";
import { ReviewForm } from "@/components/review-form";
import { StatusBadge } from "@/components/review-list";
import type { SearchParams } from "@/lib/filters";
import { initialValues, listHref } from "@/lib/review";
import { getReviewItem, requireAccess } from "@/lib/review-server";
import { saveReview } from "../actions";

export const metadata: Metadata = {
  title: "Review",
  robots: { index: false },
};

const DONE: Record<string, string> = {
  added:
    "Added. Travellers can see it now. Add more details below if you know them.",
  edited: "Saved. Travellers see the change now.",
  drive: "Added. Now say how people get there and how long it takes.",
};

const one = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";

export default async function ReviewItemPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const result = await getReviewItem(one(params.ref));
  if (!result.ok) {
    requireAccess(result);
    if (result.reason !== "unavailable") notFound();
    return <ServiceUnavailable failure={result} />;
  }
  const { item, facts, history } = result.data;
  const drive = one(params.drive);
  const kind = one(params.kind);
  return (
    <div className="max-w-2xl">
      <Link href={listHref(item.type, drive, kind)} className="link">
        Back to the list
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-title">{item.title}</h1>
        <StatusBadge status={item.status} />
      </div>
      {item.subtitle && <p className="text-muted mt-1">{item.subtitle}</p>}
      {DONE[one(params.done)] && (
        <p role="status" className="mt-4 font-medium">
          {DONE[one(params.done)]}
        </p>
      )}
      {item.hidden && <p className="mt-4">Travellers can&apos;t see this.</p>}
      {(item.type === "destination" || item.type === "attraction") && (
        <Link
          href={`/review/edit?${new URLSearchParams({ ref: item.ref })}`}
          className="btn btn-second mt-4"
        >
          <Pencil aria-hidden="true" className="size-5" />
          Edit name and type, or hide
        </Link>
      )}
      <CurrentData detail={result.data} />
      <ReviewForm
        type={item.type}
        initial={initialValues(facts)}
        save={saveReview.bind(null, {
          ref: item.ref,
          type: item.type,
          drive,
          kind,
        })}
      />
      <History reviews={history} />
    </div>
  );
}
