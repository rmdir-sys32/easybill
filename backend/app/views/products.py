from pydantic import BaseModel


class ProductView(BaseModel):
    id: int
    name: str
    unit: str
    price_paise: int
    is_active: bool
