"""FastAPI application entry point."""

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.routers import dashboard, leaders, ml, players, seasons, teams


def create_app(app_settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    active_settings = app_settings or get_settings()
    is_production = active_settings.environment.strip().lower() == "production"

    application = FastAPI(
        title=active_settings.app_name,
        description="Educational NFL historical performance analytics API (2015-2026).",
        version="0.1.0",
        docs_url=None if is_production else "/docs",
        redoc_url=None if is_production else "/redoc",
        openapi_url=None if is_production else "/openapi.json",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(dashboard.router, prefix="/api")
    application.include_router(players.router, prefix="/api")
    application.include_router(teams.router, prefix="/api")
    application.include_router(seasons.router, prefix="/api")
    application.include_router(leaders.router, prefix="/api")
    application.include_router(ml.router, prefix="/api")

    @application.get("/api/health", tags=["Health"])
    def health_check(db: Session = Depends(get_db)):
        """Return service and database connectivity health status."""
        try:
            db.execute(text("SELECT 1"))
        except Exception:
            return JSONResponse(
                status_code=503,
                content={
                    "status": "error",
                    "database": "unreachable",
                    "app": active_settings.app_name,
                    "environment": active_settings.environment,
                },
            )
        return {
            "status": "ok",
            "database": "ok",
            "app": active_settings.app_name,
            "environment": active_settings.environment,
        }

    return application


settings = get_settings()
app = create_app(settings)
