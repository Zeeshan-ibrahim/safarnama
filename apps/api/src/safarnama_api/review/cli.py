"""`safarnama-reviewers`: invite, list and disable the people with accounts.

The superadmin has to be made here, because nobody can give themselves access in the app.

Uses SAFARNAMA_DATABASE_URL, which may be the hosted database.
"""

import argparse
import sys
from datetime import UTC, datetime

from sqlalchemy import create_engine, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from safarnama_api.config import get_settings
from safarnama_api.domain.vocabulary import Role, values
from safarnama_api.persistence.models import Reviewer
from safarnama_api.review.auth import (
    InvalidReviewerError,
    disable,
    invite,
    make_superadmin,
)
from safarnama_api.review.team import status_of


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="safarnama-reviewers")
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("invite", help="add someone, or reset their password")
    add.add_argument("--email", required=True)
    add.add_argument("--name", required=True)
    add.add_argument("--web-url", required=True, help="address of the web app")
    add.add_argument(
        "--role",
        choices=[role for role in values(Role) if role != Role.SUPERADMIN],
        help="default: keep it, or reviewer for new people",
    )
    top = commands.add_parser(
        "superadmin", help="make someone the one superadmin, or reset their password"
    )
    top.add_argument("--email", required=True)
    top.add_argument("--name", required=True)
    top.add_argument("--web-url", required=True, help="address of the web app")
    top.add_argument(
        "--replace", action="store_true", help="take over; the superadmin until now becomes admin"
    )
    off = commands.add_parser("disable", help="stop someone signing in; keeps their answers")
    off.add_argument("--email", required=True)
    commands.add_parser("list")
    args = parser.parse_args(argv)

    database_url = get_settings().database_url
    if database_url is None:
        print("SAFARNAMA_DATABASE_URL is not set", file=sys.stderr)
        return 1
    url = make_url(database_url.get_secret_value()).set(drivername="postgresql+psycopg")
    print(f"database: {url.host}/{url.database}")
    engine = create_engine(url)
    try:
        with Session(engine) as session, session.begin():
            return _run(session, args)
    except InvalidReviewerError as exc:
        print(f"nothing changed: {exc}", file=sys.stderr)
        return 1
    finally:
        engine.dispose()


def _run(session: Session, args: argparse.Namespace) -> int:
    if args.command in ("invite", "superadmin"):
        now = datetime.now(UTC)
        if args.command == "invite":
            role = Role(args.role) if args.role else None
            token = invite(session, email=args.email, name=args.name, now=now, role=role)
        else:
            token = make_superadmin(
                session, email=args.email, name=args.name, now=now, replace=args.replace
            )
        print(f"Send this link privately to {args.name}. It works once, for 7 days:")
        # After the #, so browsers never send it to the server or put it in access logs.
        print(f"{args.web_url.rstrip('/')}/review/set-password#{token}")
    elif args.command == "disable":
        if not disable(session, args.email):
            print("nothing changed: no reviewer has that email", file=sys.stderr)
            return 1
        print("They can no longer sign in. Their answers are kept.")
    else:
        for r in session.scalars(select(Reviewer).order_by(Reviewer.name)):
            print(f"{r.name}  {r.email}  {r.role}  {status_of(r)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
