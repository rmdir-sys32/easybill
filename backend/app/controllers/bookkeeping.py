"""Shop-credit balances and repayment ledger operations."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.controllers.auth import _csrf_check, current_user
from app.controllers.bills import bill_view, merchant_shop, owned_bill
from app.models.database import get_db
from app.models.entities import BillEvent, CreditLedgerEntry, SharedCart, Shop, User

router = APIRouter(tags=["bookkeeping"])


class Repayment(BaseModel):
    amount_paise: int = Field(gt=0, le=100_000_000)
    method: Literal["cash", "upi"]
    idempotency_key: str = Field(min_length=16, max_length=64)
    note: str = Field(default="", max_length=250)


def balance_expression():
    return func.sum(case(
        (CreditLedgerEntry.entry_type == "charge", CreditLedgerEntry.amount_paise),
        else_=-CreditLedgerEntry.amount_paise,
    ))


def entry_view(entry: CreditLedgerEntry) -> dict:
    return {
        "id": entry.id,
        "billId": entry.bill_id,
        "type": entry.entry_type,
        "amount": entry.amount_paise,
        "method": entry.payment_method,
        "note": entry.note,
        "createdAt": entry.created_at.isoformat() if entry.created_at else None,
    }


@router.get("/bookkeeping/balances")
def customer_balances(user: User = Depends(current_user("customer")), db: Session = Depends(get_db)):
    balance = balance_expression()
    rows = db.execute(
        select(Shop.id, Shop.name, User.name, User.phone, balance.label("balance"))
        .join(User, User.id == Shop.owner_id)
        .join(CreditLedgerEntry, CreditLedgerEntry.shop_id == Shop.id)
        .where(CreditLedgerEntry.customer_id == user.id)
        .group_by(Shop.id, Shop.name, User.name, User.phone)
        .having(balance > 0)
        .order_by(Shop.name)
    ).all()
    return [{
        "shopId": shop_id,
        "shopName": shop_name,
        "merchantName": merchant_name,
        "merchantPhone": merchant_phone,
        "customerName": user.name,
        "balance": int(remaining),
        "entries": [entry_view(entry) for entry in db.scalars(
            select(CreditLedgerEntry)
            .where(CreditLedgerEntry.shop_id == shop_id, CreditLedgerEntry.customer_id == user.id)
            .order_by(CreditLedgerEntry.created_at.desc(), CreditLedgerEntry.id.desc())
            .limit(20)
        )],
    } for shop_id, shop_name, merchant_name, merchant_phone, remaining in rows]


@router.get("/bookkeeping/customers")
def merchant_customer_balances(user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    shop = merchant_shop(user, db)
    balance = balance_expression()
    rows = db.execute(
        select(User.id, User.name, User.phone, balance.label("balance"))
        .join(CreditLedgerEntry, CreditLedgerEntry.customer_id == User.id)
        .where(CreditLedgerEntry.shop_id == shop.id)
        .group_by(User.id, User.name, User.phone)
        .having(balance > 0)
        .order_by(User.name)
    ).all()
    return [{
        "customerId": customer_id,
        "customerName": name,
        "customerPhone": phone,
        "balance": int(remaining),
    } for customer_id, name, phone, remaining in rows]


@router.post("/bills/{bill_id}/repayments")
def record_repayment(bill_id: str, payload: Repayment, request: Request,
                     user: User = Depends(current_user("merchant")), db: Session = Depends(get_db)):
    _csrf_check(request)
    bill = owned_bill(bill_id, user, db)
    cart = db.scalar(select(SharedCart).where(SharedCart.id == bill.cart_id).with_for_update())
    bill = owned_bill(bill_id, user, db, lock=True)
    prior = db.scalar(select(CreditLedgerEntry).where(CreditLedgerEntry.idempotency_key == payload.idempotency_key))
    if prior:
        if (prior.bill_id, prior.amount_paise, prior.payment_method, prior.actor_id, prior.note) != (
            bill.id, payload.amount_paise, payload.method, user.id, payload.note.strip(),
        ):
            raise HTTPException(409, "This repayment key was already used for a different payment")
        return bill_view(bill, db)
    if bill.payment_method != "pay_later":
        raise HTTPException(409, "This bill is not a pay-later balance")
    if bill.status in {"merchant_confirmed", "cancelled"}:
        raise HTTPException(409, "This shop-credit bill has no outstanding balance")
    remaining = bill_view(bill, db)["remainingBalance"]
    if payload.amount_paise > remaining:
        raise HTTPException(422, "Repayment cannot exceed the remaining balance")
    db.add(CreditLedgerEntry(
        shop_id=bill.shop_id,
        customer_id=bill.customer_id,
        bill_id=bill.id,
        actor_id=user.id,
        entry_type="repayment",
        amount_paise=payload.amount_paise,
        payment_method=payload.method,
        idempotency_key=payload.idempotency_key,
        note=payload.note.strip(),
    ))
    db.flush()
    if payload.amount_paise == remaining:
        bill.status = "merchant_confirmed"
        bill.confirmed_by = user.id
        bill.confirmed_at = datetime.now(timezone.utc)
    else:
        bill.status = "partially_paid"
    if cart:
        cart.revision += 1
    db.add(BillEvent(bill_id=bill.id, actor_id=user.id, kind="credit_repayment_recorded",
                     details={"amountPaise": payload.amount_paise, "method": payload.method,
                              "remainingBalance": remaining - payload.amount_paise}))
    db.commit()
    db.refresh(bill)
    return bill_view(bill, db)
