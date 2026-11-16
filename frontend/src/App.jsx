import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import MedicinesPage from './pages/medicines/MedicinesPage';
import BatchesPage from './pages/batches/BatchesPage';
import SuppliersPage from './pages/suppliers/SuppliersPage';
import PurchasesPage from './pages/purchases/PurchasesPage';
import SalesPage from './pages/sales/SalesPage';
import ExpiryAlertsPage from './pages/alerts/ExpiryAlertsPage';
import LowStockAlertsPage from './pages/alerts/LowStockAlertsPage';
import ReportsPage from './pages/reports/ReportsPage';
import UsersPage from './pages/users/UsersPage';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Route */}
            <Route path="/login" element={<Login />} />

            {/* Protected Enterprise Dashboard & Modules */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              {/* Dashboard */}
              <Route index element={<Dashboard />} />

              {/* Medicine Management */}
              <Route path="medicines" element={<MedicinesPage />} />

              {/* Batch Management */}
              <Route path="batches" element={<BatchesPage />} />

              {/* Supplier Management */}
              <Route path="suppliers" element={<SuppliersPage />} />

              {/* Purchase Management */}
              <Route path="purchases" element={<PurchasesPage />} />

              {/* Point of Sale & Billing */}
              <Route path="sales" element={<SalesPage />} />

              {/* Alerts */}
              <Route path="alerts/expiry" element={<ExpiryAlertsPage />} />
              <Route path="alerts/low-stock" element={<LowStockAlertsPage />} />

              {/* Reports & Analytics */}
              <Route path="reports" element={<ReportsPage />} />

              {/* User Management (Admin Only) */}
              <Route
                path="users"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
