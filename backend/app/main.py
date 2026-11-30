from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.controllers.bills import router as bills_router
from app.controllers.bookkeeping import router as bookkeeping_router
from app.controllers.carts import router as carts_router
from app.controllers.auth import router as auth_router
from app.controllers.health import router as health_router
from app.controllers.products import router as products_router
import os

origins = [origin.strip() for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if origin.strip()]


app = FastAPI(
    title="EasyBill API",
    description="Backend API for the EasyBill checkout and shopping list app.",
    version="0.1.0",
)


app.include_router(health_router)
app.include_router(carts_router)
app.include_router(bills_router)
app.include_router(bookkeeping_router)
app.include_router(auth_router)
app.include_router(products_router)
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["Content-Type", "X-CSRF-Token"])
