import os

from fastapi import APIRouter

from app.models.database import database_status
from app.views.health import HealthView

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthView)
def health() -> HealthView:
    configured, reachable = database_status()
    return HealthView(
        status="ok" if configured and reachable else "degraded",
        service="easybill-api",
        environment=os.getenv("EASYBILL_ENVIRONMENT", "development"),
        database_configured=configured,
        database_reachable=reachable,
    )
