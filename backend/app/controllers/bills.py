"""Finalize immutable bills and record merchant-reported receipt of payments."""
import copy
import secrets
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.controllers.auth import _csrf_check, current_user
from app.models.database import get_db
from app.models.entities import Bill, BillEvent, CreditLedgerEntry, SharedCart, Shop, User
from app.views.payments import UpiId

router = APIRouter(tags=["bills"])


class MerchantSettings(BaseModel):
    upi_id: UpiId = ""


class FinalizeBill(BaseModel):
    token: str = Field(min_length=20, max_length=64)
    revision: int = Field(ge=1)


class PaymentMethod(BaseModel):
    method: Literal["cash", "upi", "pay_later"]


class ReceiptMethod(BaseModel):
    method: Literal["cash", "upi"]


def merchant_shop(user: User, db: Session) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
    if shop is None:
        raise HTTPException(404, "Merchant shop not found")
    return shop


def bill_view(bill: Bill, db: Session) -> dict:
    snapshot = copy.deepcopy(bill.snapshot)
    shop = db.get(Shop, bill.shop_id)
    merchant = db.get(User, shop.owner_id) if shop else None
    if not snapshot.get("shopPhone"):
        snapshot["shopPhone"] = merchant.phone if merchant else ""
    total = int(snapshot["total"])
    if bill.payment_method == "pay_later":
        paid = db.scalar(select(func.coalesce(func.sum(CreditLedgerEntry.amount_paise), 0)).where(
            CreditLedgerEntry.bill_id == bill.id,
            CreditLedgerEntry.entry_type == "repayment",
        )) or 0
    else:
        paid = total if bill.status == "merchant_confirmed" else 0
    return {
        **snapshot,
        "merchantName": snapshot.get("merchantName") or (merchant.name if merchant else "Shopkeeper"),
        "id": bill.id,
        "cartId": str(bill.cart_id),
        "cartRevision": bill.cart_revision,
        "cartGeneration": bill.cart_generation,
        "paymentMethod": bill.payment_method,
        "status": bill.status,
        "paidAmount": int(paid),
        "remainingBalance": 0 if bill.status == "cancelled" else max(0, total - int(paid)),
        "confirmedAt": bill.confirmed_at.isoformat() if bill.confirmed_at else None,
        "confirmedBy": bill.confirmed_by,
        "createdAt": bill.created_at.isoformat() if bill.created_at else None,
    }


def owned_bill(bill_id: str, user: User, db: Session, lock: bool = False) -> Bill:
    query = select(Bill).where(Bill.id == bill_id)
    if user.role == "customer":
        query = query.where(Bill.customer_id == user.id)
    else:
        query = query.where(Bill.shop_id == merchant_shop(user, db).id)
    if lock:
        query = query.execution_options(populate_existing=True).with_for_update()
    bill = db.scalar(query)
    if bill is None:
        raise HTTPException(404, "Bill not found")
    return bill


def bill_user(request: Request, db: Session = Depends(get_db)) -> User:
    role = "merchant" if request.cookies.get("easybill_merchant_session") else "customer"
    return current_user(role)(request, db)


@router.get("/merchant/settings")
def get_settings(user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    shop = merchant_shop(user, db)
    return {"upi_id": shop.upi_id, "shopName": shop.name}


@router.put("/merchant/settings")
def put_settings(payload: MerchantSettings, request: Request,
                 user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    _csrf_check(request)
    shop = merchant_shop(user, db)
    shop.upi_id = payload.upi_id
    db.commit()
    return {"upi_id": shop.upi_id, "shopName": shop.name}


@router.get("/bills")
def list_bills(user: User = Depends(bill_user), db: Session = Depends(get_db)):
    query = select(Bill).where(Bill.status != "cancelled")
    if user.role == "customer":
        query = query.where(Bill.customer_id == user.id)
    else:
        query = query.where(Bill.shop_id == merchant_shop(user, db).id)
    return [bill_view(bill, db) for bill in db.scalars(query.order_by(Bill.created_at.desc(), Bill.id.desc()))]


@router.get("/bills/{bill_id}")
def get_bill(bill_id: str, user: User = Depends(bill_user), db: Session = Depends(get_db)):
    return bill_view(owned_bill(bill_id, user, db), db)


@router.post("/bills/finalize")
def finalize(payload: FinalizeBill, request: Request,
             user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    _csrf_check(request)
    shop = merchant_shop(user, db)
    cart = db.scalar(select(SharedCart).where(SharedCart.token == payload.token).with_for_update())
    if cart is None:
        raise HTTPException(404, "Cart not found")
    existing_query = select(Bill).where(Bill.cart_id == cart.id, Bill.cart_generation == cart.generation)
    existing = db.scalar(existing_query)
    if existing:
        if existing.shop_id != shop.id:
            raise HTTPException(409, "This transaction has already been finalized by another merchant")
        return bill_view(existing, db)
    if cart.revision != payload.revision:
        raise HTTPException(409, "Cart changed. Review the latest list before finalizing.")
    items = copy.deepcopy(cart.data.get("items", []))
    if not items:
        raise HTTPException(409, "Cannot finalize an empty cart")
    subtotal = sum(item["price"] * item["quantity"] for item in items)
    discount = min(2000, subtotal) if cart.data.get("couponApplied") else 0
    customer = db.get(User, cart.customer_id)
    method = cart.data.get("payment")
    payment_method = "pay_later" if method == "pay_later" else "upi" if method == "upi" and shop.upi_id else "cash"
    if payment_method == "pay_later" and subtotal - discount <= 0:
        raise HTTPException(409, "A zero-value bill cannot be added to shop credit")
    bill = Bill(
        id=secrets.token_urlsafe(24), customer_id=customer.id, shop_id=shop.id,
        cart_id=cart.id, cart_revision=cart.revision, cart_generation=cart.generation,
        snapshot={"customerName": customer.name, "customerPhone": customer.phone,
                  "shopName": shop.name, "shopPhone": user.phone, "merchantName": user.name, "upiId": shop.upi_id,
                  "items": items, "subtotal": subtotal, "discount": discount, "total": subtotal - discount},
        payment_method=payment_method,
        status="unpaid",
    )
    db.add(bill)
    try:
        db.flush()
        if payment_method == "pay_later":
            db.add(CreditLedgerEntry(
                shop_id=shop.id,
                customer_id=customer.id,
                bill_id=bill.id,
                actor_id=user.id,
                entry_type="charge",
                amount_paise=subtotal - discount,
                idempotency_key=f"credit-charge:{bill.id}",
                note="Pay-later bill",
            ))
        cart.revision += 1
        db.add(BillEvent(bill_id=bill.id, actor_id=user.id, kind="finalized",
                         details={"cartRevision": cart.revision, "paymentMethod": bill.payment_method}))
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(existing_query)
        if existing and existing.shop_id == shop.id:
            return bill_view(existing, db)
        raise HTTPException(409, "Bill finalization conflicted. Please reload and retry.")
    db.refresh(bill)
    return bill_view(bill, db)


@router.patch("/bills/{bill_id}/payment-method")
def select_payment(bill_id: str, payload: PaymentMethod, request: Request,
                   user: User = Depends(current_user("customer")), db: Session = Depends(get_db)):
    _csrf_check(request)
    bill = owned_bill(bill_id, user, db, lock=True)
    if bill.status != "unpaid":
        raise HTTPException(409, "Payment is already confirmed; the method cannot be changed")
    if payload.method == "pay_later" and bill.payment_method != "pay_later":
        raise HTTPException(409, "Choose pay later in the cart before the merchant finalizes the bill")
    if bill.payment_method == "pay_later" and payload.method != "pay_later":
        raise HTTPException(409, "A shop-credit bill cannot be changed to pay now; ask the merchant to cancel it")
    if payload.method == "upi" and not bill.snapshot.get("upiId"):
        raise HTTPException(409, "UPI is unavailable for this bill; merchant UPI setup is required before finalization")
    if bill.payment_method != payload.method:
        previous = bill.payment_method
        bill.payment_method = payload.method
        db.add(BillEvent(bill_id=bill.id, actor_id=user.id, kind="payment_method_selected",
                         details={"previous": previous, "method": payload.method}))
        db.commit()
        db.refresh(bill)
    return bill_view(bill, db)


@router.post("/bills/{bill_id}/confirm-payment")
def confirm_payment(bill_id: str, payload: ReceiptMethod, request: Request,
                    user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    _csrf_check(request)
    initial_bill = owned_bill(bill_id, user, db)
    cart = db.scalar(select(SharedCart).where(SharedCart.id == initial_bill.cart_id).with_for_update())
    bill = owned_bill(bill_id, user, db, lock=True)
    if bill.status == "merchant_confirmed":
        if bill.payment_method == payload.method:
            return bill_view(bill, db)
        raise HTTPException(409, "Payment was already confirmed using a different method")
    if bill.status == "cancelled":
        raise HTTPException(409, "This bill was cancelled when the customer returned to their cart")
    if bill.payment_method == "upi":
        raise HTTPException(409, "UPI payment confirmation must come from the payment provider")
    if bill.payment_method != payload.method:
        raise HTTPException(409, "Payment method changed. Confirm only the customer's current selected method.")
    bill.status = "merchant_confirmed"
    cart.revision += 1
    bill.confirmed_by = user.id
    bill.confirmed_at = datetime.now(timezone.utc)
    db.add(BillEvent(bill_id=bill.id, actor_id=user.id, kind="merchant_confirmed",
                     details={"method": payload.method, "total": bill.snapshot["total"]}))
    db.commit()
    db.refresh(bill)
    return bill_view(bill, db)
