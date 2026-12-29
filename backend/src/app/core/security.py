import re
from time import time
from typing import Literal

from argon2 import PasswordHasher
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .database import get_db
from ..models.user import User

ph = PasswordHasher()
security = HTTPBearer(auto_error=False)
TokenType = Literal["access", "refresh"]


def hash_password(plain: str) -> str:
    return ph.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        ph.verify(hashed, plain)
        return True
    except Exception:
        return False


def _create_token(sub: str, token_type: TokenType, expires_in: int) -> str:
    now = int(time())
    return jwt.encode(
        {"sub": sub, "token_type": token_type, "iat": now, "exp": now + expires_in},
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALG,
    )


def create_access_token(sub: str) -> str:
    return _create_token(sub, "access", settings.ACCESS_TOKEN_EXPIRE_SECONDS)


def create_refresh_token(sub: str) -> str:
    return _create_token(sub, "refresh", settings.REFRESH_TOKEN_EXPIRE_SECONDS)


def _invalid_token() -> HTTPException:
    return HTTPException(
        status_code=401,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_token_user(
    token: str, expected_type: TokenType, db: AsyncSession
) -> User:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALG],
            options={
                "require_exp": True,
                "require_sub": True,
            },
        )
    except (JWTError, ValueError, TypeError, OverflowError):
        raise _invalid_token() from None

    if payload.get("token_type") != expected_type:
        raise _invalid_token()

    exp = payload["exp"]
    if type(exp) is not int or exp <= int(time()):
        raise _invalid_token()

    sub = payload["sub"]
    if not isinstance(sub, str) or not re.fullmatch(r"[1-9][0-9]{0,9}", sub):
        raise _invalid_token()

    user_id = int(sub)
    if user_id > 2_147_483_647:
        raise _invalid_token()

    user = await db.get(User, user_id)
    if user is None:
        raise _invalid_token()

    return user


async def get_current_user(
    token: HTTPAuthorizationCredentials | None = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    if token is None:
        raise _invalid_token()

    return await get_token_user(
        token.credentials,
        "access",
        db,
    )
