import type { ReactNode } from "react";
import type { ApiFailure } from "@/lib/api";

export function Notice({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-line bg-panel rounded-lg border p-5">
      <h2 className="font-semibold">{title}</h2>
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

export function ServiceUnavailable({ failure }: { failure: ApiFailure }) {
  const hint =
    process.env.NODE_ENV === "development" ? DEV_HINTS[failure.code] : null;
  return (
    <div role="alert">
      <Notice title="We can't load destinations right now">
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
