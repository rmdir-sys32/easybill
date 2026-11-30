import secrets
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.controllers.auth import current_user, _csrf_check
from app.models.database import get_db
from app.models.entities import Bill, BillEvent, CreditLedgerEntry, SharedCart, User

router = APIRouter(prefix="/carts", tags=["carts"])

class CartItem(BaseModel):
    id: int = Field(gt=0)
    name: str = Field(min_length=1, max_length=120)
    detail: str = Field(max_length=120)
    price: int = Field(ge=0, le=100000000)
    quantity: int = Field(ge=1, le=99)
    image: str = Field(default="", max_length=1000)

class CartData(BaseModel):
    customerName: str = Field(default="", max_length=100)
    customerPhone: str = Field(default="", max_length=30)
    items: list[CartItem] = Field(max_length=30)
    payment: Literal["upi", "cash", "card", "pay_later"] = "upi"
    allowMerchantEdits: bool = False
    couponApplied: bool = False
    revision: int = Field(default=0, ge=0)

class QuantityChange(BaseModel):
    itemId: int
    change: Literal[-1, 1]
    revision: int

class NewTransaction(BaseModel):
    billId: str = Field(min_length=1, max_length=40)


def current_bill(cart, db):
    return db.scalar(select(Bill).where(Bill.cart_id == cart.id, Bill.cart_generation == cart.generation, Bill.status != "cancelled"))


def require_draft(cart, db):
    if current_bill(cart, db) is not None:
        raise HTTPException(409, "This transaction is finalized. Start a new transaction after payment to edit a new cart.")


def view(cart, db):
    data = dict(cart.data)
    owner = db.get(User, cart.customer_id)
    data["customerName"] = owner.name
    data["customerPhone"] = owner.phone
    bill = current_bill(cart, db)
    lifecycle = "draft" if bill is None else "paid" if bill.status == "merchant_confirmed" else "awaiting_payment"
    if bill:
        data["allowMerchantEdits"] = False
    subtotal = sum(i["price"] * i["quantity"] for i in data["items"])
    return {**data, "id": str(cart.id), "token": cart.token, "revision": cart.revision, "generation": cart.generation, "lifecycle": lifecycle, "billId": bill.id if bill else None, "total": max(0, subtotal - (min(2000, subtotal) if data.get("couponApplied") else 0))}

@router.get("/mine")
def mine(user: User = Depends(current_user("customer")), db: Session = Depends(get_db)):
    cart = db.scalar(select(SharedCart).where(SharedCart.customer_id == user.id))
    return view(cart, db) if cart else None

@router.put("/mine")
def save(payload: CartData, request: Request, user: User = Depends(current_user("customer")), db: Session = Depends(get_db)):
    _csrf_check(request)
    cart = db.scalar(select(SharedCart).where(SharedCart.customer_id == user.id).with_for_update())
    if cart:
        require_draft(cart, db)
    if cart and cart.revision != payload.revision:
        raise HTTPException(409, "Cart changed. Refresh to load the latest cart before editing.")
    data = payload.model_dump(exclude={"revision", "customerName", "customerPhone"})
    if cart:
        cart.data = data
        cart.revision += 1
    else:
        cart = SharedCart(customer_id=user.id, token=secrets.token_urlsafe(32), data=data, revision=1)
        db.add(cart)
    db.commit()
    db.refresh(cart)
    return view(cart, db)

@router.get("/shared/{token}")
def shared(token: str, user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    cart = db.scalar(select(SharedCart).where(SharedCart.token == token))
    if not cart:
        raise HTTPException(404, "Cart not found")
    return view(cart, db)

@router.patch("/shared/{token}/quantity")
def quantity(token: str, payload: QuantityChange, request: Request, user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    _csrf_check(request)
    cart = db.scalar(select(SharedCart).where(SharedCart.token == token).with_for_update())
    if not cart:
        raise HTTPException(404, "Cart not found")
    require_draft(cart, db)
    if not cart.data.get("allowMerchantEdits"):
        raise HTTPException(403, "Customer has not allowed edits")
    if cart.revision != payload.revision:
        raise HTTPException(409, "Cart changed. Try again with the latest cart.")
    data = dict(cart.data)
    items = [dict(i) for i in data["items"]]
    item = next((i for i in items if i["id"] == payload.itemId), None)
    if not item:
        raise HTTPException(404, "Item not found")
    item["quantity"] = min(99, item["quantity"] + payload.change)
    data["items"] = [i for i in items if i["quantity"] > 0]
    cart.data = data
    cart.revision += 1
    db.commit()
    db.refresh(cart)
    return view(cart, db)


@router.post("/mine/new-transaction")
def new_transaction(payload: NewTransaction, request: Request,
                    user: User = Depends(current_user("customer")), db: Session = Depends(get_db)):
    _csrf_check(request)
    cart = db.scalar(select(SharedCart).where(SharedCart.customer_id == user.id).with_for_update())
    if cart is None:
        raise HTTPException(404, "Cart not found")
    bill = db.scalar(select(Bill).where(Bill.id == payload.billId, Bill.customer_id == user.id, Bill.cart_id == cart.id))
    if bill is None:
        raise HTTPException(404, "Bill not found")
    if bill.status != "merchant_confirmed":
        raise HTTPException(409, "Payment must be confirmed before starting a new transaction")
    if bill.cart_generation < cart.generation:
        return view(cart, db)
    if bill.cart_generation != cart.generation:
        raise HTTPException(409, "Bill does not match the current transaction")
    cart.generation += 1
    cart.revision += 1
    cart.data = {"items": [], "payment": "upi", "allowMerchantEdits": False, "couponApplied": False}
    db.add(BillEvent(bill_id=bill.id, actor_id=user.id, kind="new_transaction_started",
                     details={"generation": cart.generation}))
    db.commit()
    db.refresh(cart)
    return view(cart, db)


@router.post("/mine/reopen-transaction")
def reopen_transaction(payload: NewTransaction, request: Request,
                       user: User = Depends(current_user("customer")), db: Session = Depends(get_db)):
    """Cancel an unpaid finalized bill and return its cart to editable draft state."""
    _csrf_check(request)
    cart = db.scalar(select(SharedCart).where(SharedCart.customer_id == user.id).with_for_update())
    if cart is None:
        raise HTTPException(404, "Cart not found")
    bill = db.scalar(select(Bill).where(Bill.id == payload.billId, Bill.customer_id == user.id, Bill.cart_id == cart.id).with_for_update())
    if bill is None or bill.cart_generation != cart.generation:
        raise HTTPException(404, "Bill not found for the current transaction")
    if bill.status == "merchant_confirmed":
        raise HTTPException(409, "Payment is already confirmed; this cart can no longer be edited")
    if bill.status == "cancelled":
        return view(cart, db)
    if bill.payment_method == "pay_later":
        repaid = db.scalar(select(func.coalesce(func.sum(CreditLedgerEntry.amount_paise), 0)).where(
            CreditLedgerEntry.bill_id == bill.id,
            CreditLedgerEntry.entry_type == "repayment",
        )) or 0
        if repaid:
            raise HTTPException(409, "This credit bill already has a repayment and cannot be cancelled")
        total = int(bill.snapshot["total"])
        if total:
            db.add(CreditLedgerEntry(
                shop_id=bill.shop_id,
                customer_id=bill.customer_id,
                bill_id=bill.id,
                actor_id=user.id,
                entry_type="reversal",
                amount_paise=total,
                idempotency_key=f"credit-reversal:{bill.id}",
                note="Credit bill cancelled before repayment",
            ))
    bill.status = "cancelled"
    cart.generation += 1
    cart.revision += 1
    db.add(BillEvent(bill_id=bill.id, actor_id=user.id, kind="customer_reopened_cart",
                     details={"generation": cart.generation}))
    db.commit()
    db.refresh(cart)
    return view(cart, db)
