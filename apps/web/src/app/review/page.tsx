import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Notice, ServiceUnavailable } from "@/components/notice";
import { ReviewerBar } from "@/components/reviewer-bar";
import { ReviewList } from "@/components/review-list";
import type { SearchParams } from "@/lib/filters";
import { listHref, type ReviewItem, STOP_KINDS, TABS } from "@/lib/review";
import {
  getReviewer,
  getReviewItems,
  getReviewStops,
  requireAccess,
} from "@/lib/review-server";

export const metadata: Metadata = {
  title: "Review",
  robots: { index: false },
};

const FIELD =
  "mt-1 block w-full rounded-md border border-field bg-page px-3 py-2";

async function Stops({
  drives,
  drive,
  kind,
}: {
  drives: ReviewItem[];
  drive: string;
  kind: string;
}) {
  const result = drive ? await getReviewStops(drive, kind) : null;
  return (
    <>
      <Form
        action="/review"
        key={`${drive} ${kind}`}
        className="border-line bg-panel mb-6 grid items-end gap-4 rounded-lg border p-4 sm:grid-cols-[1fr_1fr_auto]"
      >
        <input type="hidden" name="type" value="stop" />
        <label className="text-sm font-medium">
          Along which drive?
          <select name="drive" defaultValue={drive} className={FIELD}>
            {drives.map((d) => (
              <option key={d.ref} value={d.ref}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          What kind?
          <select name="kind" defaultValue={kind} className={FIELD}>
            {Object.entries(STOP_KINDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="bg-accent text-page rounded-md px-4 py-2 font-medium"
        >
          Show stops
        </button>
      </Form>
      {result?.ok && (
        <ReviewList items={result.data} drive={drive} kind={kind} />
      )}
      {result && !result.ok && (
        <div role="alert">
          <Notice title="We can't list stops for this drive">
            <p>
              {result.code === "routing_unavailable"
                ? "The routing engine isn't running. Start it with: make routing-up"
                : "There is no known road for this drive, so we can't tell which stops are along it."}
            </p>
          </Notice>
        </div>
      )}
    </>
  );
}

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const [result, reviewer] = await Promise.all([
    getReviewItems(),
    getReviewer(),
  ]);
  if (!result.ok) {
    requireAccess(result);
    return <ServiceUnavailable failure={result} />;
  }
  const items = result.data;
  const tab = TABS.find((t) => t.type === first(params.type)) ?? TABS[0];
  const drives = items.filter((i) => i.type === "drive");
  const drive =
    drives.find((d) => d.ref === first(params.drive))?.ref ??
    drives[0]?.ref ??
    "";
  const kind = first(params.kind) in STOP_KINDS ? first(params.kind) : "fuel";
  return (
    <>
      {reviewer.ok && <ReviewerBar name={reviewer.data.name} />}
      <h1 className="text-3xl font-semibold">Check our travel data</h1>
      <p className="text-muted mt-2 max-w-2xl">
        Pick something, check it, and confirm or correct it. What you confirm is
        used in Safarnama straight away.
      </p>
      <nav
        aria-label="What to check"
        className="border-line mt-6 mb-6 flex flex-wrap gap-x-6 gap-y-2 border-b pb-3"
      >
        {TABS.map(({ type, label }) => {
          const open = items.filter(
            (i) => i.type === type && i.status === "open",
          ).length;
          return (
            <Link
              key={type}
              href={listHref(type)}
              aria-current={type === tab.type ? "page" : undefined}
              className="aria-[current]:text-accent aria-[current]:font-semibold aria-[current]:underline aria-[current]:underline-offset-8"
            >
              {label}
              {type !== "stop" && ` (${open} to check)`}
            </Link>
          );
        })}
      </nav>
      {first(params.saved) && (
        <p role="status" className="mb-4 font-medium">
          Saved. Thank you.
        </p>
      )}
      {tab.type === "stop" ? (
        <Stops drives={drives} drive={drive} kind={kind} />
      ) : (
        <ReviewList items={items.filter((i) => i.type === tab.type)} />
      )}
    </>
  );
}
