# Backend

FastAPI + SQLAlchemy + Alembic + PostgreSQL + Docker + Poetry

## Environment (.env)

```env
DATABASE_URL=

POSTGRES_USER=
POSTGRES_PASSWORD=
POSTGRES_DB=
POSTGRES_PORT=5432

JWT_SECRET=
JWT_ALG=
ACCESS_TOKEN_EXPIRE_SECONDS=
REFRESH_TOKEN_EXPIRE_SECONDS=
```

Note: Docker environment variables are currently stored in the main backend `.env`.

## Run backend

```bash
# Install dependencies
poetry install

# Run backend
PYTHONPATH=src uvicorn app.main:app --reload

# Run with Poetry
PYTHONPATH=src poetry run uvicorn app.main:app --reload
```

## API documentation

- Swagger: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## Database migrations

Every time a database model is added or modified:

```bash
# Generate migration
PYTHONPATH=src alembic revision --autogenerate -m "describe your change"

# Apply migrations
PYTHONPATH=src alembic upgrade head

# Show current revision
PYTHONPATH=src alembic current

# Show migration history
PYTHONPATH=src alembic history

# Rollback last migration
PYTHONPATH=src alembic downgrade -1
```

Review generated migrations before applying them.

## PostgreSQL (Docker)

PostgreSQL runs in Docker to avoid compatibility issues after Arch Linux updates.

```bash
# Start in background
docker compose up -d

# Start in foreground
docker compose up

# Check container status
docker compose ps

# Stop containers (keeps data volume)
docker compose down

# Connect to PostgreSQL
docker exec -it app-postgres psql -U username -d db_dev

# Execute query
docker exec -it app-postgres psql -U username -d db_dev -c "YOUR QUERY HERE"

# Connect from host
psql "postgresql://username:pwd@127.0.0.1:5432/db_dev"

# Example query
psql "postgresql://username:pwd@127.0.0.1:5432/db_dev" -c "SELECT count(*) FROM users;"

# Check logs
docker logs --tail 80 app-postgres
```

The backend connects to PostgreSQL through `127.0.0.1` when running outside Docker.

## Docker troubleshooting (Arch Linux)

```bash
# Check running kernel
uname -r

# Check installed kernel modules
ls /usr/lib/modules/

# Check Docker status
systemctl status docker

# Restart Docker
sudo systemctl restart docker
```

If the running kernel does not match the installed kernel modules after an update, reboot before troubleshooting Docker further.