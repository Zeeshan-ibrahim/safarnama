"""`safarnama-data` command: validate, verify against Wikidata, and load import files."""

import argparse
import sys
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from safarnama_api.importer.load import LoadRefusedError, ensure_local_database, load_files
from safarnama_api.importer.validate import format_report, validate_paths
from safarnama_api.importer.wikidata_check import compare, fetch_entities


def _validate(paths: list[Path]) -> int:
    report = validate_paths(paths)
    print(format_report(report))
    return 0 if report.ok else 1


def _verify(paths: list[Path]) -> int:
    report = validate_paths(paths)
    if not report.ok:
        print(format_report(report))
        return 1
    places = [p for f in report.files if not f.data.batch.is_synthetic for p in f.data.places]
    qids = sorted({p.wikidata_id for p in places if p.wikidata_id})
    entities = fetch_entities(qids)
    mismatches = [m for p in places for m in compare(p, entities.get(p.wikidata_id or ""))]
    for m in mismatches:
        print(f"MISMATCH {m.slug:32} {m.field:15} wikidata={m.expected!r} file={m.found!r}")
    print(f"checked {len(places)} real place(s) against Wikidata: {len(mismatches)} mismatch(es)")
    return 0 if not mismatches else 1


def _load(paths: list[Path], database_url: str) -> int:
    try:
        ensure_local_database(database_url)
    except LoadRefusedError as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return 2
    report = validate_paths(paths)
    print(format_report(report))
    if not report.ok:
        print("not loading: fix validation errors first", file=sys.stderr)
        return 1
    engine = create_engine(database_url)
    try:
        with Session(engine) as session, session.begin():
            results = load_files(session, report.files)
    except LoadRefusedError as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return 2
    finally:
        engine.dispose()
    for path, counts in results.items():
        print(f"loaded {path}: {dict(counts)}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="safarnama-data")
    sub = parser.add_subparsers(dest="command", required=True)
    for name, help_text in (
        ("validate", "validate files and print a data-quality report"),
        ("verify-wikidata", "re-check real places' names/coordinates against Wikidata"),
        ("load", "validate, then load files into a LOCAL database"),
    ):
        cmd = sub.add_parser(name, help=help_text)
        cmd.add_argument("files", nargs="+", type=Path)
        if name == "load":
            # Deliberately no environment fallback: the target must be explicit.
            cmd.add_argument("--database-url", required=True)
    args = parser.parse_args(argv)
    if args.command == "validate":
        return _validate(args.files)
    if args.command == "verify-wikidata":
        return _verify(args.files)
    return _load(args.files, args.database_url)


if __name__ == "__main__":
    raise SystemExit(main())
