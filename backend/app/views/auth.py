from pydantic import BaseModel, EmailStr, Field

from app.views.payments import UpiId


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class SignupDetails(Credentials):
    name: str = Field(min_length=1, max_length=100)
    phone: str = Field(min_length=7, max_length=30, pattern=r"^\+?[0-9 ()-]{7,30}$")


class CustomerSignup(SignupDetails):
    upi_id: UpiId = ""


class MerchantSignup(SignupDetails):
    shop_name: str = Field(min_length=1, max_length=120)
    upi_id: UpiId = ""


class UserView(BaseModel):
    phone: str = ""
    upi_id: str = ""
    id: int
    role: str
    name: str
    email: EmailStr
