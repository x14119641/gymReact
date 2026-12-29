from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.database import get_db
from ..core.security import (
    create_access_token,
    create_refresh_token,
    get_token_user,
    hash_password,
    verify_password,
)
from ..models.user import User
from ..schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserOut)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    q = select(User).where(
        (User.email == body.email) | (User.username == body.username)
    )
    if (await db.execute(q)).scalar_one_or_none():
        raise HTTPException(400, "Email or username already in use")

    u = User(
        email=body.email,
        username=body.username,
        password_hash=hash_password(body.password),
    )

    db.add(u)
    await db.commit()
    await db.refresh(u)
    return UserOut(id=u.id, email=u.email, username=u.username)


@router.post("/refresh")
async def refresh_token(
    data: object = Body(default=None), db: AsyncSession = Depends(get_db)
):
    if not isinstance(data, dict):
        raise HTTPException(400, "Invalid refresh request")

    token = data.get("refresh_token")

    if not isinstance(token, str) or not token.strip():
        raise HTTPException(400, "Refresh token is missing or invalid")

    user = await get_token_user(token, "refresh", db)

    return {
        "access_token": create_access_token(str(user.id)),
    }


@router.post("/login")
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    q = select(User).where(
        or_(User.username == body.identifier, User.email == body.identifier)
    )
    u = (await db.execute(q)).scalar_one_or_none()
    if not u or not verify_password(body.password, u.password_hash):
        raise HTTPException(401, "Invalid Credentials")
    token = create_access_token(str(u.id))
    refresh_token = create_refresh_token(str(u.id))
    return TokenResponse(access_token=token, refresh_token=refresh_token)


@router.post("/logout")
async def logout():
    # So far is a token, so fronend will need to remove token from headers and thats it, later we will do this with the db
    return {"message": "Log out successful"}
