import { Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { ApiFailure } from "@/lib/api";

const TONES = {
  alert: { box: "bg-alert-tint", icon: "text-alert", Icon: TriangleAlert },
  info: { box: "bg-lake-tint", icon: "text-lake", Icon: Info },
};

/** One short message: a safety warning or error, or something useful to know. */
export function Message({
  tone,
  children,
}: {
  tone: keyof typeof TONES;
  children: ReactNode;
}) {
  const { box, icon, Icon } = TONES[tone];
  return (
    <div className={`text-ink flex gap-3 rounded-lg p-4 text-sm ${box}`}>
      <Icon aria-hidden="true" className={`size-5 shrink-0 ${icon}`} />
      <div>{children}</div>
    </div>
  );
}

export function Notice({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-line rounded-lg border p-5">
      <h2 className="text-subheading">{title}</h2>
      {children && <div className="text-muted mt-2 space-y-2">{children}</div>}
    </div>
  );
}

const DEV_HINTS: Record<string, string> = {
  api_unreachable: "Start the API with: make dev-api",
  database_not_configured: "Stop the API and restart it with: make dev-api",
  database_unavailable: "Start the database with: make db-up",
  database_not_migrated: "Set up the database with: make db-migrate data-load",
};

export function ServiceUnavailable({
  failure,
  title = "We can't load destinations right now",
}: {
  failure: ApiFailure;
  title?: string;
}) {
  const hint =
    process.env.NODE_ENV === "development" ? DEV_HINTS[failure.code] : null;
  return (
    <div role="alert">
      <Notice title={title}>
        <p>Please try again in a few minutes.</p>
        {hint && (
          <p className="text-sm">
            Developer note ({failure.code}): {hint}
          </p>
        )}
      </Notice>
    </div>
  );
}
