from __future__ import annotations

from collections.abc import Iterable

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import Role, User


ROLE_ADMIN = "administrador"
ROLE_OPERATOR = "operador"
ROLE_READONLY = "solo_lectura"
READ_ROLES = (ROLE_ADMIN, ROLE_OPERATOR, ROLE_READONLY)
WRITE_ROLES = (ROLE_ADMIN, ROLE_OPERATOR)


def current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = decode_access_token(token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    user = db.scalar(select(User).where(User.username == payload.get("sub"), User.is_active.is_(True)))
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


def require_roles(roles: Iterable[str]):
    allowed = set(roles)

    def dependency(user: User = Depends(current_user)) -> User:
        role_name = user.role.name if user.role else None
        if role_name not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role")
        return user

    return dependency


def role_name(user: User) -> str:
    return user.role.name if isinstance(user.role, Role) else ROLE_READONLY
