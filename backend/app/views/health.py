from pydantic import BaseModel


class HealthView(BaseModel):
    status: str
    service: str
    environment: str
    database_configured: bool
    database_reachable: bool
