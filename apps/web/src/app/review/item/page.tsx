import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceUnavailable } from "@/components/notice";
import { CurrentData, History } from "@/components/review-detail";
import { ReviewForm } from "@/components/review-form";
import { StatusBadge } from "@/components/review-list";
import type { SearchParams } from "@/lib/filters";
import { getReviewItem, initialValues, listHref } from "@/lib/review";
import { saveReview } from "../actions";

export const metadata: Metadata = {
  title: "Review",
  robots: { index: false },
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
    if (result.reason !== "unavailable") notFound();
    return <ServiceUnavailable failure={result} />;
  }
  const { item, facts, history } = result.data;
  const drive = one(params.drive);
  const kind = one(params.kind);
  const reviewer = (await cookies()).get("reviewer")?.value ?? "";
  return (
    <div className="max-w-2xl">
      <Link href={listHref(item.type, drive, kind)} className="link">
        Back to the list
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold">{item.title}</h1>
        <StatusBadge status={item.status} />
      </div>
      {item.subtitle && <p className="text-muted mt-1">{item.subtitle}</p>}
      <CurrentData detail={result.data} />
      <ReviewForm
        type={item.type}
        initial={initialValues(facts, reviewer)}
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
