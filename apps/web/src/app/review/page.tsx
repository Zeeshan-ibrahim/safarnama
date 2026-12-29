import type { Metadata } from "next";
import { Plus } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Notice, ServiceUnavailable } from "@/components/notice";
import { ReviewerBar } from "@/components/reviewer-bar";
import { ReviewList } from "@/components/review-list";
import type { SearchParams } from "@/lib/filters";
import { listHref, type ReviewItem, STOP_KINDS, TABS } from "@/lib/review";
import {
  getAccount,
  getReviewItems,
  getReviewStops,
  requireAccess,
} from "@/lib/review-server";

export const metadata: Metadata = {
  title: "Review",
  robots: { index: false },
};

const FIELD = "field mt-1.5";
const ADD = {
  destination: "Add a destination",
  attraction: "Add an attraction",
  drive: "Add a drive",
};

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
        className="mb-6 grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"
      >
        <input type="hidden" name="type" value="stop" />
        <label className="label">
          Along which drive?
          <select name="drive" defaultValue={drive} className={FIELD}>
            {drives.map((d) => (
              <option key={d.ref} value={d.ref}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          What kind?
          <select name="kind" defaultValue={kind} className={FIELD}>
            {Object.entries(STOP_KINDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-main">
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
              There is no known road for this drive, so we can&apos;t tell which
              stops are along it.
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
    getAccount(),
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
      {reviewer.ok && <ReviewerBar account={reviewer.data} />}
      <h1 className="text-title">Check our travel data</h1>
      <p className="text-muted mt-2 max-w-2xl">
        Pick something, check it, and confirm or correct it. What you confirm is
        used in Safarnama straight away.
      </p>
      <nav
        aria-label="What to check"
        className="border-line mt-6 mb-6 flex flex-wrap gap-x-2 border-b"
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
              className="group aria-[current]:border-pine aria-[current]:text-pine hover:text-pine -mb-px flex min-h-11 items-center gap-2 border-b-[3px] border-transparent px-3 aria-[current]:font-semibold"
            >
              {label}
              {type !== "stop" && (
                <span className="bg-panel group-aria-[current]:bg-pine-tint rounded-md px-1.5 text-sm font-semibold tabular-nums">
                  {open}
                  <span className="sr-only"> to check</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {first(params.saved) && (
        <p role="status" className="mb-4 font-medium">
          Saved. Thank you.
        </p>
      )}
      {tab.type !== "stop" && (
        <Link
          href={`/review/add?type=${tab.type}`}
          className="btn btn-second mb-5"
        >
          <Plus aria-hidden="true" className="size-5" />
          {ADD[tab.type]}
        </Link>
      )}
      {tab.type === "stop" ? (
        <Stops drives={drives} drive={drive} kind={kind} />
      ) : (
        <ReviewList items={items.filter((i) => i.type === tab.type)} />
      )}
    </>
  );
}
