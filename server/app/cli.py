"""Account maintenance. Run from the server folder:

    .\\.venv\\Scripts\\python.exe -m app.cli set-password
    .\\.venv\\Scripts\\python.exe -m app.cli unlock
    .\\.venv\\Scripts\\python.exe -m app.cli revoke-sessions
"""

from __future__ import annotations

import argparse
import getpass
import sys

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models import User
from app.services import auth


def _owner(session, email: str | None) -> User | None:
    if email:
        return auth.find_user(session, email)
    return session.scalar(select(User).order_by(User.id).limit(1))


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description="Manhwa Shelf account tools")
    sub = parser.add_subparsers(dest="command", required=True)
    set_password = sub.add_parser("set-password", help="Set or change the password and sign out every device")
    set_password.add_argument("--email", help="Account email (defaults to the first account)")
    unlock = sub.add_parser("unlock", help="Clear a lockout after failed attempts")
    unlock.add_argument("--email", help="Account email (defaults to the first account)")
    revoke = sub.add_parser("revoke-sessions", help="Sign out every device")
    revoke.add_argument("--email", help="Account email (defaults to the first account)")
    args = parser.parse_args()

    with SessionLocal() as session:
        user = _owner(session, getattr(args, "email", None))
        if user is None:
            print("No account found. Start the API once so it creates the owner row.")
            return 1

        if args.command == "set-password":
            password = getpass.getpass("New password: ")
            confirm = getpass.getpass("Repeat password: ")
            if password != confirm:
                print("The two passwords do not match.")
                return 1
            try:
                auth.set_password(session, user, password)
            except auth.AuthError as exc:
                print(str(exc))
                return 1
            auth.revoke_all_sessions(session, user.id)
            print(f"Password updated for {user.email}. Every device was signed out.")
            return 0

        if args.command == "unlock":
            user.locked_until = None
            user.failed_attempts = 0
            session.commit()
            print(f"Unlocked {user.email}.")
            return 0

        if args.command == "revoke-sessions":
            auth.revoke_all_sessions(session, user.id)
            print(f"Signed out every device for {user.email}.")
            return 0

    print(f"Unknown command. Owner email is {settings.primary_email}.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
