import type { Source } from "@/lib/api";
import { formatDate, safeHttpUrl } from "@/lib/format";

export function SyntheticBadge() {
  return (
    <span className="bg-ink text-page inline-block rounded px-2 py-0.5 text-xs font-medium">
      Fictional test data
    </span>
  );
}

/** Credits for everything on the page, closed by default. */
export function Sources({ sources }: { sources: Source[] }) {
  const unique = [...new Map(sources.map((s) => [`${s.name} ${s.url}`, s]))];
  if (unique.length === 0) return null;
  return (
    <details className="border-line text-muted mt-10 border-t pt-4 text-sm">
      <summary className="cursor-pointer">Sources</summary>
      <ul className="mt-2 space-y-1">
        {unique.map(([key, source]) => {
          const url = safeHttpUrl(source.url);
          const extras = [
            source.license,
            source.accessed_at && `accessed ${formatDate(source.accessed_at)}`,
          ].filter(Boolean);
          return (
            <li key={key}>
              {url ? (
                <a href={url} rel="noopener noreferrer" className="link">
                  {source.name}
                </a>
              ) : (
                source.name
              )}
              {extras.length > 0 && ` · ${extras.join(" · ")}`}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
