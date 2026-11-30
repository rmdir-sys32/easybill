from __future__ import annotations

from typing import Any


PASSWORD = "PaymentsTest123!"


def signup(client, role: str, email: str, name: str, phone: str = "9876543210") -> tuple[int, str]:
    csrf = client.get("/auth/csrf").json()["csrf_token"]
    payload: dict[str, Any] = {"name": name, "email": email, "password": PASSWORD, "phone": phone}
    path = "/auth/customer/signup" if role == "customer" else "/auth/signup"
    if role == "merchant":
        payload["shop_name"] = f"{name}'s Shop"
    response = client.post(path, json=payload, headers={"X-CSRF-Token": csrf})
    assert response.status_code == 201
    cookie = "easybill_customer_session" if role == "customer" else "easybill_merchant_session"
    return response.json()["id"], response.cookies[cookie]


def use_session(client, role: str, session_token: str) -> str:
    client.cookies.clear()
    cookie = "easybill_customer_session" if role == "customer" else "easybill_merchant_session"
    client.cookies.set(cookie, session_token)
    return client.get("/auth/csrf").json()["csrf_token"]


def cart_payload(revision: int = 0, *, payment: str = "upi", allow_edits: bool = True, quantity: int = 2):
    return {
        "customerName": "Forged Cart Name",
        "customerPhone": "0000000000",
        "items": [{"id": 42, "name": "Test Rice", "detail": "1 kilogram", "price": 5000, "quantity": quantity}],
        "payment": payment,
        "allowMerchantEdits": allow_edits,
        "couponApplied": True,
        "revision": revision,
    }


def create_cart(client, customer_session: str, **overrides):
    csrf = use_session(client, "customer", customer_session)
    response = client.put("/carts/mine", json=cart_payload(**overrides), headers={"X-CSRF-Token": csrf})
    assert response.status_code == 200
    return response.json()


def test_merchant_settings_are_private_validated_and_require_csrf(client):
    _, merchant_session = signup(client, "merchant", "upi-owner@example.com", "Merchant One")
    other_id, other_session = signup(client, "merchant", "upi-other@example.com", "Merchant Two")
    csrf = use_session(client, "merchant", merchant_session)

    assert client.get("/merchant/settings").json() == {"upi_id": "", "shopName": "Merchant One's Shop"}
    assert client.put("/merchant/settings", json={"upi_id": "first@bank"}).status_code == 403
    saved = client.put("/merchant/settings", json={"upi_id": "shop.pay@bank"}, headers={"X-CSRF-Token": csrf})
    assert saved.status_code == 200
    assert saved.json() == {"upi_id": "shop.pay@bank", "shopName": "Merchant One's Shop"}
    assert client.put("/merchant/settings", json={"upi_id": "not-an-upi"}, headers={"X-CSRF-Token": csrf}).status_code == 422

    use_session(client, "merchant", other_session)
    assert client.get("/merchant/settings").json() == {"upi_id": "", "shopName": "Merchant Two's Shop"}
    use_session(client, "customer", signup(client, "customer", "settings-customer@example.com", "Customer")[1])
    assert client.get("/merchant/settings").status_code == 401
    assert other_id > 0


def test_finalize_snapshots_owner_and_prices_and_rejects_cart_changes(client, session_factory):
    customer_id, customer_session = signup(client, "customer", "bill-owner@example.com", "Account Owner", "9876543210")
    _, merchant_session = signup(client, "merchant", "bill-shop@example.com", "Bill Shop", "919876543210")
    settings_csrf = use_session(client, "merchant", merchant_session)
    assert client.put("/merchant/settings", json={"upi_id": "owner@bank"}, headers={"X-CSRF-Token": settings_csrf}).status_code == 200
    cart = create_cart(client, customer_session)

    merchant_csrf = use_session(client, "merchant", merchant_session)
    first = client.post("/bills/finalize", json={"token": cart["token"], "revision": cart["revision"]}, headers={"X-CSRF-Token": merchant_csrf})
    assert first.status_code == 200
    bill = first.json()
    bill_id = bill["id"]
    assert bill["status"] == "unpaid"
    assert bill["customerName"] == "Account Owner"
    assert bill["customerPhone"] == "9876543210"
    assert bill["shopName"] == "Bill Shop's Shop"
    assert bill["shopPhone"] == "919876543210"
    assert bill["upiId"] == "owner@bank"
    assert bill["paymentMethod"] == "upi"
    assert bill["subtotal"] == 10000
    assert bill["discount"] == 2000
    assert bill["total"] == 8000
    assert bill["cartRevision"] == cart["revision"]

    customer_csrf = use_session(client, "customer", customer_session)
    changed_cart = client.put(
        "/carts/mine",
        json=cart_payload(revision=cart["revision"], quantity=4, payment="cash"),
        headers={"X-CSRF-Token": customer_csrf},
    )
    assert changed_cart.status_code == 409
    locked_cart = client.get("/carts/mine").json()
    assert locked_cart["lifecycle"] == "awaiting_payment"
    assert locked_cart["items"] == cart["items"]
    duplicate = client.post("/bills/finalize", json={"token": cart["token"], "revision": cart["revision"]}, headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)})
    assert duplicate.status_code == 200
    assert duplicate.json()["id"] == bill_id
    assert duplicate.json()["items"] == bill["items"]
    assert duplicate.json()["total"] == bill["total"]
    assert duplicate.json()["paymentMethod"] == bill["paymentMethod"]
    assert duplicate.json()["customerName"] == "Account Owner"

    with session_factory() as db:
        from app.models.entities import Bill
        persisted = db.get(Bill, bill_id)
        assert persisted.customer_id == customer_id
        assert persisted.snapshot["items"] == bill["items"]
        assert persisted.snapshot["total"] == 8000


def test_stale_empty_and_missing_cart_finalize_errors_and_wrong_role(client):
    _, customer_session = signup(client, "customer", "stale-bill@example.com", "Stale Customer")
    _, merchant_session = signup(client, "merchant", "stale-shop@example.com", "Stale Shop")
    cart = create_cart(client, customer_session)
    merchant_csrf = use_session(client, "merchant", merchant_session)
    assert client.post("/bills/finalize", json={"token": "missing-token-123456789012", "revision": 1}, headers={"X-CSRF-Token": merchant_csrf}).status_code == 404
    assert client.post("/bills/finalize", json={"token": cart["token"], "revision": cart["revision"]}).status_code == 403

    updated = client.put(
        "/carts/mine",
        json=cart_payload(revision=cart["revision"], quantity=3),
        headers={"X-CSRF-Token": use_session(client, "customer", customer_session)},
    ).json()
    merchant_csrf = use_session(client, "merchant", merchant_session)
    stale = client.post("/bills/finalize", json={"token": updated["token"], "revision": cart["revision"]}, headers={"X-CSRF-Token": merchant_csrf})
    assert stale.status_code == 409
    empty = client.put(
        "/carts/mine",
        json={**cart_payload(revision=updated["revision"]), "items": []},
        headers={"X-CSRF-Token": use_session(client, "customer", customer_session)},
    ).json()
    empty_result = client.post("/bills/finalize", json={"token": empty["token"], "revision": empty["revision"]}, headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)})
    assert empty_result.status_code == 409


def test_customer_method_choice_and_merchant_confirmation_are_owned_idempotent_and_final(client):
    _, customer_session = signup(client, "customer", "paid-customer@example.com", "Paid Customer", "9111111111")
    _, merchant_session = signup(client, "merchant", "paid-shop@example.com", "Paid Shop")
    merchant_csrf = use_session(client, "merchant", merchant_session)
    client.put("/merchant/settings", json={"upi_id": "paid@bank"}, headers={"X-CSRF-Token": merchant_csrf})
    cart = create_cart(client, customer_session)
    bill = client.post("/bills/finalize", json={"token": cart["token"], "revision": cart["revision"]}, headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)}).json()
    path = f"/bills/{bill['id']}"

    merchant_csrf = use_session(client, "merchant", merchant_session)
    assert client.post(f"{path}/confirm-payment", json={"method": "upi"}, headers={"X-CSRF-Token": merchant_csrf}).status_code == 409

    customer_csrf = use_session(client, "customer", customer_session)
    assert client.get("/bills").status_code == 200
    assert client.patch(f"{path}/payment-method", json={"method": "cash"}).status_code == 403
    chosen = client.patch(f"{path}/payment-method", json={"method": "cash"}, headers={"X-CSRF-Token": customer_csrf})
    assert chosen.status_code == 200
    assert chosen.json()["paymentMethod"] == "cash"
    assert client.post(f"{path}/confirm-payment", json={"method": "cash"}, headers={"X-CSRF-Token": customer_csrf}).status_code == 401

    merchant_csrf = use_session(client, "merchant", merchant_session)
    assert client.post(f"{path}/confirm-payment", json={"method": "cash"}).status_code == 403
    mismatch = client.post(f"{path}/confirm-payment", json={"method": "upi"}, headers={"X-CSRF-Token": merchant_csrf})
    assert mismatch.status_code == 409
    confirmed = client.post(f"{path}/confirm-payment", json={"method": "cash"}, headers={"X-CSRF-Token": merchant_csrf})
    assert confirmed.status_code == 200
    result = confirmed.json()
    assert result["status"] == "merchant_confirmed"
    assert result["confirmedBy"] is not None
    assert result["confirmedAt"] is not None
    duplicate = client.post(f"{path}/confirm-payment", json={"method": "cash"}, headers={"X-CSRF-Token": merchant_csrf})
    assert duplicate.status_code == 200
    assert duplicate.json()["confirmedAt"] == result["confirmedAt"]
    assert client.post(f"{path}/confirm-payment", json={"method": "upi"}, headers={"X-CSRF-Token": merchant_csrf}).status_code == 409

    assert client.patch(f"{path}/payment-method", json={"method": "upi"}, headers={"X-CSRF-Token": use_session(client, "customer", customer_session)}).status_code == 409
    customer_bills = client.get("/bills").json()
    assert [entry["id"] for entry in customer_bills] == [bill["id"]]
    assert customer_bills[0]["status"] == "merchant_confirmed"


def test_customer_cannot_access_other_bills_and_upi_requires_snapshot_setup(client):
    _, customer_session = signup(client, "customer", "upi-unconfigured@example.com", "No UPI Customer")
    _, merchant_session = signup(client, "merchant", "upi-unconfigured-shop@example.com", "No UPI Shop")
    cart = create_cart(client, customer_session, payment="cash")
    bill = client.post("/bills/finalize", json={"token": cart["token"], "revision": cart["revision"]}, headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)}).json()
    assert bill["paymentMethod"] == "cash"
    assert bill["upiId"] == ""
    assert client.patch(f"/bills/{bill['id']}/payment-method", json={"method": "upi"}, headers={"X-CSRF-Token": use_session(client, "customer", customer_session)}).status_code == 409

    _, other_customer = signup(client, "customer", "other-bill-customer@example.com", "Other Customer")
    assert client.get(f"/bills/{bill['id']}").status_code == 404
    assert client.get("/bills").json() == []
    assert other_customer


def test_customer_can_cancel_unpaid_bill_and_cannot_reopen_after_payment(client):
    _, customer_session = signup(client, "customer", "cancel-customer@example.com", "Cancel Customer", "9888888888")
    _, merchant_session = signup(client, "merchant", "cancel-shop@example.com", "Cancel Shop")
    cart = create_cart(client, customer_session, payment="cash", allow_edits=True, quantity=3)
    bill = client.post(
        "/bills/finalize",
        json={"token": cart["token"], "revision": cart["revision"]},
        headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)},
    ).json()
    reopen_path = "/carts/mine/reopen-transaction"
    payload = {"billId": bill["id"]}

    use_session(client, "customer", customer_session)
    assert client.post(reopen_path, json=payload).status_code == 403
    assert client.post(reopen_path, json=payload, headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)}).status_code == 401

    _, other_customer_session = signup(client, "customer", "cancel-other@example.com", "Other Customer")
    assert client.post(reopen_path, json=payload, headers={"X-CSRF-Token": use_session(client, "customer", other_customer_session)}).status_code == 404

    reopened = client.post(
        reopen_path,
        json=payload,
        headers={"X-CSRF-Token": use_session(client, "customer", customer_session)},
    )
    assert reopened.status_code == 200
    draft = reopened.json()
    assert draft["id"] == cart["id"]
    assert draft["token"] == cart["token"]
    assert draft["generation"] == cart["generation"] + 1
    assert draft["revision"] > cart["revision"]
    assert draft["lifecycle"] == "draft"
    assert draft["billId"] is None
    assert draft["items"] == cart["items"]
    assert draft["payment"] == cart["payment"]
    assert draft["couponApplied"] == cart["couponApplied"]
    assert draft["allowMerchantEdits"] is True
    assert client.get(f"/bills/{bill['id']}").json()["status"] == "cancelled"
    assert client.get("/bills").json() == []

    second_bill = client.post(
        "/bills/finalize",
        json={"token": draft["token"], "revision": draft["revision"]},
        headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)},
    ).json()
    assert second_bill["cartGeneration"] == draft["generation"]
    confirmed = client.post(
        f"/bills/{second_bill['id']}/confirm-payment",
        json={"method": second_bill["paymentMethod"]},
        headers={"X-CSRF-Token": use_session(client, "merchant", merchant_session)},
    )
    assert confirmed.status_code == 200
    rejected = client.post(
        reopen_path,
        json={"billId": second_bill["id"]},
        headers={"X-CSRF-Token": use_session(client, "customer", customer_session)},
    )
    assert rejected.status_code == 409
    current = client.get("/carts/mine").json()
    assert current["generation"] == draft["generation"]
    assert current["lifecycle"] == "paid"
    assert current["items"] == draft["items"]
