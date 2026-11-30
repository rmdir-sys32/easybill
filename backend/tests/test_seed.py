from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import seed as sample_seed
from app.models.entities import Product, Shop, User
from app.security import password_hash


def test_development_seed_is_idempotent_and_preserves_existing_password(monkeypatch, tmp_path):
    from sqlalchemy import create_engine

    engine = create_engine(f"sqlite+pysqlite:///{tmp_path.as_posix()}/seed.db")
    from app.models.base import Base
    from app.models import entities  # noqa: F401
    Base.metadata.create_all(engine)
    monkeypatch.setattr(sample_seed, "engine", engine)
    monkeypatch.setenv("EASYBILL_ENVIRONMENT", "development")

    sample_seed.seed()
    with Session(engine) as db:
        customer = db.scalar(select(User).where(User.email == "customer@easybill.demo"))
        customer.password_hash = password_hash.hash("DifferentPass123!")
        db.commit()
    sample_seed.seed()

    with Session(engine) as db:
        assert db.scalar(select(func.count(User.id))) == 2
        assert db.scalar(select(func.count(Shop.id))) == 1
        assert db.scalar(select(func.count(Product.id))) == 3
        customer = db.scalar(select(User).where(User.email == "customer@easybill.demo"))
        assert password_hash.verify("DifferentPass123!", customer.password_hash)
    engine.dispose()


def test_development_seed_refuses_production(monkeypatch):
    monkeypatch.setenv("EASYBILL_ENVIRONMENT", "production")
    monkeypatch.delenv("EASYBILL_SEED_DEMO_ACCOUNTS", raising=False)
    try:
        sample_seed.seed()
    except RuntimeError as error:
        assert "development" in str(error)
    else:
        raise AssertionError("Production must not seed demo accounts")


def test_explicit_flag_allows_demo_seed_outside_development(monkeypatch, tmp_path):
    from sqlalchemy import create_engine

    engine = create_engine(f"sqlite+pysqlite:///{tmp_path.as_posix()}/seed-production.db")
    from app.models.base import Base
    from app.models import entities  # noqa: F401
    Base.metadata.create_all(engine)
    monkeypatch.setattr(sample_seed, "engine", engine)
    monkeypatch.setenv("EASYBILL_ENVIRONMENT", "production")
    monkeypatch.setenv("EASYBILL_SEED_DEMO_ACCOUNTS", "true")

    sample_seed.seed()

    with Session(engine) as db:
        assert db.scalar(select(func.count(User.id))) == 2
        assert db.scalar(select(func.count(Shop.id))) == 1
        assert db.scalar(select(func.count(Product.id))) == 3
    engine.dispose()
