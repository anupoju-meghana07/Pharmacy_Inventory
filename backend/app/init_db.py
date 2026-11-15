import os
import sys
import bcrypt
from sqlalchemy import inspect
from sqlalchemy.orm import Session
from dotenv import load_dotenv

# Ensure app is discoverable on python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

load_dotenv()

from app.database import engine, SessionLocal, Base
from app.models.user import User, UserRole
import app.models  # load all models for metadata


def hash_password(password: str) -> str:
    """Hash password using bcrypt."""
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def init_database():
    """
    Initializes database tables and creates the initial root administrator account if absent.
    Does NOT seed fake records into inventory, purchase or sales tables.
    """
    print("=" * 60)
    print("Pharmacy Inventory System - Database Initialization Procedure")
    print("=" * 60)

    # 1. Verify / Create Tables
    print("\n[1/3] Verifying database schema and tables...")
    Base.metadata.create_all(bind=engine)
    inspector = inspect(engine)
    existing_tables = inspector.get_table_names()
    print(f" -> Found {len(existing_tables)} tables in database: {', '.join(sorted(existing_tables))}")

    # 2. Check / Seed Initial Administrator
    print("\n[2/3] Checking initial administrator account...")
    db: Session = SessionLocal()
    try:
        admin_username = os.getenv("INITIAL_ADMIN_USERNAME", "admin")
        admin_email = os.getenv("INITIAL_ADMIN_EMAIL", "admin@pharmacy.local")
        admin_password = os.getenv("INITIAL_ADMIN_PASSWORD", "Admin@12345")

        existing_admin = db.query(User).filter(
            (User.username == admin_username) | (User.email == admin_email)
        ).first()

        if existing_admin:
            print(f" -> Root administrator '{admin_username}' already exists (ID: {existing_admin.id}, Role: {existing_admin.role.value}).")
        else:
            hashed_pwd = hash_password(admin_password)
            new_admin = User(
                username=admin_username,
                email=admin_email,
                password_hash=hashed_pwd,
                full_name="System Administrator",
                role=UserRole.ADMIN,
                is_active=True
            )
            db.add(new_admin)
            db.commit()
            db.refresh(new_admin)
            print(f" -> Created default administrator account:")
            print(f"    - Username: {admin_username}")
            print(f"    - Email:    {admin_email}")
            print(f"    - Role:     {new_admin.role.value}")
            print(f"    - Note:     Change the password upon first production login.")

        # 3. Clean State Verification
        print("\n[3/3] Checking table clean state (no fake data)...")
        for table_name in [
            "categories", "suppliers", "medicines", "batches",
            "purchases", "purchase_items", "sales", "sale_items",
            "stock_movements", "alerts"
        ]:
            count = db.execute(Base.metadata.tables[table_name].select()).fetchall()
            print(f" -> Table '{table_name}': {len(count)} records.")

        print("\n" + "=" * 60)
        print("Database initialization completed successfully!")
        print("=" * 60)
        return True
    except Exception as e:
        db.rollback()
        print(f"\n[ERROR] Database initialization failed: {str(e)}")
        raise e
    finally:
        db.close()


if __name__ == "__main__":
    init_database()
