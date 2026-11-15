import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.database import test_db_connection

app = FastAPI(
    title="Pharmacy Inventory and Expiry Management System API",
    description="Backend API for managing pharmacy medicines, batches, FEFO sales, and inventory alerts.",
    version="1.0.0"
)

# Configure CORS to allow requests from the React frontend dev server
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "app": "Pharmacy Inventory and Expiry Management System",
        "status": "online",
        "version": "1.0.0",
        "docs_url": "/docs"
    }


@app.get("/db-health")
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
