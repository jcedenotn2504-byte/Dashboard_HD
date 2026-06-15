from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import ROLE_ADMIN, ROLE_OPERATOR, ROLE_READONLY
from app.core.security import hash_password
from app.models import Role, User


def seed_security(db: Session) -> None:
    roles = {
        ROLE_ADMIN: "Control total del modulo HD-REQUEST",
        ROLE_OPERATOR: "Operaciones diarias y comandos no administrativos",
        ROLE_READONLY: "Consulta de inventario, monitoreo y auditoria",
    }
    role_objects: dict[str, Role] = {}
    for name, description in roles.items():
        role = db.scalar(select(Role).where(Role.name == name))
        if role is None:
            role = Role(name=name, description=description)
            db.add(role)
            db.flush()
        role_objects[name] = role

    admin = db.scalar(select(User).where(User.username == settings.default_admin_username))
    if admin is None:
        db.add(
            User(
                username=settings.default_admin_username,
                password_hash=hash_password(settings.default_admin_password),
                role_id=role_objects[ROLE_ADMIN].id,
            )
        )
    db.commit()
