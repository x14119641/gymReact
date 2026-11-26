# GymReact

A mobile application for tracking workouts, monitoring progress and improving training.

The idea is to build an app that not only records workouts but eventually helps users understand their progress and improve their training through AI-assisted recommendations, acting as a personal training coach.

## Architecture

- `mobile/` — React Native, Expo Router, TypeScript, Zustand and Axios.
- `backend/` — FastAPI, SQLAlchemy and Alembic.
- PostgreSQL via Docker.
- `web/` — Planned website, dashboard and data import tools.

## Current features

- User registration and login.
- User authentication and profile management.
- Personalised onboarding based on training goals, experience and preferences.
- Light and dark themes.
- Exercise catalog.
- Freestyle workouts.
- Multiple independent workout sessions.
- Exercise configuration and set logging.
- Workout and exercise completion tracking.
- Resuming and editing previous workouts.

## Development status

The application is under active development.

Authentication and onboarding are connected to the backend. Workout tracking is currently implemented on the mobile side, with workout sessions stored in memory.

## Future plans

- Persistent workout storage.
- Saved workout routines.
- Workout and exercise history.
- Training statistics and personal records.
- User measurements and lifestyle information.
- Workout planning and programming.
- AI-assisted training analysis and recommendations.
- Web dashboard.
- CSV data import and export.

## Quick start

- [Backend](backend/README.md)
- [Mobile](mobile/README.md)