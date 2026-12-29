import type { CoverageStatus, Freshness, Provenance, Source } from "@/lib/api";
import {
  confidenceNote,
  COVERAGE,
  formatDate,
  FRESHNESS,
  safeHttpUrl,
  verificationLabel,
} from "@/lib/format";

const BADGE = "inline-block rounded px-2 py-0.5 text-xs font-medium";

export function VerificationBadge({ provenance }: { provenance: Provenance }) {
  const verified = provenance.verification_status === "verified";
  return (
    <span
      className={`${BADGE} ${verified ? "border-line border" : "bg-caution text-caution-ink"}`}
    >
      {verificationLabel(provenance)}
    </span>
  );
}

export function SyntheticBadge() {
  return (
    <span className={`${BADGE} bg-ink text-page`}>Fictional test data</span>
  );
}

export function CoverageBadge({ status }: { status: CoverageStatus }) {
  return (
    <span className={`${BADGE} border-line border`}>{COVERAGE[status]}</span>
  );
}

export function SourceLine({
  label = "Source",
  source,
  freshness,
}: {
  label?: string;
  source: Source;
  freshness?: Freshness;
}) {
  const url = safeHttpUrl(source.url);
  const extras = [
    source.license,
    source.accessed_at && `accessed ${formatDate(source.accessed_at)}`,
    freshness && FRESHNESS[freshness],
  ].filter(Boolean);
  return (
    <p className="text-muted text-sm">
      {label}:{" "}
      {url ? (
        <a href={url} rel="noopener noreferrer" className="link">
          {source.name}
        </a>
      ) : (
        source.name
      )}
      {extras.length > 0 && ` · ${extras.join(" · ")}`}
    </p>
  );
}

export function ProvenanceBlock({ provenance }: { provenance: Provenance }) {
  const note = confidenceNote(provenance);
  return (
    <div className="space-y-1">
      {note && <p className="text-sm">{note}</p>}
      <SourceLine source={provenance.source} freshness={provenance.freshness} />
    </div>
  );
}
