"""Server-side commands. Usage: python -m app.interfaces.cli reset-password <username>"""

import argparse
import sys

from sqlmodel import Session

from ..domain.accounts import AccountError
from ..infrastructure import container
from ..infrastructure.persistence import db


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.interfaces.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    reset = commands.add_parser(
        "reset-password", help="reactivate a user and print a new temporary password"
    )
    reset.add_argument("username")
    args = parser.parse_args(argv)

    db.init_db()
    with Session(db.engine) as s:
        try:
            password = container.account_service(s).recover(args.username)
        except AccountError as exc:
            print(f"error: {exc.code}", file=sys.stderr)
            return 1
    print(f"Temporary password for {args.username}: {password}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
