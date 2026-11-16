import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  Pill,
  Boxes,
  Truck,
  ShoppingCart,
  Receipt,
  CalendarClock,
  AlertTriangle,
  BarChart3,
  Users,
  LogOut,
  ShieldCheck,
  ChevronRight
} from 'lucide-react';

export default function Sidebar({ isOpen, setIsOpen }) {
  const { user, isAdmin, logout } = useAuth();

  const navItems = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'POS Billing & Sales', path: '/sales', icon: Receipt },
    { label: 'Medicines', path: '/medicines', icon: Pill },
    { label: 'Batch Inventory', path: '/batches', icon: Boxes },
    { label: 'Purchases & Stock In', path: '/purchases', icon: ShoppingCart },
    { label: 'Suppliers', path: '/suppliers', icon: Truck },
    { label: 'Expiry Alerts', path: '/alerts/expiry', icon: CalendarClock },
    { label: 'Low-Stock Alerts', path: '/alerts/low-stock', icon: AlertTriangle },
    { label: 'Reports & Analytics', path: '/reports', icon: BarChart3 },
  ];

  if (isAdmin) {
    navItems.push({ label: 'User & Staff Admin', path: '/users', icon: Users, adminOnly: true });
  }

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden backdrop-blur-xs"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 left-0 bottom-0 z-40 w-64 bg-slate-900 text-slate-300 flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20 font-bold">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white tracking-tight">Pharmaflow</h1>
              <p className="text-[10px] uppercase font-semibold text-emerald-400 tracking-wider">Inventory System</p>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Core Modules
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setIsOpen(false)}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`
                }
              >
                <div className="flex items-center space-x-3">
                  <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" />
                  <span>{item.label}</span>
                </div>
                {item.adminOnly && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded font-bold uppercase bg-purple-900/60 text-purple-300 border border-purple-700/50">
                    Admin
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>

        {/* User Footer Card */}
        <div className="p-3 border-t border-slate-800 bg-slate-950/40">
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/50">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center text-xs font-bold shrink-0 uppercase">
                {user?.username?.charAt(0) || 'U'}
              </div>
              <div className="min-w-0 text-left">
                <div className="text-xs font-bold text-white truncate">{user?.full_name || user?.username}</div>
                <div className="text-[10px] text-emerald-400 font-semibold uppercase">{user?.role}</div>
              </div>
            </div>
            <button
              onClick={logout}
              title="Logout"
              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-700/50 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
