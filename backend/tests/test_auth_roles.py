import sys
import os
from datetime import timedelta
from fastapi.testclient import TestClient
from dotenv import load_dotenv

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
load_dotenv()

from app.main import app
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.services.security import hash_password, create_access_token

client = TestClient(app)


def test_auth_and_role_permissions():
    print("=" * 70)
    print("TESTING SECURE AUTHENTICATION AND ROLE-BASED ACCESS CONTROL (RBAC)")
    print("=" * 70)

    db = SessionLocal()
    test_pharmacist_id = None
    try:
        # Create a test pharmacist in DB
        existing = db.query(User).filter(User.username == "test_pharmacist").first()
        if existing:
            db.delete(existing)
            db.commit()

        pharm = User(
            username="test_pharmacist",
            email="pharmacist@pharmacy.com",
            password_hash=hash_password("Pharm@12345"),
            full_name="Sarah Staff Pharmacist",
            role=UserRole.PHARMACIST,
            is_active=True
        )
        db.add(pharm)
        db.commit()
        db.refresh(pharm)
        test_pharmacist_id = pharm.id
        print(f"\n[1/7] Test Pharmacist created (ID: {pharm.id}, Role: {pharm.role.value})")

        # 1. Admin Login & Access
        print("\n[2/7] Testing Admin Login & Privileged Access...")
        res = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
        assert res.status_code == 200, f"Admin login failed: {res.text}"
        admin_token = res.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}
        print(" -> Admin authenticated successfully.")

        # Admin access to admin-only user list
        res = client.get("/api/users", headers=admin_headers)
        assert res.status_code == 200, f"Admin was blocked from /api/users: {res.text}"
        print(f" -> Admin access to /api/users: 200 OK (Found {res.json()['total']} users)")

        # 2. Pharmacist Login & Allowed Access
        print("\n[3/7] Testing Pharmacist Login & Operational Access...")
        res = client.post("/api/auth/login", json={"username": "test_pharmacist", "password": "Pharm@12345"})
        assert res.status_code == 200, f"Pharmacist login failed: {res.text}"
        pharm_token = res.json()["access_token"]
        pharm_headers = {"Authorization": f"Bearer {pharm_token}"}
        print(f" -> Pharmacist authenticated successfully (Role: {res.json()['user']['role']})")

        # Pharmacist access to inventory
        res = client.get("/api/inventory/summary", headers=pharm_headers)
        assert res.status_code == 200, f"Pharmacist blocked from inventory: {res.text}"
        print(" -> Pharmacist access to /api/inventory/summary: 200 OK")

        # Pharmacist access to medicines
        res = client.get("/api/medicines", headers=pharm_headers)
        assert res.status_code == 200, f"Pharmacist blocked from medicines: {res.text}"
        print(" -> Pharmacist access to /api/medicines: 200 OK")

        # 3. RBAC Barrier: Pharmacist Blocked from Admin Endpoints
        print("\n[4/7] Testing Role Boundary (Pharmacist access to Admin endpoints)...")
        res = client.get("/api/users", headers=pharm_headers)
        assert res.status_code == 403, f"Expected 403 Forbidden for pharmacist, got {res.status_code}"
        print(f" -> Pharmacist GET /api/users correctly rejected with: 403 Forbidden ({res.json()['detail']})")

        res = client.post("/api/users", json={"username": "fake", "email": "fake@test.com", "password": "123", "full_name": "x"}, headers=pharm_headers)
        assert res.status_code == 403, f"Expected 403 Forbidden for pharmacist creating user, got {res.status_code}"
        print(f" -> Pharmacist POST /api/users correctly rejected with: 403 Forbidden")

        # 4. Unauthenticated Access Barrier
        print("\n[5/7] Testing Unauthenticated Access Barrier...")
        res = client.get("/api/auth/me")
        assert res.status_code == 401, f"Expected 401 for unauthenticated request, got {res.status_code}"
        print(f" -> Unauthenticated GET /api/auth/me correctly rejected with: 401 Unauthorized")

        # 5. Invalid / Tampered Token
        print("\n[6/7] Testing Tampered Token Detection...")
        res = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid.fake.token"})
        assert res.status_code == 401, f"Expected 401 for invalid token, got {res.status_code}"
        print(f" -> Tampered Token correctly rejected with: 401 Unauthorized")

        # 6. Expired Token Enforcement
        print("\n[7/7] Testing Expired Token Enforcement...")
        expired_token = create_access_token(
            data={"sub": "admin", "role": "admin", "user_id": 1},
            expires_delta=timedelta(seconds=-60)  # expired 60 seconds ago
        )
        res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
        assert res.status_code == 401, f"Expected 401 for expired token, got {res.status_code}"
        print(f" -> Expired Token correctly rejected with: 401 Unauthorized")

        # 7. Logout Endpoint Verification
        res = client.post("/api/auth/logout", headers=admin_headers)
        assert res.status_code == 200
        print(f" -> POST /api/auth/logout: 200 OK ({res.json()['message']})")

        print("\n" + "=" * 70)
        print("ALL AUTHENTICATION & RBAC PERMISSION TESTS PASSED (100%)")
        print("=" * 70)

    finally:
        # Purge test pharmacist
        if test_pharmacist_id:
            del_user = db.query(User).filter(User.id == test_pharmacist_id).first()
            if del_user:
                db.delete(del_user)
                db.commit()
                print(" -> Temporary test pharmacist purged. Database clean.")
        db.close()


if __name__ == "__main__":
    test_auth_and_role_permissions()
