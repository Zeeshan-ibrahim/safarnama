import Link from "next/link";
import { formatDate } from "@/lib/format";
import { type ReviewItem, STATUS_LABEL } from "@/lib/review";

export function StatusBadge({ status }: { status: ReviewItem["status"] }) {
  const style = {
    open: "border-field border",
    confirmed: "bg-pine text-page",
    problem: "bg-ink text-page",
  }[status];
  return (
    <span
      className={`inline-block shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${style}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Items still to check come first. Otherwise the API's order is kept. */
export function ReviewList({
  items,
  drive = "",
  kind = "",
}: {
  items: ReviewItem[];
  drive?: string;
  kind?: string;
}) {
  if (items.length === 0) return <p>Nothing to check here.</p>;
  const done = items.filter((i) => i.status !== "open").length;
  const sorted = [...items].sort(
    (a, b) => Number(a.status !== "open") - Number(b.status !== "open"),
  );
  return (
    <>
      <p className="text-muted">
        {done} of {items.length} checked
      </p>
      <ul className="border-line mt-3 border-b">
        {sorted.map((item) => {
          const query = new URLSearchParams({ ref: item.ref });
          if (drive) query.set("drive", drive);
          if (kind) query.set("kind", kind);
          return (
            <li
              key={item.ref}
              className="border-line flex items-center justify-between gap-4 border-t py-3"
            >
              <div>
                <Link
                  href={`/review/item?${query}`}
                  className="link font-medium"
                >
                  {item.title}
                </Link>
                <p className="text-muted text-sm">
                  {[
                    item.subtitle,
                    item.hidden && "Hidden from travellers",
                    item.reviewed_at &&
                      `${item.reviewer}, ${formatDate(item.reviewed_at)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
