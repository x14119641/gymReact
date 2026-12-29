from time import time
from unittest.mock import AsyncMock

import pytest
from httpx import ASGITransport, AsyncClient
from jose import jwt
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.core.config import settings


def token_claims(user_id: int, token_type: str) -> dict:
    now = int(time())

    return {
        "sub": str(user_id),
        "token_type": token_type,
        "iat": now,
        "exp": now + 900,
    }


def sign_token(claims: dict) -> str:
    return jwt.encode(
        claims,
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALG,
    )


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_register_creates_user_and_prevents_duplicates(client, user_payload):
    # 1) REgister --> success
    r1 = await client.post("/auth/register", json=user_payload)
    assert r1.status_code == 200, r1.text
    data = r1.json()
    assert "id" in data and isinstance(data["id"], int)
    assert data["email"] == user_payload["email"]
    assert data["username"] == user_payload["username"]
    assert "password" not in data
    assert "password_hash" not in data

    # 2) Register again with same email/username --> 400
    r2 = await client.post("/auth/register", json=user_payload)
    assert r2.status_code == 400, r2.text
    assert "already in use" in r2.json()["detail"].lower()


@pytest.mark.asyncio
async def test_login_ok_and_not_ok(client, user_payload, register_user):
    # register_user runs firs because is a fixture dependency
    # 1) Login username
    r1 = await client.post(
        "/auth/login",
        json={
            "identifier": user_payload["username"],
            "password": user_payload["password"],
        },
    )
    assert r1.status_code == 200, r1.text
    data = r1.json()
    assert "access_token" in data
    assert "refresh_token" in data

    # 2) Login email
    r2 = await client.post(
        "/auth/login",
        json={
            "identifier": user_payload["email"],
            "password": user_payload["password"],
        },
    )
    assert r2.status_code == 200, r2.text
    data = r2.json()
    assert "access_token" in data
    assert "refresh_token" in data

    # 3) Wrong user
    r3 = await client.post(
        "/auth/login",
        json={
            "identifier": "wrong_user",
            "password": user_payload["password"],
        },
    )
    assert r3.status_code == 401, r3.text
    data = r3.json()
    assert "detail" in data
    assert data["detail"] == "Invalid Credentials"

    # 4) Wrong passowrd
    r4 = await client.post(
        "/auth/login",
        json={
            "identifier": user_payload["email"],
            "password": "wrong_password",
        },
    )
    assert r4.status_code == 401, r4.text
    data = r4.json()
    assert "detail" in data
    assert data["detail"] == "Invalid Credentials"


@pytest.mark.asyncio
async def test_login_issues_correct_tokens(auth_tokens, register_user):
    expected_lifetimes = {
        "access": settings.ACCESS_TOKEN_EXPIRE_SECONDS,
        "refresh": settings.REFRESH_TOKEN_EXPIRE_SECONDS,
    }

    for purpose, lifetime in expected_lifetimes.items():
        payload = jwt.decode(
            auth_tokens[f"{purpose}_token"],
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALG],
        )

        assert payload["sub"] == str(register_user["id"])
        assert payload["token_type"] == purpose
        assert type(payload["iat"]) is int
        assert type(payload["exp"]) is int
        assert payload["exp"] - payload["iat"] == lifetime


@pytest.mark.asyncio
async def test_refresh_returns_usable_access_token(client, auth_tokens, register_user):
    response = await client.post(
        "/auth/refresh",
        json={"refresh_token": auth_tokens["refresh_token"]},
    )

    assert response.status_code == 200
    assert set(response.json()) == {"access_token"}

    access = response.json()["access_token"]

    payload = jwt.decode(
        access,
        settings.JWT_SECRET,
        algorithms=[settings.JWT_ALG],
    )

    assert payload["token_type"] == "access"
    assert payload["sub"] == str(register_user["id"])

    assert payload["exp"] - payload["iat"] == settings.ACCESS_TOKEN_EXPIRE_SECONDS

    me = await client.get("/users/me", headers=bearer(access))

    assert me.status_code == 200
    assert me.json()["id"] == register_user["id"]


@pytest.mark.asyncio
async def test_tokens_cannot_be_used_interchangeably(client, auth_tokens):
    protected = await client.get(
        "/users/me",
        headers=bearer(auth_tokens["refresh_token"]),
    )

    assert protected.status_code == 401

    refresh = await client.post(
        "/auth/refresh",
        json={"refresh_token": auth_tokens["access_token"]},
    )

    assert refresh.status_code == 401


@pytest.mark.asyncio
async def test_expired_tokens_are_rejected(client, register_user):
    user_id = register_user["id"]
    now = int(time())

    access_claims = token_claims(user_id, "access")
    refresh_claims = token_claims(user_id, "refresh")

    for claims in (access_claims, refresh_claims):
        claims["iat"] = now - 120
        claims["exp"] = now - 60

    me = await client.get(
        "/users/me",
        headers=bearer(sign_token(access_claims)),
    )

    assert me.status_code == 401

    refresh = await client.post(
        "/auth/refresh",
        json={"refresh_token": sign_token(refresh_claims)},
    )

    assert refresh.status_code == 401


@pytest.mark.asyncio
async def test_legacy_token_is_rejected(client, register_user):
    claims = token_claims(register_user["id"], "access")
    del claims["token_type"]

    token = sign_token(claims)

    me = await client.get(
        "/users/me",
        headers=bearer(token),
    )

    assert me.status_code == 401

    refresh = await client.post(
        "/auth/refresh",
        json={"refresh_token": token},
    )

    assert refresh.status_code == 401


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "field, value",
    [
        ("sub", None),
        ("sub", "invalid"),
        ("sub", "2147483648"),
        ("exp", None),
        ("exp", []),
        ("token_type", "unknown"),
    ],
    ids=[
        "missing-subject",
        "invalid-subject",
        "oversized-subject",
        "missing-expiration",
        "invalid-expiration",
        "unknown-purpose",
    ],
)
async def test_invalid_claims_are_rejected(client, register_user, field, value):
    claims = token_claims(register_user["id"], "access")

    if value is None:
        del claims[field]
    else:
        claims[field] = value

    response = await client.get(
        "/users/me",
        headers=bearer(sign_token(claims)),
    )

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_invalid_tokens_are_rejected(client, auth_tokens):
    access = auth_tokens["access_token"]
    header, payload, signature = access.split(".")

    replacement = "A" if signature[0] != "A" else "B"
    invalid_signature = replacement + signature[1:]

    invalid_token = f"{header}.{payload}.{invalid_signature}"

    for token in ("not-a-jwt", invalid_token):
        response = await client.get(
            "/users/me",
            headers=bearer(token),
        )

        assert response.status_code == 401

    refresh = await client.post(
        "/auth/refresh",
        json={"refresh_token": "not-a-jwt"},
    )

    assert refresh.status_code == 401


@pytest.mark.asyncio
async def test_nonexistent_user_is_rejected(client):
    missing_user_id = 2_147_483_647

    access = sign_token(token_claims(missing_user_id, "access"))
    refresh = sign_token(token_claims(missing_user_id, "refresh"))

    for path in ("/users/me", "/users/protected", "/profile/me"):
        response = await client.get(
            path,
            headers=bearer(access),
        )

        assert response.status_code == 401

    response = await client.post(
        "/auth/refresh",
        json={"refresh_token": refresh},
    )

    assert response.status_code == 401


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "body",
    [
        {},
        {"refresh_token": ""},
        {"refresh_token": 123},
        [],
    ],
    ids=[
        "missing-token",
        "empty-token",
        "non-string-token",
        "invalid-body",
    ],
)
async def test_invalid_refresh_request(client, body):
    response = await client.post(
        "/auth/refresh",
        json=body,
    )

    assert response.status_code == 400


@pytest.mark.asyncio
async def test_missing_bearer_credentials_return_401(client):
    response = await client.get("/users/me")

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "operation",
    ["access", "refresh"],
)
async def test_database_failure_remains_backend_failure(
    app, auth_tokens, monkeypatch, operation
):
    failing_lookup = AsyncMock(side_effect=SQLAlchemyError("Database unavailable"))

    monkeypatch.setattr(AsyncSession, "get", failing_lookup)

    transport = ASGITransport(
        app=app,
        raise_app_exceptions=False,
    )

    async with AsyncClient(
        transport=transport,
        base_url="http://test",
    ) as failure_client:
        if operation == "access":
            response = await failure_client.get(
                "/users/me",
                headers=bearer(auth_tokens["access_token"]),
            )
        else:
            response = await failure_client.post(
                "/auth/refresh",
                json={
                    "refresh_token": auth_tokens["refresh_token"],
                },
            )

    failing_lookup.assert_awaited_once()
    assert 500 <= response.status_code < 600
