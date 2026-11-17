import os
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from app.database import test_db_connection
from app.routers import (
    auth_router,
    medicines_router,
    categories_router,
    batches_router,
    suppliers_router,
    purchases_router,
    sales_router,
    inventory_router,
    alerts_router,
    reports_router,
    users_router,
)

app = FastAPI(
    title="Pharmacy Inventory & Expiry Management API",
    description="Enterprise RESTful backend for pharmacy stock tracking, FEFO batch-level billing, automated expiry alerts, and inventory analytics.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# Configure CORS
default_origins = [
    "http://localhost",
    "http://127.0.0.1",
    "http://localhost:80",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
]
env_origins = os.getenv("CORS_ORIGINS", "").split(",")
origins = list(set([o.strip() for o in default_origins + env_origins if o.strip()]))

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Centralized Exception Handlers
@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "detail": "Database constraint violation. Ensure unique values and valid foreign keys.",
            "error_type": "IntegrityError",
            "path": request.url.path
        }
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_error_handler(request: Request, exc: SQLAlchemyError):
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "An internal database error occurred. Transaction was rolled back.",
            "error_type": "DatabaseError",
            "path": request.url.path
        }
    )


# System Health Endpoints
@app.get("/", tags=["System"])
def home():
    return {
        "app": "Pharmacy Inventory and Expiry Management System",
        "status": "online",
        "version": "1.0.0",
        "documentation": "/docs"
    }


@app.get("/db-health", tags=["System"])
def database_health():
    try:
        test_db_connection()
        return {
            "status": "healthy",
            "database": os.getenv("DB_NAME", "pharmacy_db"),
            "host": os.getenv("DB_HOST", "localhost"),
            "message": "MySQL database connection successfully established!"
        }
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"MySQL connection error: {str(e)}"
        )


# Register Module Routers
app.include_router(auth_router)
app.include_router(medicines_router)
app.include_router(categories_router)
app.include_router(batches_router)
app.include_router(suppliers_router)
app.include_router(purchases_router)
app.include_router(sales_router)
app.include_router(inventory_router)
app.include_router(alerts_router)
app.include_router(reports_router)
app.include_router(users_router)
