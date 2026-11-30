import os

from dotenv import load_dotenv
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.database import engine
from app.models.entities import Product, Shop, User
from app.security import password_hash

load_dotenv()

DEMO_MERCHANT_PHONE = "+1 202-555-0142"
DEMO_CUSTOMER_PHONE = "+1 202-555-0143"
DEMO_CUSTOMER_UPI = "9519493113@upi"
DEMO_MERCHANT_UPI = "easybill-demo@easybill.invalid"

SAMPLE_PRODUCTS = [
    ("Everyday Milk", "l", 6200),
    ("Sona Masoori Rice", "kg", 7800),
    ("Whole Wheat Bread", "piece", 4800),
]


def seed() -> None:
    allow_demo_seed = os.getenv("EASYBILL_SEED_DEMO_ACCOUNTS", "").lower() in {"1", "true", "yes"}
    if os.getenv("EASYBILL_ENVIRONMENT", "development") != "development" and not allow_demo_seed:
        raise RuntimeError("Set EASYBILL_SEED_DEMO_ACCOUNTS=true to seed demo accounts outside development")
    if engine is None:
        raise RuntimeError("Set DATABASE_URL in backend/.env before seeding")

    with Session(engine) as db, db.begin():
        customer = db.scalar(select(User).where(User.email == "customer@easybill.demo"))
        if customer is None:
            customer = User(role="customer", name="EasyBill Demo Customer", email="customer@easybill.demo",
                            phone=DEMO_CUSTOMER_PHONE,
                            upi_id=DEMO_CUSTOMER_UPI,
                            password_hash=password_hash.hash("EasyBill123!"))
            db.add(customer)
        elif not customer.phone:
            customer.phone = DEMO_CUSTOMER_PHONE
        if not customer.upi_id:
            customer.upi_id = DEMO_CUSTOMER_UPI

        merchant = db.scalar(select(User).where(User.email == "merchant@easybill.demo"))
        if merchant is None:
            merchant = User(role="merchant", name="EasyBill Demo Merchant", email="merchant@easybill.demo",
                            password_hash=password_hash.hash("EasyBill123!"))
            db.add(merchant)
            db.flush()
        if merchant.role != "merchant":
            raise RuntimeError("The demo merchant email is already used by a customer account")
        if not merchant.phone:
            merchant.phone = DEMO_MERCHANT_PHONE
        shop = db.scalar(select(Shop).where(Shop.owner_id == merchant.id))
        if shop is None:
            shop = Shop(owner_id=merchant.id, name="EasyBill Demo Store")
            db.add(shop)
            db.flush()
        if not shop.upi_id:
            shop.upi_id = DEMO_MERCHANT_UPI
        for name, unit, price_paise in SAMPLE_PRODUCTS:
            exists = db.scalar(select(Product.id).where(Product.shop_id == shop.id, Product.name == name))
            if exists is None:
                db.add(Product(shop_id=shop.id, name=name, unit=unit, price_paise=price_paise))


if __name__ == "__main__":
    seed()
    print("EasyBill demo data is ready.")
