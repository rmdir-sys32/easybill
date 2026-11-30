import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.entities import LoginSession, Shop, User
from app.security import password_hash
from app.views.auth import Credentials, CustomerSignup, MerchantSignup, UserView

router = APIRouter(prefix="/auth", tags=["auth"])
SESSION_DAYS = max(1, int(os.getenv("SESSION_TTL_DAYS", "7")))


def _cookie(role: str) -> str:
    return "easybill_merchant_session" if role == "merchant" else "easybill_customer_session"


def _csrf_check(request: Request) -> None:
    cookie = request.cookies.get("easybill_csrf", "")
    header = request.headers.get("x-csrf-token", "")
    if not cookie or not header or not hmac.compare_digest(cookie, header):
        raise HTTPException(status_code=403, detail="CSRF token missing or invalid")


def _new_session(user: User, response: Response, db: Session) -> None:
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(
        user_id=user.id,
        role=user.role,
        token_hash=hashlib.sha256(token.encode()).hexdigest(),
        expires_at=datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS),
    ))
    response.set_cookie(
        _cookie(user.role), token, max_age=SESSION_DAYS * 86400, path="/",
        httponly=True, secure=os.getenv("EASYBILL_ENVIRONMENT", "development") != "development",
        samesite="lax",
    )
    other = _cookie("customer" if user.role == "merchant" else "merchant")
    response.delete_cookie(other, path="/", samesite="lax")


def current_user(role: Literal["customer", "merchant"]):
    def dependency(request: Request, db: Session = Depends(get_db)) -> User:
        token = request.cookies.get(_cookie(role))
        if not token:
            raise HTTPException(status_code=401, detail="Sign in required")
        session = db.scalar(select(LoginSession).where(
            LoginSession.token_hash == hashlib.sha256(token.encode()).hexdigest(),
            LoginSession.role == role,
            LoginSession.expires_at > datetime.now(timezone.utc),
        ))
        user = db.get(User, session.user_id) if session else None
        if not user or user.role != role or not user.is_active:
            raise HTTPException(status_code=401, detail="Session expired or invalid")
        return user
    return dependency


def _register(role: str, name: str, email: str, password: str, shop_name: str | None,
              response: Response, db: Session, phone: str = "", upi_id: str = "",
              shop_upi_id: str = "") -> UserView:
    user = User(phone=phone.strip(), upi_id=upi_id, role=role, name=name.strip(),
                email=email.lower(), password_hash=password_hash.hash(password))
    db.add(user)
    try:
        db.flush()
        if shop_name:
            db.add(Shop(owner_id=user.id, name=shop_name.strip(), upi_id=shop_upi_id))
        _new_session(user, response, db)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    return UserView(id=user.id, role=user.role, name=user.name, email=user.email, phone=user.phone, upi_id=user.upi_id)


def _sign_in(role: str, credentials: Credentials, response: Response, db: Session) -> UserView:
    user = db.scalar(select(User).where(User.email == str(credentials.email).lower(), User.role == role))
    if not user or not user.is_active or not password_hash.verify(credentials.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    _new_session(user, response, db)
    db.commit()
    return UserView(id=user.id, role=user.role, name=user.name, email=user.email, phone=user.phone, upi_id=user.upi_id)


@router.get("/csrf")
def csrf_token(response: Response) -> dict[str, str]:
    token = secrets.token_urlsafe(32)
    response.set_cookie("easybill_csrf", token, max_age=3600, path="/", httponly=False,
                        secure=os.getenv("EASYBILL_ENVIRONMENT", "development") != "development", samesite="lax")
    return {"csrf_token": token}


@router.post("/customer/signup", response_model=UserView, status_code=201)
def customer_signup(payload: CustomerSignup, request: Request, response: Response,
                    db: Session = Depends(get_db)) -> UserView:
    _csrf_check(request)
    return _register("customer", payload.name, str(payload.email), payload.password, None,
                     response, db, phone=payload.phone, upi_id=payload.upi_id)


@router.post("/signup", response_model=UserView, status_code=201)
def merchant_signup(payload: MerchantSignup, request: Request, response: Response,
                    db: Session = Depends(get_db)) -> UserView:
    _csrf_check(request)
    return _register("merchant", payload.name, str(payload.email), payload.password,
                     payload.shop_name, response, db, phone=payload.phone, shop_upi_id=payload.upi_id)


@router.post("/customer/signin", response_model=UserView)
def customer_signin(payload: Credentials, request: Request, response: Response,
                    db: Session = Depends(get_db)) -> UserView:
    _csrf_check(request)
    return _sign_in("customer", payload, response, db)


@router.post("/signin", response_model=UserView)
def merchant_signin(payload: Credentials, request: Request, response: Response,
                    db: Session = Depends(get_db)) -> UserView:
    _csrf_check(request)
    return _sign_in("merchant", payload, response, db)


def _sign_out(role: str, request: Request, response: Response, db: Session) -> dict[str, str]:
    _csrf_check(request)
    token = request.cookies.get(_cookie(role))
    if token:
        session = db.scalar(select(LoginSession).where(
            LoginSession.token_hash == hashlib.sha256(token.encode()).hexdigest(),
            LoginSession.role == role,
        ))
        if session:
            db.delete(session)
            db.commit()
    response.delete_cookie(_cookie(role), path="/", samesite="lax")
    return {"status": "signed_out"}


@router.post("/customer/signout")
def customer_signout(request: Request, response: Response, db: Session = Depends(get_db)):
    return _sign_out("customer", request, response, db)


@router.post("/signout")
def merchant_signout(request: Request, response: Response, db: Session = Depends(get_db)):
    return _sign_out("merchant", request, response, db)


@router.get("/customer/me", response_model=UserView)
def customer_me(user: User = Depends(current_user("customer"))) -> UserView:
    return UserView(id=user.id, role=user.role, name=user.name, email=user.email, phone=user.phone, upi_id=user.upi_id)


@router.get("/me", response_model=UserView)
def merchant_me(user: User = Depends(current_user("merchant"))) -> UserView:
    return UserView(id=user.id, role=user.role, name=user.name, email=user.email, phone=user.phone, upi_id=user.upi_id)
