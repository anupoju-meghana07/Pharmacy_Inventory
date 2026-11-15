import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import { 
  Activity, 
  Database, 
  Server, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  Layers, 
  RefreshCw,
  Box,
  FileCheck,
  LogOut,
  User as UserIcon,
  Shield
} from 'lucide-react';
import { checkBackendHealth, checkDatabaseHealth } from './services/api';

function Dashboard() {
  const { user, logout, isAdmin } = useAuth();
  const [backendStatus, setBackendStatus] = useState({ loading: true, data: null, error: null });
  const [dbStatus, setDbStatus] = useState({ loading: true, data: null, error: null });
  const [lastChecked, setLastChecked] = useState(null);

  const runDiagnostics = async () => {
    setBackendStatus({ loading: true, data: null, error: null });
    setDbStatus({ loading: true, data: null, error: null });

    try {
      const bData = await checkBackendHealth();
      setBackendStatus({ loading: false, data: bData, error: null });
    } catch (err) {
      setBackendStatus({ 
        loading: false, 
        data: null, 
        error: err.message || 'Unable to connect to FastAPI backend on http://localhost:8000' 
      });
    }

    try {
      const dData = await checkDatabaseHealth();
      setDbStatus({ loading: false, data: dData, error: null });
    } catch (err) {
      setDbStatus({ 
        loading: false, 
        data: null, 
        error: err.response?.data?.detail || err.message || 'Database connection error' 
      });
    }

    setLastChecked(new Date().toLocaleTimeString());
  };

  useEffect(() => {
    runDiagnostics();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-md">
              <Box className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Pharmaflow Inventory
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                Enterprise Pharmacy Management
              </p>
            </div>
          </div>

          {/* User Profile & Actions */}
          <div className="flex items-center space-x-4">
            <button
              onClick={runDiagnostics}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${backendStatus.loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Check Health</span>
            </button>

            {/* User Badge */}
            <div className="flex items-center space-x-2.5 bg-slate-100/80 px-3 py-1.5 rounded-xl border border-slate-200">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-xs font-bold uppercase">
                {user?.username?.charAt(0) || 'U'}
              </div>
              <div className="text-left hidden sm:block">
                <div className="text-xs font-bold text-slate-900 leading-tight flex items-center space-x-1">
                  <span>{user?.full_name || user?.username}</span>
                  {isAdmin ? (
                    <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-purple-100 text-purple-700">
                      ADMIN
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-blue-100 text-blue-700">
                      STAFF
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">{user?.email}</div>
              </div>
            </div>

            {/* Logout Button */}
            <button
              onClick={logout}
              title="Logout"
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-8 flex-1 w-full space-y-8">
        {/* Status Banner */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 uppercase tracking-wide">
                  Authenticated Session
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                  JWT Secured
                </span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mt-2">
                System Status & Role Security Operational
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Logged in as <strong className="text-slate-800">{user?.full_name}</strong> ({user?.role?.toUpperCase()}). Access tokens are verified on all API calls.
              </p>
            </div>
            {lastChecked && (
              <div className="text-right text-xs text-slate-500">
                Last checked: <span className="font-semibold text-slate-700">{lastChecked}</span>
              </div>
            )}
          </div>
        </div>

        {/* 3 Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Auth Session */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-purple-50 text-purple-600 rounded-lg">
                  <Shield className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-slate-900">Security & Session</h3>
              </div>
              <span className="flex items-center text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                Active
              </span>
            </div>
            <div className="text-xs text-slate-600 space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-100 font-mono">
              <div>• User: <span className="font-bold text-slate-800">{user?.username}</span></div>
              <div>• Role: <span className="font-bold text-emerald-700 uppercase">{user?.role}</span></div>
              <div>• Algorithm: <span className="font-bold text-slate-800">HS256 (JWT)</span></div>
              <div>• Token Auto-Refresh: <span className="font-bold text-slate-800">Enabled</span></div>
            </div>
          </div>

          {/* Card 2: Backend */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Server className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-slate-900">FastAPI Backend</h3>
              </div>
              {backendStatus.loading ? (
                <span className="text-xs text-slate-500">Testing...</span>
              ) : backendStatus.error ? (
                <span className="flex items-center text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  <AlertCircle className="w-3.5 h-3.5 mr-1" />
                  Offline
                </span>
              ) : (
                <span className="flex items-center text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  Online
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600 space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-100 font-mono">
              <div>• Target: <span className="font-bold text-slate-800">http://localhost:8000</span></div>
              <div>• CORS: <span className="font-bold text-emerald-700">Configured</span></div>
              <div>• Endpoints: <span className="font-bold text-slate-800">29 OpenAPI Routes</span></div>
              <div>• Docs: <a href="http://localhost:8000/docs" target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">/docs</a></div>
            </div>
          </div>

          {/* Card 3: MySQL */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg">
                  <Database className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-slate-900">MySQL Database</h3>
              </div>
              {dbStatus.loading ? (
                <span className="text-xs text-slate-500">Testing...</span>
              ) : dbStatus.error ? (
                <span className="flex items-center text-xs font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                  <AlertCircle className="w-3.5 h-3.5 mr-1" />
                  Failed
                </span>
              ) : (
                <span className="flex items-center text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  Connected
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600 space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-100 font-mono">
              <div>• Engine: <span className="font-bold text-slate-800">MySQL 8 / PyMySQL</span></div>
              <div>• Database: <span className="font-bold text-slate-800">pharmacy_db</span></div>
              <div>• Tables: <span className="font-bold text-slate-800">11 Relational Tables</span></div>
              <div>• Status: <span className="font-bold text-emerald-600">{dbStatus.data?.status || 'Connected'}</span></div>
            </div>
          </div>
        </div>

        {/* Security & RBAC Summary */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>Role-Based Access Control Matrix (RBAC)</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-semibold">
                  <th className="py-2.5 px-4">Module / Functionality</th>
                  <th className="py-2.5 px-4">Pharmacist / Staff</th>
                  <th className="py-2.5 px-4">Administrator</th>
                  <th className="py-2.5 px-4">Protection Method</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">User & Staff Management (/api/users)</td>
                  <td className="py-2.5 px-4 text-rose-600 font-semibold">Denied (403 Forbidden)</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Full Access (CRUD)</td>
                  <td className="py-2.5 px-4 text-slate-500">require_admin dependency</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">Medicine & Category Deletion</td>
                  <td className="py-2.5 px-4 text-rose-600 font-semibold">Denied (403 Forbidden)</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Full Access</td>
                  <td className="py-2.5 px-4 text-slate-500">require_admin dependency</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">Point-of-Sale Checkout & Billing</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Allowed</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Allowed</td>
                  <td className="py-2.5 px-4 text-slate-500">require_pharmacist_or_admin</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">Purchase Recording & Batch Intake</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Allowed</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Allowed</td>
                  <td className="py-2.5 px-4 text-slate-500">require_pharmacist_or_admin</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">Inventory & Expiry Reports</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Allowed</td>
                  <td className="py-2.5 px-4 text-emerald-600 font-semibold">Allowed</td>
                  <td className="py-2.5 px-4 text-slate-500">JWT Token verification</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 px-6 text-center text-xs text-slate-500">
        Pharmaflow Inventory & Expiry Management System • Security & Authentication Active
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
