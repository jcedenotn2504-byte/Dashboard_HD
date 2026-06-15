from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import current_user, role_name
from app.core.security import create_access_token, verify_password
from app.db.session import get_db
from app.models import User
from app.services.audit import audit

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: str


class MeResponse(BaseModel):
    username: str
    role: str


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.username == payload.username, User.is_active.is_(True)))
    if user is None or not verify_password(payload.password, user.password_hash):
        audit(db, "auth.login_failed", entity_type="user", entity_id=payload.username, ip_address=request.client.host if request.client else None)
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    role = role_name(user)
    token = create_access_token(user.username, role)
    audit(db, "auth.login", user=user, entity_type="user", entity_id=str(user.id), ip_address=request.client.host if request.client else None)
    db.commit()
    return TokenResponse(access_token=token, username=user.username, role=role)


@router.get("/me", response_model=MeResponse)
def me(user: User = Depends(current_user)) -> MeResponse:
    return MeResponse(username=user.username, role=role_name(user))
