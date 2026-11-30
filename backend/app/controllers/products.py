from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.controllers.auth import current_user
from app.models.database import get_db
from app.models.entities import Product, Shop, User
from app.views.products import ProductView

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=list[ProductView])
def list_products(user: User = Depends(current_user("merchant")),
                  db: Session = Depends(get_db)) -> list[ProductView]:
    shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
    if not shop:
        return []
    return [ProductView(id=p.id, name=p.name, unit=p.unit, price_paise=p.price_paise, is_active=p.is_active)
            for p in db.scalars(select(Product).where(Product.shop_id == shop.id, Product.is_active.is_(True)))]
