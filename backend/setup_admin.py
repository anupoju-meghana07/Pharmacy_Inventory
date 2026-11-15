import os
import sys
import getpass
import argparse
from dotenv import load_dotenv

# Ensure app package is discoverable
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))
load_dotenv()

from app.database import SessionLocal
from app.models.user import User, UserRole
from app.services.security import hash_password


def validate_password_strength(password: str) -> bool:
    """Enforces minimum security standards for administrative credentials."""
    if len(password) < 8:
        print("[ERROR] Password must be at least 8 characters long.")
        return False
    has_alpha = any(c.isalpha() for c in password)
    has_digit = any(c.isdigit() for c in password)
    if not (has_alpha and has_digit):
        print("[ERROR] Password must contain both alphanumeric letters and numbers.")
        return False
    return True


def setup_administrator(username: str = None, email: str = None, password: str = None, force_reset: bool = False):
    """
    Creates or updates the system administrator account securely.
    Passwords are never logged or stored in plaintext.
    """
    print("=" * 65)
    print("PHARMACY INVENTORY SYSTEM - SECURE ADMIN SETUP PROCEDURE")
    print("=" * 65)

    # 1. Resolve Username
    if not username:
        username = os.getenv("INITIAL_ADMIN_USERNAME")
        if not username:
            username = input("Enter Admin Username [default: admin]: ").strip() or "admin"

    # 2. Resolve Email
    if not email:
        email = os.getenv("INITIAL_ADMIN_EMAIL")
        if not email:
            email = input("Enter Admin Email [default: admin@pharmacy.com]: ").strip() or "admin@pharmacy.com"

    # 3. Resolve Password
    if not password:
        password = os.getenv("INITIAL_ADMIN_PASSWORD")
        if not password:
            while True:
                pwd1 = getpass.getpass("Enter Secure Admin Password: ")
                if not validate_password_strength(pwd1):
                    continue
                pwd2 = getpass.getpass("Confirm Admin Password: ")
                if pwd1 != pwd2:
                    print("[ERROR] Passwords do not match. Please try again.")
                    continue
                password = pwd1
                break
        else:
            if not validate_password_strength(password):
                sys.exit(1)

    db = SessionLocal()
    try:
        existing_user = db.query(User).filter(
            (User.username == username) | (User.email == email)
        ).first()

        hashed = hash_password(password)

        if existing_user:
            print(f"\nUser '{existing_user.username}' (ID: {existing_user.id}) already exists.")
            if force_reset or os.getenv("FORCE_ADMIN_RESET") == "true":
                existing_user.password_hash = hashed
                existing_user.role = UserRole.ADMIN
                existing_user.is_active = True
                existing_user.email = email
                db.commit()
                print(" -> Admin credentials and role successfully updated/reset.")
            else:
                print(" -> Use --reset flag to overwrite existing administrator password.")
        else:
            admin_user = User(
                username=username,
                email=email,
                password_hash=hashed,
                full_name="System Administrator",
                role=UserRole.ADMIN,
                is_active=True
            )
            db.add(admin_user)
            db.commit()
            db.refresh(admin_user)
            print(f"\n -> Successfully created new Administrator account:")
            print(f"    User ID:  {admin_user.id}")
            print(f"    Username: {admin_user.username}")
            print(f"    Email:    {admin_user.email}")
            print(f"    Role:     {admin_user.role.value}")

        print("=" * 65)
        print("Setup procedure completed securely. Plaintext passwords were discarded.")
        print("=" * 65)

    except Exception as e:
        db.rollback()
        print(f"[FATAL ERROR] Administrator setup failed: {str(e)}")
        sys.exit(1)
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Secure Setup for Pharmacy Administrator")
    parser.add_argument("--username", help="Administrator username")
    parser.add_argument("--email", help="Administrator email")
    parser.add_argument("--password", help="Administrator password (prefer prompt or env var)")
    parser.add_argument("--reset", action="store_true", help="Reset password if user already exists")
    args = parser.parse_args()

    setup_administrator(
        username=args.username,
        email=args.email,
        password=args.password,
        force_reset=args.reset
    )
