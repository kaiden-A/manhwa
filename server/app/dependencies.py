from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_session
from app.models import Device, User
from app.services import auth, automation


def current_user(request: Request, session: Session = Depends(get_session)) -> User:
    """Every private route depends on this. The cookie is a bearer token; the database decides if it is valid."""
    token = request.cookies.get(settings.cookie_name)
    user = auth.resolve_session(session, token)
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in.")
    return user


def current_device(request: Request, session: Session = Depends(get_session)) -> Device:
    """The userscript authenticates with a device token, never with the browser session cookie."""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail="A device token is required.")
    device = automation.resolve_device(session, token.strip())
    if device is None:
        raise HTTPException(status_code=401, detail="This browser is no longer connected.")
    return device
