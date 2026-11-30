from datetime import datetime

from sqlalchemy import JSON, Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role IN ('customer', 'merchant')", name="ck_users_role"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    role: Mapped[str] = mapped_column(String(12), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str] = mapped_column(String(30), nullable=False, default="", server_default="")
    upi_id: Mapped[str] = mapped_column(String(320), nullable=False, default="", server_default="")
    email: Mapped[str] = mapped_column(String(254), nullable=False, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    shop: Mapped["Shop | None"] = relationship(back_populates="owner", uselist=False)


class Shop(Base):
    __tablename__ = "shops"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    upi_id: Mapped[str] = mapped_column(String(320), nullable=False, default="", server_default="")
    owner: Mapped[User] = relationship(back_populates="shop")
    products: Mapped[list["Product"]] = relationship(back_populates="shop", cascade="all, delete-orphan")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("shop_id", "name", name="uq_products_shop_name"),
        CheckConstraint("price_paise > 0", name="ck_products_price_positive"),
        CheckConstraint("unit IN ('g', 'kg', 'ml', 'l', 'piece', 'pack', 'dozen')", name="ck_products_unit"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    unit: Mapped[str] = mapped_column(String(12), nullable=False)
    price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    shop: Mapped[Shop] = relationship(back_populates="products")


class LoginSession(Base):
    __tablename__ = "sessions"
    __table_args__ = (CheckConstraint("role IN ('customer', 'merchant')", name="ck_sessions_role"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(12), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SharedCart(Base):
    __tablename__ = "shared_carts"
    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    data: Mapped[dict] = mapped_column(JSON, nullable=False)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    generation: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")


class Bill(Base):
    __tablename__ = "bills"
    __table_args__ = (
        UniqueConstraint("cart_id", "cart_generation", name="uq_bill_cart_generation"),
        CheckConstraint("status IN ('unpaid', 'partially_paid', 'merchant_confirmed', 'cancelled')", name="ck_bill_status"),
        CheckConstraint("payment_method IN ('cash', 'upi', 'pay_later')", name="ck_bill_payment_method"),
    )
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    cart_id: Mapped[int] = mapped_column(ForeignKey("shared_carts.id"), index=True)
    cart_revision: Mapped[int] = mapped_column(Integer, nullable=False)
    cart_generation: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    snapshot: Mapped[dict] = mapped_column(JSON, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(16), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="unpaid")
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    confirmed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class BillEvent(Base):
    __tablename__ = "bill_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    bill_id: Mapped[str] = mapped_column(ForeignKey("bills.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    details: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CreditLedgerEntry(Base):
    __tablename__ = "credit_ledger_entries"
    __table_args__ = (
        CheckConstraint("entry_type IN ('charge', 'repayment', 'reversal')", name="ck_credit_entry_type"),
        CheckConstraint("amount_paise > 0", name="ck_credit_entry_amount_positive"),
        CheckConstraint("payment_method IS NULL OR payment_method IN ('cash', 'upi')", name="ck_credit_entry_payment_method"),
        UniqueConstraint("idempotency_key", name="uq_credit_entry_idempotency_key"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    bill_id: Mapped[str] = mapped_column(ForeignKey("bills.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    entry_type: Mapped[str] = mapped_column(String(12), nullable=False)
    amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_method: Mapped[str | None] = mapped_column(String(8), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(64), nullable=False)
    note: Mapped[str] = mapped_column(String(250), nullable=False, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
