import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getInventorySummary,
  getSalesAnalytics,
  getSales,
  getAlerts,
  scanAlerts,
  resolveAlert
} from '../services/api';
import { useToast } from '../context/ToastContext';
import StatCard from '../components/common/StatCard';
import Badge from '../components/common/Badge';
import {
  Pill,
  Boxes,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  CalendarClock,
  Skull,
  Receipt,
  ShoppingCart,
  Plus,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar
} from 'recharts';

export default function Dashboard() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [inventory, setInventory] = useState(null);
  const [salesAnalytics, setSalesAnalytics] = useState(null);
  const [recentSales, setRecentSales] = useState([]);
  const [urgentAlerts, setUrgentAlerts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);

  const fetchDashboardData = async () => {
    setIsLoading(true);
    try {
      const [invData, salesData, salesList, alertsList] = await Promise.all([
        getInventorySummary(),
        getSalesAnalytics(14),
        getSales({ page: 1, page_size: 5 }),
        getAlerts({ is_resolved: false, page: 1, page_size: 4 })
      ]);

      setInventory(invData);
      setSalesAnalytics(salesData);
      setRecentSales(salesList.items || []);
      setUrgentAlerts(alertsList.items || []);
    } catch (err) {
      showToast('Error loading live dashboard metrics.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleRunAlertScan = async () => {
    setIsScanning(true);
    try {
      const res = await scanAlerts(90);
      showToast(`Scan complete: ${res.new_alerts_registered} new alerts registered.`, 'success');
      fetchDashboardData();
    } catch (err) {
      showToast('Alert scanning failed.', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  const handleQuickResolve = async (e, alertId) => {
    e.stopPropagation();
    try {
      await resolveAlert(alertId);
      showToast('Alert marked as resolved.', 'success');
      fetchDashboardData();
    } catch {
      showToast('Failed to resolve alert.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <Badge variant="primary">Real-time System Status</Badge>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">Auto-synced with MySQL Database</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1.5">
            Pharmacy Operations Dashboard
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Monitor inventory health, FEFO dispensing queues, daily revenue, and expiration alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleRunAlertScan}
            disabled={isScanning}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Scan Expiries</span>
          </button>
          <button
            onClick={() => navigate('/purchases')}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-slate-600" />
            <span>Record Purchase</span>
          </button>
          <button
            onClick={() => navigate('/sales')}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>New Sale (POS)</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Medicines"
          value={inventory ? inventory.total_medicines : '...'}
          subtext="Active pharmaceutical formulations"
          icon={Pill}
          variant="blue"
          onClick={() => navigate('/medicines')}
        />
        <StatCard
          title="Available Stock"
          value={inventory ? `${inventory.total_stock_units} Units` : '...'}
          subtext={`Valuation: $${inventory?.inventory_selling_value?.toFixed(2) || '0.00'}`}
          icon={Boxes}
          variant="emerald"
          onClick={() => navigate('/batches')}
        />
        <StatCard
          title="Today's Sales"
          value={salesAnalytics ? `$${(salesAnalytics.today?.revenue ?? 0).toFixed(2)}` : '...'}
          subtext={`${salesAnalytics?.today?.invoices || 0} completed invoices today`}
          icon={TrendingUp}
          variant="purple"
          badgeText="Today"
          onClick={() => navigate('/reports')}
        />
        <StatCard
          title="Inventory Valuation"
          value={inventory ? `$${inventory.inventory_purchase_value?.toFixed(2)}` : '...'}
          subtext={`Est. Profit Margin: $${inventory?.potential_profit?.toFixed(2) || '0.00'}`}
          icon={DollarSign}
          variant="emerald"
        />
      </div>

      {/* Operational Watchlist Banner (Expiry & Low-Stock Alerts) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => navigate('/alerts/low-stock')}
          className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-4 flex items-center justify-between cursor-pointer hover:bg-amber-100/60 transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-amber-950">
                {inventory?.low_stock_medicines_count || 0}
              </div>
              <div className="text-xs font-semibold text-amber-800">Low-Stock Medicines</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-amber-600" />
        </div>

        <div
          onClick={() => navigate('/alerts/expiry')}
          className="bg-blue-50/70 border border-blue-200/90 rounded-2xl p-4 flex items-center justify-between cursor-pointer hover:bg-blue-100/60 transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center font-bold">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-blue-950">
                {inventory?.near_expiry_batches_count || 0}
              </div>
              <div className="text-xs font-semibold text-blue-800">Near-Expiry Batches (&lt;90d)</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-blue-600" />
        </div>

        <div
          onClick={() => navigate('/alerts/expiry')}
          className="bg-rose-50/70 border border-rose-200/90 rounded-2xl p-4 flex items-center justify-between cursor-pointer hover:bg-rose-100/60 transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center font-bold">
              <Skull className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-rose-950">
                {inventory?.expired_batches_count || 0}
              </div>
              <div className="text-xs font-semibold text-rose-800">
                Expired Batches (${inventory?.expired_inventory_loss?.toFixed(2) || '0.00'})
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-rose-600" />
        </div>
      </div>

      {/* Main Charts & Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales Trend Chart (2 columns) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">14-Day Sales Revenue Trend</h3>
              <p className="text-xs text-slate-500 mt-0.5">Daily completed invoice revenue</p>
            </div>
            <Badge variant="success">Completed Invoices</Badge>
          </div>

          <div className="h-64 w-full">
            {salesAnalytics?.daily_trend?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={salesAnalytics.daily_trend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(val) => `$${val}`} />
                  <Tooltip
                    formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Revenue']}
                    labelStyle={{ fontWeight: 'bold', color: '#0f172a' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorRevenue)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-2">
                <Receipt className="w-8 h-8 stroke-1" />
                <p className="text-xs">No completed sales recorded in the past 14 days yet.</p>
              </div>
            )}
          </div>
        </div>

        {/* Urgent Alerts Widget */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">Urgent Alerts</h3>
              <div className="flex items-center space-x-2 text-xs">
                <button
                  onClick={() => navigate('/alerts/low-stock')}
                  className="text-amber-600 font-semibold hover:underline"
                >
                  Low Stock
                </button>
                <span className="text-slate-300">•</span>
                <button
                  onClick={() => navigate('/alerts/expiry')}
                  className="text-emerald-600 font-semibold hover:underline"
                >
                  Expiry
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {urgentAlerts.length > 0 ? (
                urgentAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    onClick={() => {
                      if (alert.alert_type === 'low_stock' || alert.alert_type === 'out_of_stock') {
                        navigate('/alerts/low-stock');
                      } else {
                        navigate('/alerts/expiry');
                      }
                    }}
                    className={`p-3 rounded-xl border text-xs leading-relaxed cursor-pointer hover:shadow-xs transition-all ${
                      alert.severity === 'critical'
                        ? 'bg-rose-50/70 border-rose-200 text-rose-900 hover:bg-rose-100/60'
                        : 'bg-amber-50/70 border-amber-200 text-amber-900 hover:bg-amber-100/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold uppercase tracking-wide text-[10px]">
                        {alert.alert_type.replace('_', ' ')}
                      </span>
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] opacity-70">
                          {new Date(alert.created_at).toLocaleDateString()}
                        </span>
                        <button
                          onClick={(e) => handleQuickResolve(e, alert.id)}
                          title="Acknowledge & Resolve Alert"
                          className="p-1 rounded-md bg-white/80 hover:bg-white text-slate-600 hover:text-emerald-600 shadow-2xs transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        </button>
                      </div>
                    </div>
                    <p className="font-medium">{alert.message}</p>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center flex flex-col items-center justify-center text-slate-400 space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                  <p className="text-xs font-semibold text-slate-700">All inventory alerts resolved</p>
                  <p className="text-[11px] text-slate-400">Stock thresholds and expiry dates within acceptable ranges.</p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Configured near-expiry: 90 days</span>
            <button
              onClick={handleRunAlertScan}
              className="text-emerald-600 font-semibold hover:underline"
            >
              Re-scan now
            </button>
          </div>
        </div>
      </div>

      {/* Recent Sales Transactions */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Recent Sales Transactions</h3>
            <p className="text-xs text-slate-500 mt-0.5">Latest sales processed at POS</p>
          </div>
          <button
            onClick={() => navigate('/sales')}
            className="text-xs text-emerald-600 font-semibold hover:underline flex items-center space-x-1"
          >
            <span>All Transactions</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-3 px-6">Invoice #</th>
                <th className="py-3 px-6">Date & Time</th>
                <th className="py-3 px-6">Customer</th>
                <th className="py-3 px-6">Payment</th>
                <th className="py-3 px-6">Status</th>
                <th className="py-3 px-6 text-right">Total Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentSales.length > 0 ? (
                recentSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-6 font-mono font-bold text-slate-900">
                      {sale.invoice_number}
                    </td>
                    <td className="py-3.5 px-6 text-slate-600">
                      {new Date(sale.sale_date).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td className="py-3.5 px-6 font-medium text-slate-800">
                      {sale.customer_name || 'Walk-in'}
                    </td>
                    <td className="py-3.5 px-6 uppercase font-semibold text-slate-600">
                      {sale.payment_method}
                    </td>
                    <td className="py-3.5 px-6">
                      <Badge variant={sale.status === 'completed' ? 'success' : 'warning'}>
                        {sale.status}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-6 text-right font-bold text-slate-900">
                      ${Number(sale.total_amount).toFixed(2)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No sales recorded yet. Click "New Sale (POS)" to process your first order.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
