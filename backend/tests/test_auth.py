import hashlib
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models.entities import LoginSession, Product, Shop, User


def post_with_csrf(client, csrf, path, payload=None):
    return client.post(path, json=payload or {}, headers={"X-CSRF-Token": csrf})


def test_csrf_is_required_for_signup(client, csrf, session_factory):
    payload = {"name": "Ravi", "email": "ravi@example.com", "password": "LongEnough123!", "phone": "9876543210"}
    assert client.post("/auth/customer/signup", json=payload).status_code == 403
    assert post_with_csrf(client, "wrong", "/auth/customer/signup", payload).status_code == 403
    with session_factory() as db:
        assert db.scalar(select(User).where(User.email == payload["email"])) is None


def test_customer_signup_creates_private_role_session(client, csrf, session_factory):
    response = post_with_csrf(client, csrf, "/auth/customer/signup", {
        "name": "Ravi", "email": "Ravi@example.com", "password": "LongEnough123!",
        "phone": "+91 98765-43210",
    })
    assert response.status_code == 201
    assert response.json()["role"] == "customer"
    assert response.json()["phone"] == "+91 98765-43210"
    cookie = response.headers["set-cookie"]
    assert "easybill_customer_session=" in cookie
    assert "httponly" in cookie.lower()
    assert "path=/" in cookie.lower()
    assert client.get("/auth/customer/me").json()["email"] == "ravi@example.com"
    assert client.get("/auth/customer/me").json()["phone"] == "+91 98765-43210"
    assert client.get("/auth/me").status_code == 401
    with session_factory() as db:
        session = db.scalar(select(LoginSession))
        user = db.scalar(select(User).where(User.email == "ravi@example.com"))
        assert user.phone == "+91 98765-43210"
        raw_token = response.cookies["easybill_customer_session"]
        assert session.token_hash == hashlib.sha256(raw_token.encode()).hexdigest()
        assert session.token_hash != raw_token


def test_customer_phone_is_required_and_validated(client, csrf):
    missing = post_with_csrf(client, csrf, "/auth/customer/signup", {
        "name": "Legacy", "email": "legacy-phone@example.com", "password": "LongEnough123!",
    })
    assert missing.status_code == 422

    invalid = post_with_csrf(client, csrf, "/auth/customer/signup", {
        "name": "Invalid", "email": "invalid-phone@example.com", "password": "LongEnough123!",
        "phone": "123",
    })
    assert invalid.status_code == 422


def test_merchant_signup_creates_shop_and_customer_routes_reject_merchant(client, csrf, session_factory):
    response = post_with_csrf(client, csrf, "/auth/signup", {
        "name": "Asha", "shop_name": "Asha Stores", "email": "asha@example.com",
        "phone": "+91 98765-43210",
        "upi_id": "  asha.store@bank  ",
        "password": "LongEnough123!",
    })
    assert response.status_code == 201
    assert response.json()["role"] == "merchant"
    assert client.get("/auth/me").status_code == 200
    assert client.get("/auth/customer/me").status_code == 401
    with session_factory() as db:
        shop = db.scalar(select(Shop).where(Shop.owner_id == response.json()["id"]))
        assert shop.name == "Asha Stores"
        assert shop.upi_id == "asha.store@bank"


def test_role_specific_signin_and_products_authorization(client, csrf, session_factory):
    signup = post_with_csrf(client, csrf, "/auth/signup", {
        "name": "Asha", "shop_name": "Asha Stores", "email": "asha@example.com",
        "phone": "9876543210",
        "password": "LongEnough123!",
    })
    assert signup.status_code == 201
    wrong_role = post_with_csrf(client, csrf, "/auth/customer/signin", {
        "email": "asha@example.com", "password": "LongEnough123!",
    })
    assert wrong_role.status_code == 401
    assert client.get("/products").status_code == 200

    with session_factory() as db:
        shop = db.scalar(select(Shop).where(Shop.owner_id == signup.json()["id"]))
        db.add(Product(shop_id=shop.id, name="Test Rice", unit="kg", price_paise=5000))
        db.commit()
    assert client.get("/products").json() == [{
        "id": 1, "name": "Test Rice", "unit": "kg", "price_paise": 5000, "is_active": True,
    }]


def test_customer_cannot_access_merchant_products(client, csrf):
    signup = post_with_csrf(client, csrf, "/auth/customer/signup", {
        "name": "Ravi", "email": "ravi@example.com", "password": "LongEnough123!", "phone": "9876543210",
    })
    assert signup.status_code == 201
    assert client.get("/products").status_code == 401


def test_duplicate_email_rejected_and_signout_revokes_session(client, csrf):
    payload = {"name": "Ravi", "email": "ravi@example.com", "password": "LongEnough123!", "phone": "9876543210"}
    assert post_with_csrf(client, csrf, "/auth/customer/signup", payload).status_code == 201
    assert post_with_csrf(client, csrf, "/auth/customer/signup", payload).status_code == 409
    assert post_with_csrf(client, csrf, "/auth/customer/signout").status_code == 200
    assert client.get("/auth/customer/me").status_code == 401


def test_expired_session_is_rejected(client, csrf, session_factory):
    signup = post_with_csrf(client, csrf, "/auth/customer/signup", {
        "name": "Ravi", "email": "ravi@example.com", "password": "LongEnough123!", "phone": "9876543210",
    })
    token = signup.cookies["easybill_customer_session"]
    with session_factory() as db:
        session = db.scalar(select(LoginSession).where(LoginSession.token_hash == hashlib.sha256(token.encode()).hexdigest()))
        session.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()
    assert client.get("/auth/customer/me").status_code == 401
