# 🏥 Pharmaflow — Pharmacy Inventory & Expiry Management System

[![Python Version](https://img.shields.io/badge/python-3.11%20%7C%203.13-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.163.0-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19.1.0-61DAFB.svg)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4.19-38B2AC.svg)](https://tailwindcss.com/)
[![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1.svg)](https://www.mysql.com/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

An enterprise-grade, full-stack pharmacy management system designed for pharmaceutical inventory auditing, multi-batch tracking, **FEFO (First-Expiry First-Out)** point-of-sale dispensing, automated expiry and stockout alert engines, and real-time business intelligence analytics.

---

## 📑 Table of Contents
- [System Architecture](#-system-architecture)
- [Key Features & Capabilities](#-key-features--capabilities)
- [Technology Stack](#-technology-stack)
- [Quick Start: Docker Deployment](#-quick-start-docker-deployment)
- [Local Installation Guide (Manual Setup)](#-local-installation-guide-manual-setup)
  - [Prerequisites](#prerequisites)
  - [Backend Setup](#1-backend-setup)
  - [Database Migrations & Initial Admin](#2-database-migrations--initial-admin)
  - [Frontend Setup](#3-frontend-setup)
- [Running Automated Quality & Audit Tests](#-running-automated-quality--audit-tests)
- [Complete API Endpoint Directory](#-complete-api-endpoint-directory)
- [Security & Production Configuration](#-security--production-configuration)
- [Default System Credentials](#-default-system-credentials)

---

## 🏛 System Architecture

The application is structured into a decoupled client-server architecture:
- **Backend API**: Asynchronous RESTful service built with **FastAPI**, **SQLAlchemy 2.0 ORM**, and **Pydantic v2** validation. Uses row-level pessimistic locking (`with_for_update()`) on batch allocations and transactional commits to guarantee inventory integrity and prevent race conditions.
- **Frontend SPA**: Single Page Application built with **React 19**, **Vite v7**, **Tailwind CSS v3**, **Axios** (with JWT Bearer interceptors), and **Recharts**.
- **Database**: Relational **MySQL 8.0** engine with strict foreign key constraints, unique constraints (`medicine_id` + `batch_number`), check constraints (`price >= 0`, `quantity >= 0`), and composite indexes optimized for FEFO sorting (`idx_batches_fefo`).

---

## 🚀 Key Features & Capabilities

### 1. Point of Sale (POS) & FEFO Billing Engine
- **First-Expiry First-Out (FEFO)**: Point-of-sale checkout automatically allocates stock from the earliest-expiring active batches first.
- **Manual Batch Selection**: Pharmacists can manually select a specific batch while maintaining full audit transparency.
- **Zero Expired Sales**: Expired batches (`expiry_date <= today`) are strictly blocked at checkout with HTTP 400 validation barriers.
- **Stock Movements Ledger**: Every dispensed item automatically creates an immutable audit trail in `stock_movements`.
- **Printable Receipts**: Instant modal preview with thermal-printer-ready print stylesheets.

### 2. Purchase Intake & Inventory Management
- **Vendor Procurement**: Create purchase orders with multiple medicine line items across suppliers.
- **Duplicate Batch Guard**: In-flight payload validation prevents submitting conflicting duplicate batches for the same medicine in one purchase.
- **Stock Verification**: Live calculation of total on-hand inventory across all active batches.

### 3. Expiry & Low-Stock Alert Engine
- **Configurable Scanner**: Dynamic threshold scanning (30, 60, 90, 180, 365 days).
- **Quarantine Classification**:
  - `EXPIRED` (`CRITICAL`): Batches that have reached or passed their expiration date.
  - `NEAR_EXPIRY` (`CRITICAL` / `WARNING`): Batches approaching expiry within the configured window.
  - `LOW_STOCK` (`WARNING`): Active stock falling below the medicine's reorder threshold.
  - `OUT_OF_STOCK` (`CRITICAL`): Formularies with zero sellable stock.
- **Duplicate Prevention & In-place Updates**: Automatically updates existing active alerts without spamming the audit log.
- **Resolution Auditing**: Staff can acknowledge and resolve alerts with captured timestamps and audit notes.

### 4. Business Intelligence, Reports & CSV Exports
- **Multi-Timeframe Sales**: Aggregate sales by daily, weekly, or monthly periods with revenue trends and payment method breakdowns.
- **Procurement Analytics**: Expenditure tracking, supplier spend rankings, and purchase volume timelines.
- **Inventory Valuations**: Real-time capital calculations:
  - Purchase Cost Valuation: $\sum (\text{available\_quantity} \times \text{purchase\_price})$
  - Retail Selling Valuation: $\sum (\text{available\_quantity} \times \text{selling\_price})$
  - Near-Expiry Capital Risk: Purchase value of stock expiring within $\le 90$ days.
  - Expired Stock Capital Loss: Value of unsellable expired inventory.
- **Movement Velocity**: Identifies top fast-moving medicines vs slow-moving/dead stock to optimize working capital.
- **Supplier Performance Scorecard**: Fulfillment rates, total volume, and active catalog delivery metrics.
- **1-Click CSV Exports**: Authenticated streaming downloads for Sales, Inventory, Purchases, and Suppliers.

### 5. Role-Based Access Control (RBAC) & Security
- **JWT Authentication**: Secure Bearer tokens with configurable expiration and bcrypt-hashed credentials (cost factor 12).
- **Role Permissions**:
  - `admin`: Full administrative control, user/staff management, catalog deletion, and system auditing.
  - `pharmacist`: Operational POS dispensing, purchase intake, batch adjustments, and report viewing. Restricted from user administration and entity destruction.

---

## 🛠 Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.13 / 3.11, FastAPI 0.163, Uvicorn, Pydantic v2, PyJWT, Bcrypt |
| **ORM & Database** | SQLAlchemy 2.1.8, PyMySQL 1.2.4, Alembic 1.20, MySQL 8.0 |
| **Frontend** | React 19.1, Vite 7.3, React Router DOM 7.18, Axios 1.21 |
| **Styling & UI** | Tailwind CSS 3.4, PostCSS, Lucide React Icons |
| **Data Visualization** | Recharts 3.10 |
| **Containerization** | Docker, Docker Compose, Nginx Alpine |

---

## 🐳 Quick Start: Docker Deployment

The fastest way to deploy the complete system (MySQL, FastAPI Backend, and Nginx-served React Frontend) is with Docker Compose.

### 1. Clone the repository
```bash
git clone https://github.com/your-username/Pharmacy_Inventory_System.git
cd Pharmacy_Inventory_System
```

### 2. Launch Containers
```bash
docker compose up -d --build
```

### 3. Verify Containers
```bash
docker compose ps
```
- **Frontend Web UI**: [http://localhost](http://localhost) (or port 80)
- **Backend API & Swagger Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **MySQL Database**: `localhost:3306`

---

## 💻 Local Installation Guide (Manual Setup)

### Prerequisites
- **Python**: 3.11+ or 3.13+ installed
- **Node.js**: v18+ or v20+ with `npm`
- **MySQL**: 8.0+ running locally on port 3306

---

### 1. Backend Setup

1. Open PowerShell and navigate to the `backend` folder:
   ```powershell
   cd "backend"
   ```

2. Create and activate a Python virtual environment:
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```

3. Install required Python packages:
   ```powershell
   pip install -r requirements.txt
   ```

4. Configure environment variables:
   Copy `.env.example` to `.env` and configure your local MySQL credentials:
   ```ini
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=pharmacy_db
   SECRET_KEY=pharmacy_super_secure_jwt_secret_key_2026_change_in_production
   ALGORITHM=HS256
   ACCESS_TOKEN_EXPIRE_MINUTES=480
   ```

---

### 2. Database Migrations & Initial Admin

1. Create the MySQL database if it doesn't already exist:
   ```sql
   CREATE DATABASE IF NOT EXISTS pharmacy_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

2. Run Alembic database migrations:
   ```powershell
   alembic upgrade head
   ```

3. Seed the default administrator account:
   ```powershell
   python setup_admin.py
   ```

4. Start the FastAPI development server:
   ```powershell
   uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
   Interactive Swagger documentation is now available at: [http://localhost:8000/docs](http://localhost:8000/docs)

---

### 3. Frontend Setup

1. In a separate terminal, navigate to the `frontend` folder:
   ```powershell
   cd "frontend"
   ```

2. Install dependencies:
   ```powershell
   npm install
   ```

3. Start the Vite development server:
   ```powershell
   npm run dev
   ```
   Open your browser to: [http://localhost:5173](http://localhost:5173)

4. Build for production:
   ```powershell
   npm run build
   ```

---

## 🧪 Running Automated Quality & Audit Tests

The project includes 11 automated test suites validating full lifecycle workflows, concurrency, transactional rollbacks, database constraints, and security barriers:

```powershell
cd "backend"

# 1. Complete API Endpoints Audit (100% Endpoints Covered)
.\venv\Scripts\python.exe tests/test_audit_api_endpoints.py

# 2. Concurrency Row-level Locking & Transaction Rollback Test
.\venv\Scripts\python.exe tests/test_audit_concurrency_rollback.py

# 3. Database Constraints & Referential Integrity Test
.\venv\Scripts\python.exe tests/test_audit_database_constraints.py

# 4. Security Vulnerabilities & RBAC Permission Boundaries Test
.\venv\Scripts\python.exe tests/test_audit_security.py

# 5. Reports & Analytics Multi-Timeframe Reconciliation & CSV Streams
.\venv\Scripts\python.exe tests/test_reports_analytics.py

# 6. Expiry & Low-Stock Alert Engine Boundaries
.\venv\Scripts\python.exe tests/test_alert_engine_boundaries.py

# 7. POS FEFO Billing & Expired Batch Sales Prevention
.\venv\Scripts\python.exe tests/test_sales_fefo_billing.py

# 8. Purchase Intake & Inventory Management
.\venv\Scripts\python.exe tests/test_purchase_inventory.py

# 9. Authentication & Role Permissions
.\venv\Scripts\python.exe tests/test_auth_roles.py

# 10. End-to-End Pharmacy Operational Lifecycle (Procurement -> POS -> Alerts -> Reports)
.\venv\Scripts\python.exe tests/test_e2e_full_lifecycle.py
```

---

## 📡 Complete API Endpoint Directory

| Tag | HTTP Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- | :--- |
| **System** | `GET` | `/` | API status and version metadata | Public |
| **System** | `GET` | `/db-health` | Live MySQL connection ping and database health | Public |
| **Auth** | `POST` | `/api/auth/login` | Authenticate user credentials & issue JWT Bearer token | Public |
| **Auth** | `GET` | `/api/auth/me` | Fetch authenticated user profile | Authenticated |
| **Auth** | `POST` | `/api/auth/logout` | Revoke session / client token invalidation | Authenticated |
| **Users** | `GET` | `/api/users` | List staff and admin users with pagination and search | Admin |
| **Users** | `POST` | `/api/users` | Register a new pharmacist or admin user | Admin |
| **Users** | `GET` | `/api/users/{id}` | Retrieve specific user account profile | Admin |
| **Users** | `PUT` | `/api/users/{id}` | Update user roles, profile, or reset password | Admin |
| **Users** | `DELETE`| `/api/users/{id}` | Deactivate user account | Admin |
| **Categories**| `GET` | `/api/categories` | List medicine categories with active filters | Public/Staff |
| **Categories**| `POST`| `/api/categories` | Create a new medicine category | Staff |
| **Categories**| `GET` | `/api/categories/{id}` | Retrieve category details | Public/Staff |
| **Categories**| `PUT` | `/api/categories/{id}` | Update category details | Staff |
| **Categories**| `DELETE`| `/api/categories/{id}`| Safely delete or deactivate category | Admin |
| **Suppliers** | `GET` | `/api/suppliers` | List pharmaceutical suppliers and vendors | Public/Staff |
| **Suppliers** | `POST`| `/api/suppliers` | Create a new supplier record | Staff |
| **Suppliers** | `GET` | `/api/suppliers/{id}` | Retrieve supplier profile | Public/Staff |
| **Suppliers** | `GET` | `/api/suppliers/{id}/performance` | Retrieve vendor order volume & spend summary | Staff |
| **Suppliers** | `PUT` | `/api/suppliers/{id}` | Update supplier contact details | Staff |
| **Suppliers** | `DELETE`| `/api/suppliers/{id}`| Safely delete or deactivate supplier | Admin |
| **Medicines** | `GET` | `/api/medicines` | List formulary medicines with real-time stock | Public/Staff |
| **Medicines** | `POST`| `/api/medicines` | Catalog a new medicine | Staff |
| **Medicines** | `GET` | `/api/medicines/{id}` | Retrieve medicine details, active stock, batches | Public/Staff |
| **Medicines** | `PUT` | `/api/medicines/{id}` | Update medicine info or reorder threshold | Staff |
| **Medicines** | `DELETE`| `/api/medicines/{id}`| Safely delete or deactivate medicine | Admin |
| **Batches** | `GET` | `/api/batches` | List inventory batches with expiry status filters | Public/Staff |
| **Batches** | `POST`| `/api/batches` | Create a new batch record | Staff |
| **Batches** | `GET` | `/api/batches/{id}` | Retrieve batch details | Public/Staff |
| **Batches** | `GET` | `/api/batches/fefo/{med_id}` | Retrieve non-expired batches strictly sorted by FEFO | Staff |
| **Batches** | `PUT` | `/api/batches/{id}` | Update batch pricing or adjust stock balance | Staff |
| **Purchases** | `GET` | `/api/purchases` | List purchase invoices with date and supplier filters | Staff |
| **Purchases** | `POST`| `/api/purchases` | Record purchase invoice, intake batches, update stock | Staff |
| **Purchases** | `GET` | `/api/purchases/{id}` | Retrieve detailed purchase order & line items | Staff |
| **Sales** | `GET` | `/api/sales` | List sales invoices with customer and date filters | Staff |
| **Sales** | `POST`| `/api/sales` | POS checkout with FEFO deduction & invoice generation | Staff |
| **Sales** | `GET` | `/api/sales/{id}` | Retrieve single invoice details & batch items | Staff |
| **Inventory** | `GET` | `/api/inventory/summary` | Real-time inventory valuations, unit totals, profit margin | Staff |
| **Inventory** | `GET` | `/api/inventory/movements` | Immutable audit ledger of all physical stock movements | Staff |
| **Alerts** | `GET` | `/api/alerts` | List inventory alerts by severity, type, and resolution | Staff |
| **Alerts** | `GET` | `/api/alerts/summary` | Live counts of active, critical, expired & low-stock alerts | Staff |
| **Alerts** | `POST`| `/api/alerts/scan` | Trigger automated rule evaluation scanner | Staff |
| **Alerts** | `PUT` | `/api/alerts/{id}/resolve`| Acknowledge and mark alert as resolved | Staff |
| **Reports** | `GET` | `/api/reports/sales` | Multi-timeframe sales analytics (daily/weekly/monthly) | Staff |
| **Reports** | `GET` | `/api/reports/purchases` | Procurement expenditure and vendor spend share | Staff |
| **Reports** | `GET` | `/api/reports/inventory-valuation` | Real-time inventory cost valuation and near-expiry risk | Staff |
| **Reports** | `GET` | `/api/reports/movement-velocity` | Fast-moving and slow-moving formulary medicines | Staff |
| **Reports** | `GET` | `/api/reports/suppliers` | Cross-supplier delivery and procurement scorecard | Staff |
| **Reports** | `GET` | `/api/reports/export/sales-csv` | Download itemized sales report spreadsheet | Staff |
| **Reports** | `GET` | `/api/reports/export/inventory-csv` | Download batch-level inventory valuation spreadsheet | Staff |
| **Reports** | `GET` | `/api/reports/export/purchases-csv` | Download procurement spend spreadsheet | Staff |
| **Reports** | `GET` | `/api/reports/export/suppliers-csv` | Download supplier performance scorecard spreadsheet | Staff |

---

## 🔒 Security & Production Configuration

1. **JWT Secret Key**: Always override `SECRET_KEY` with a strong random 256-bit secret.
2. **CORS Whitelisting**: By default, `main.py` permits requests from frontend hosts configured via `CORS_ORIGINS`. Update this environment variable in production.
3. **Database Connection Pooling**: Configured with `pool_size=10`, `max_overflow=20`, and `pool_recycle=3600` with pre-ping validation to prevent stale connections.
4. **SQL Injection Defense**: Built entirely on SQLAlchemy ORM parameterized statements; zero raw unescaped SQL execution.
5. **Sensitive Field Exclusion**: Pydantic schemas explicitly omit password hashes from all outbound user models.

---

## 👤 Default System Credentials

For initial testing and setup:

| Role | Username | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin` | `Admin@12345` |

*(To create additional pharmacists or administrators, sign in as `admin` and navigate to **User & Staff Admin**).*
