def signup(client, role: str, email: str, name: str | None = None, phone: str | None = "9876543210"):
    csrf = client.get("/auth/csrf").json()["csrf_token"]
    path = "/auth/customer/signup" if role == "customer" else "/auth/signup"
    payload = {"name": name or role.title(), "email": email, "password": "LongEnough123!"}
    if phone is not None:
        payload["phone"] = phone
    if role == "merchant":
        payload["shop_name"] = "Test Shop"
    return client.post(path, json=payload, headers={"X-CSRF-Token": csrf})


def save_payload(**overrides):
    data = {
        "customerName": "Ravi",
        "customerPhone": "9876543210",
        "items": [{"id": 3, "name": "Bread", "detail": "400 grams", "price": 4800, "quantity": 2}],
        "payment": "upi",
        "allowMerchantEdits": False,
        "couponApplied": False,
        "revision": 0,
    }
    return {**data, **overrides}


def test_customer_cart_is_owned_persistent_and_token_stays_stable(client):
    assert client.get("/carts/mine").status_code == 401
    assert signup(client, "customer", "cart-customer@example.com").status_code == 201
    assert client.get("/carts/mine").json() is None

    csrf = client.get("/auth/csrf").json()["csrf_token"]
    first = client.put("/carts/mine", json=save_payload(), headers={"X-CSRF-Token": csrf})
    assert first.status_code == 200
    first_cart = first.json()
    assert first_cart["revision"] == 1
    assert first_cart["total"] == 9600

    updated_data = save_payload(
        customerName="Ravi Kumar",
        payment="cash",
        allowMerchantEdits=True,
        revision=first_cart["revision"],
        items=[{"id": 3, "name": "Bread", "detail": "400 grams", "price": 4800, "quantity": 3}],
    )
    second = client.put("/carts/mine", json=updated_data, headers={"X-CSRF-Token": csrf})
    assert second.status_code == 200
    assert second.json()["token"] == first_cart["token"]
    assert second.json()["revision"] == 2
    assert second.json()["total"] == 14400
    assert client.get("/carts/mine").json() == second.json()


def test_merchant_shared_cart_access_and_edit_permission_revision_and_csrf(client):
    assert signup(client, "customer", "shared-owner@example.com").status_code == 201
    csrf = client.get("/auth/csrf").json()["csrf_token"]
    created = client.put(
        "/carts/mine",
        json=save_payload(allowMerchantEdits=False),
        headers={"X-CSRF-Token": csrf},
    ).json()
    token = created["token"]

    client.post("/auth/customer/signout", headers={"X-CSRF-Token": csrf})
    assert signup(client, "merchant", "cart-merchant@example.com").status_code == 201
    assert client.get(f"/carts/shared/{token}").json()["customerName"] == "Customer"
    assert client.patch(
        f"/carts/shared/{token}/quantity",
        json={"itemId": 3, "change": 1, "revision": created["revision"]},
        headers={"X-CSRF-Token": client.get("/auth/csrf").json()["csrf_token"]},
    ).status_code == 403

    client.post("/auth/signout", headers={"X-CSRF-Token": client.get("/auth/csrf").json()["csrf_token"]})
    assert signup(client, "customer", "shared-owner-2@example.com").status_code == 201
    csrf = client.get("/auth/csrf").json()["csrf_token"]
    editable = client.put(
        "/carts/mine",
        json=save_payload(allowMerchantEdits=True),
        headers={"X-CSRF-Token": csrf},
    ).json()
    client.post("/auth/customer/signout", headers={"X-CSRF-Token": csrf})
    assert signup(client, "merchant", "cart-merchant-2@example.com").status_code == 201

    patch_path = f"/carts/shared/{editable['token']}/quantity"
    patch_body = {"itemId": 3, "change": 1, "revision": editable["revision"]}
    assert client.patch(patch_path, json=patch_body).status_code == 403
    merchant_csrf = client.get("/auth/csrf").json()["csrf_token"]
    assert client.patch(patch_path, json=patch_body, headers={"X-CSRF-Token": "wrong"}).status_code == 403
    updated = client.patch(patch_path, json=patch_body, headers={"X-CSRF-Token": merchant_csrf})
    assert updated.status_code == 200
    assert updated.json()["items"][0]["quantity"] == 3
    assert updated.json()["revision"] == editable["revision"] + 1
    stale = client.patch(patch_path, json=patch_body, headers={"X-CSRF-Token": merchant_csrf})
    assert stale.status_code == 409


def test_cart_endpoints_require_matching_roles_and_reject_unknown_tokens(client):
    assert signup(client, "merchant", "role-merchant@example.com").status_code == 201
    assert client.get("/carts/mine").status_code == 401
    assert client.put("/carts/mine", json=save_payload()).status_code == 401
    assert client.get("/carts/shared/unknown-token").status_code == 404
    assert client.post("/auth/signout", headers={"X-CSRF-Token": client.get("/auth/csrf").json()["csrf_token"]}).status_code == 200

    assert signup(client, "customer", "role-customer@example.com").status_code == 201
    assert client.get("/carts/shared/unknown-token").status_code == 401
    assert client.patch(
        "/carts/shared/unknown-token/quantity",
        json={"itemId": 3, "change": 1, "revision": 1},
        headers={"X-CSRF-Token": client.get("/auth/csrf").json()["csrf_token"]},
    ).status_code == 401


def test_stale_customer_save_is_rejected_without_overwriting_latest_revision(client):
    assert signup(client, "customer", "revision-customer@example.com").status_code == 201
    csrf = client.get("/auth/csrf").json()["csrf_token"]
    current = client.put("/carts/mine", json=save_payload(), headers={"X-CSRF-Token": csrf}).json()
    newer = save_payload(payment="cash", revision=current["revision"])
    assert client.put("/carts/mine", json=newer, headers={"X-CSRF-Token": csrf}).status_code == 200
    stale = client.put("/carts/mine", json=save_payload(customerName="Stale", revision=current["revision"]), headers={"X-CSRF-Token": csrf})
    assert stale.status_code == 409
    latest = client.get("/carts/mine").json()
    assert latest["payment"] == "cash"
    assert latest["customerName"] == "Customer"


def test_cart_identity_is_account_owned_anti_spoofed_and_refreshed_on_every_read(client, session_factory):
    from app.models.entities import SharedCart, User

    signup(client, "customer", "identity@example.com", name="Account Owner", phone="9876543210")
    csrf = client.get("/auth/csrf").json()["csrf_token"]
    payload = save_payload(customerName="Forged Name", customerPhone="1111111111")
    created = client.put("/carts/mine", json=payload, headers={"X-CSRF-Token": csrf})
    assert created.status_code == 200
    assert created.json()["customerName"] == "Account Owner"
    assert created.json()["customerPhone"] == "9876543210"

    with session_factory() as db:
        cart = db.query(SharedCart).one()
        owner = db.query(User).filter_by(email="identity@example.com").one()
        assert "customerName" not in cart.data
        assert "customerPhone" not in cart.data
        # Simulate a legacy snapshot containing untrusted identity fields.
        legacy_data = dict(cart.data)
        legacy_data["customerName"] = "Legacy Forgery"
        legacy_data["customerPhone"] = "0000000000"
        cart.data = legacy_data
        owner.name = "Updated Account Name"
        owner.phone = "+1 555 010 1234"
        db.commit()

    own_view = client.get("/carts/mine").json()
    assert own_view["customerName"] == "Updated Account Name"
    assert own_view["customerPhone"] == "+1 555 010 1234"

    client.post("/auth/customer/signout", headers={"X-CSRF-Token": csrf})
    assert signup(client, "merchant", "identity-merchant@example.com").status_code == 201
    shared_view = client.get(f"/carts/shared/{created.json()['token']}").json()
    assert shared_view["customerName"] == "Updated Account Name"
    assert shared_view["customerPhone"] == "+1 555 010 1234"
