import os
import pytest
import psycopg
import pytest_asyncio
import uuid
from httpx import ASGITransport, AsyncClient
from sqlalchemy.engine import make_url
from alembic.config import Config
from alembic import command
from dotenv import load_dotenv

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]  # backend
load_dotenv(ROOT / ".env", override=True)

TEST_DATABASE_NAME = "db_test"

base_url = make_url(os.environ["DATABASE_URL"])
if (
    base_url.drivername != "postgresql+asyncpg"
    or base_url.host not in {"localhost", "127.0.0.1"}
    or base_url.port != 5432
    or base_url.database != "db_dev"
    or base_url.query
    or os.environ.get("POSTGRES_DB") != "db_dev"
):
    raise RuntimeError(
        "Unexpected development database configuration. "
        "Refusing to configure the test database."
    )

test_url = base_url.set(database=TEST_DATABASE_NAME)

os.environ["DATABASE_URL"] = test_url.render_as_string(hide_password=False)

# Use distinct, non-default lifetimes to verify configuration is respected.
os.environ["ACCESS_TOKEN_EXPIRE_SECONDS"] = "600"
os.environ["REFRESH_TOKEN_EXPIRE_SECONDS"] = "3600"


def _sync_url_for_psycopg() -> str:
    """psycopg wants postgresql:// (no driver)"""
    u = make_url(os.environ["DATABASE_URL"]).set(drivername="postgresql")
    return u.render_as_string(hide_password=False)


def _alembic_url() -> str:
    """alembic/SQALcquemy sync engine wants postgresql+psycopog://"""
    u = make_url(os.environ["DATABASE_URL"]).set(drivername="postgresql+psycopg")
    return u.render_as_string(hide_password=False)


@pytest.fixture(scope="session", autouse=True)
def _migrate_db_at_once():
    """Reset and migrate the disposable test database once per session."""
    if make_url(os.environ["DATABASE_URL"]) != test_url:
        raise RuntimeError("The test database URL changed unexpectedly.")

    with psycopg.connect(_sync_url_for_psycopg()) as conn:
        database_name = conn.execute("SELECT current_database()").fetchone()[0]

        if database_name != TEST_DATABASE_NAME:
            raise RuntimeError("Refusing to reset a database other than db_test.")

        conn.execute("DROP SCHEMA IF EXISTS public CASCADE;")
        conn.execute("CREATE SCHEMA public;")

    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option(
        "sqlalchemy.url",
        _alembic_url().replace("%", "%%"),
    )

    command.upgrade(alembic_cfg, "head")


@pytest_asyncio.fixture
def app():
    """
    Return FastAPI app with DB dependency override so request use db_test
    even if the prod engine was created at import time.
    """
    from src.app.main import app as fastapi_app
    from src.app.core.database import get_db

    # Create a test engine/sessionmakker from the (already overriden) DATABASE_URK
    test_engine = create_async_engine(
        os.environ["DATABASE_URL"], echo=False, future=True
    )
    TestSessionLocal = sessionmaker(
        bind=test_engine, class_=AsyncSession, expire_on_commit=False
    )

    async def override_get_db():
        async with TestSessionLocal() as session:
            yield session

    fastapi_app.dependency_overrides[get_db] = override_get_db
    return fastapi_app


@pytest_asyncio.fixture
async def client(app):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest_asyncio.fixture
async def user_payload():
    random_user = uuid.uuid4().hex[:8]
    return {
        "email": f"test_{random_user}@test.com",
        "username": f"test_user_{random_user}",
        "password": "supersecret",
    }


@pytest_asyncio.fixture
async def register_user(client, user_payload):
    r = await client.post("/auth/register", json=user_payload)
    assert r.status_code == 200, r.text
    return r.json()


@pytest_asyncio.fixture
async def auth_tokens(client, user_payload, register_user):
    r = await client.post(
        "/auth/login",
        json={
            "identifier": user_payload["email"],
            "password": user_payload["password"],
        },
    )
    assert r.status_code == 200, r.text
    data = r.json()
    return {
        "access_token": data["access_token"],
        "refresh_token": data["refresh_token"],
    }


@pytest_asyncio.fixture
async def auth_headers(auth_tokens):
    return {"Authorization": f"Bearer {auth_tokens['access_token']}"}
