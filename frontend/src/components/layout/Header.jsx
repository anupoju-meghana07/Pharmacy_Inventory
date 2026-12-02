import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getAlerts } from '../../services/api';
import {
  Menu,
  Bell,
  Receipt,
  LogOut,
  User as UserIcon,
  Shield,
  Clock
} from 'lucide-react';

export default function Header({ setIsSidebarOpen }) {
  const { user, isAdmin, logout } = useAuth();
  const [activeAlertsCount, setActiveAlertsCount] = useState(0);
  const [currentTime, setCurrentTime] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    };
    updateClock();
    const interval = setInterval(updateClock, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    getAlerts({ is_resolved: false, page_size: 1 })
      .then((res) => setActiveAlertsCount(res.total || 0))
      .catch(() => {});
  }, [location.pathname]);

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/') return 'Executive Dashboard';
    if (path.startsWith('/sales')) return 'POS Billing & Checkout';
    if (path.startsWith('/medicines')) return 'Medicine Catalog';
    if (path.startsWith('/batches')) return 'Batch-Level Inventory';
    if (path.startsWith('/purchases')) return 'Purchase Records & Stock In';
    if (path.startsWith('/suppliers')) return 'Supplier Directory';
    if (path.startsWith('/alerts/expiry')) return 'Expiry Date Alerts & Quarantine';
    if (path.startsWith('/alerts/low-stock')) return 'Low-Stock & Reorder Alerts';
    if (path.startsWith('/reports')) return 'Sales & Inventory Reports';
    if (path.startsWith('/users')) return 'Staff & User Administration';
    return 'Pharmacy Management';
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      {/* Left: Mobile Toggle & Page Title */}
      <div className="flex items-center space-x-3">
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 lg:hidden focus:outline-none"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-base font-bold text-slate-900">{getPageTitle()}</h2>
          <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-medium hidden sm:flex">
            <span>Pharmaflow v1.0</span>
            <span>•</span>
            <span className="flex items-center space-x-1">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{currentTime}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Right: Quick Actions & Profile */}
      <div className="flex items-center space-x-3">
        {/* Quick New Sale Button */}
        {location.pathname !== '/sales' && (
          <button
            onClick={() => navigate('/sales')}
            className="hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>New Sale</span>
          </button>
        )}

        {/* Alert Bell Badge */}
        <button
          onClick={() => navigate('/alerts/expiry')}
          title="Active Alerts"
          className="relative p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Bell className="w-5 h-5" />
          {activeAlertsCount > 0 && (
            <span className="absolute top-1 right-1 flex items-center justify-center w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full animate-pulse">
              {activeAlertsCount > 9 ? '9+' : activeAlertsCount}
            </span>
          )}
        </button>

        {/* Profile Pill */}
        <div className="flex items-center space-x-2 pl-2 border-l border-slate-200">
          <div className="text-right hidden md:block">
            <div className="text-xs font-bold text-slate-900 leading-tight">
              {user?.full_name || user?.username}
            </div>
            <div className="text-[10px] font-semibold text-emerald-600 uppercase">
              {user?.role}
            </div>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold uppercase border border-emerald-200">
            {user?.username?.charAt(0) || 'U'}
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer ml-1"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
