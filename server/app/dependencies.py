from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_session
from app.models import User
from app.services import auth


def current_user(request: Request, session: Session = Depends(get_session)) -> User:
    """Every private route depends on this. The cookie is a bearer token; the database decides if it is valid."""
    token = request.cookies.get(settings.cookie_name)
    user = auth.resolve_session(session, token)
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in.")
    return user
