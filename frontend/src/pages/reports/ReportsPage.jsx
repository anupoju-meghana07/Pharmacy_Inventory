import React, { useState, useEffect } from 'react';
import {
  getSalesAnalytics,
  getPurchaseAnalytics,
  getMedicineVelocity,
  getInventorySummary,
  getSuppliersReport,
  getStockMovements,
  downloadSalesCsv,
  downloadInventoryCsv,
  downloadPurchasesCsv,
  downloadSuppliersCsv
} from '../../services/api';
import { useToast } from '../../context/ToastContext';
import StatCard from '../../components/common/StatCard';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  BarChart3,
  TrendingUp,
  Download,
  Calendar,
  DollarSign,
  Boxes,
  FileSpreadsheet,
  Activity,
  ArrowUpRight,
  RefreshCw,
  Truck,
  ShoppingCart,
  Receipt,
  AlertTriangle,
  Skull,
  Clock,
  Layers,
  Percent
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
  Bar,
  Legend
} from 'recharts';

export default function ReportsPage() {
  const { showToast } = useToast();

  // Active Report View
  const [activeTab, setActiveTab] = useState('sales'); // 'sales', 'purchases', 'inventory', 'velocity', 'suppliers'

  // Timeframe Filter
  const [periodDays, setPeriodDays] = useState(30);

  // Analytics Data States
  const [salesAnalytics, setSalesAnalytics] = useState(null);
  const [purchaseAnalytics, setPurchaseAnalytics] = useState(null);
  const [medicineVelocity, setMedicineVelocity] = useState(null);
  const [inventorySummary, setInventorySummary] = useState(null);
  const [suppliersReport, setSuppliersReport] = useState([]);

  // Stock Movements Ledger State
  const [movements, setMovements] = useState([]);
  const [totalMovements, setTotalMovements] = useState(0);
  const [movementsPage, setMovementsPage] = useState(1);
  const [movementTypeFilter, setMovementTypeFilter] = useState('');

  // Loading & Exporting States
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState({
    sales: false,
    inventory: false,
    purchases: false,
    suppliers: false,
  });

  const fetchReportsData = async () => {
    setIsLoading(true);
    try {
      const [salesData, purchaseData, velocityData, invData, supData, movementsData] = await Promise.all([
        getSalesAnalytics(periodDays),
        getPurchaseAnalytics(periodDays),
        getMedicineVelocity(10),
        getInventorySummary(),
        getSuppliersReport(),
        getStockMovements({
          page: movementsPage,
          page_size: 15,
          movement_type: movementTypeFilter || undefined,
        }),
      ]);

      setSalesAnalytics(salesData);
      setPurchaseAnalytics(purchaseData);
      setMedicineVelocity(velocityData);
      setInventorySummary(invData);
      setSuppliersReport(supData || []);
      setMovements(movementsData.items || []);
      setTotalMovements(movementsData.total || 0);
    } catch {
      showToast('Error loading reporting and analytics metrics.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReportsData();
  }, [periodDays, movementsPage, movementTypeFilter]);

  // Export Handlers
  const handleExport = async (type) => {
    setIsExporting((prev) => ({ ...prev, [type]: true }));
    try {
      let data, filename;
      const todayStr = new Date().toISOString().slice(0, 10);

      if (type === 'sales') {
        data = await downloadSalesCsv();
        filename = `sales_report_${todayStr}.csv`;
      } else if (type === 'inventory') {
        data = await downloadInventoryCsv();
        filename = `inventory_valuation_${todayStr}.csv`;
      } else if (type === 'purchases') {
        data = await downloadPurchasesCsv();
        filename = `purchases_report_${todayStr}.csv`;
      } else if (type === 'suppliers') {
        data = await downloadSuppliersCsv();
        filename = `suppliers_report_${todayStr}.csv`;
      }

      const blob = new Blob([data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast(`Exported ${type} CSV successfully.`, 'success');
    } catch {
      showToast(`Failed to export ${type} report.`, 'error');
    } finally {
      setIsExporting((prev) => ({ ...prev, [type]: false }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Business Intelligence
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">Reconciled Financial & Movement Ledger</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Reports & Inventory Analytics
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Audit daily, weekly & monthly sales, procurement history, stock valuations, fast/slow velocity, and supplier spend.
          </p>
        </div>

        {/* Timeframe & Multi-CSV Export Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Period Selector */}
          <div className="flex items-center space-x-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-300">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={periodDays}
              onChange={(e) => setPeriodDays(Number(e.target.value))}
              className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value={7}>Last 7 Days (Weekly)</option>
              <option value={14}>Last 14 Days</option>
              <option value={30}>Last 30 Days (Monthly)</option>
              <option value={90}>Last 90 Days (Quarterly)</option>
              <option value={365}>Last 365 Days (Annual)</option>
            </select>
          </div>

          {/* Export Buttons */}
          <button
            onClick={() => handleExport('sales')}
            disabled={isExporting.sales}
            className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExporting.sales ? (
              <RefreshCw className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>Sales CSV</span>
          </button>

          <button
            onClick={() => handleExport('inventory')}
            disabled={isExporting.inventory}
            className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExporting.inventory ? (
              <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-blue-600" />
            )}
            <span>Inventory CSV</span>
          </button>

          <button
            onClick={() => handleExport('purchases')}
            disabled={isExporting.purchases}
            className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExporting.purchases ? (
              <RefreshCw className="w-3.5 h-3.5 text-amber-600 animate-spin" />
            ) : (
              <ShoppingCart className="w-3.5 h-3.5 text-amber-600" />
            )}
            <span>Purchases CSV</span>
          </button>

          <button
            onClick={() => handleExport('suppliers')}
            disabled={isExporting.suppliers}
            className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExporting.suppliers ? (
              <RefreshCw className="w-3.5 h-3.5 text-purple-600 animate-spin" />
            ) : (
              <Truck className="w-3.5 h-3.5 text-purple-600" />
            )}
            <span>Vendors CSV</span>
          </button>
        </div>
      </div>

      {/* Global Financial Reconciliation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title={`Total Revenue (${periodDays}d)`}
          value={salesAnalytics ? `$${salesAnalytics.total_revenue?.toFixed(2)}` : '...'}
          subtext={`${salesAnalytics?.total_invoices || 0} completed invoices`}
          icon={DollarSign}
          variant="emerald"
        />
        <StatCard
          title={`Procurement Spend (${periodDays}d)`}
          value={purchaseAnalytics ? `$${purchaseAnalytics.total_spend?.toFixed(2)}` : '...'}
          subtext={`${purchaseAnalytics?.total_orders || 0} purchase orders placed`}
          icon={ShoppingCart}
          variant="purple"
        />
        <StatCard
          title="Stock Purchase Valuation"
          value={inventorySummary ? `$${inventorySummary.inventory_purchase_value?.toFixed(2)}` : '...'}
          subtext={`${inventorySummary?.total_stock_units || 0} active units in stock`}
          icon={Boxes}
          variant="blue"
        />
        <StatCard
          title="Near-Expiry Valuation"
          value={inventorySummary ? `$${(inventorySummary.near_expiry_valuation || 0).toFixed(2)}` : '...'}
          subtext={`${inventorySummary?.near_expiry_batches_count || 0} batches (<90d at risk)`}
          icon={AlertTriangle}
          variant={inventorySummary?.near_expiry_valuation > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          title="Expired Stock Loss"
          value={inventorySummary ? `$${inventorySummary.expired_inventory_loss?.toFixed(2)}` : '...'}
          subtext={`${inventorySummary?.expired_batches_count || 0} batches quarantined`}
          icon={Skull}
          variant={inventorySummary?.expired_inventory_loss > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Report View Tabs Navigation */}
      <div className="flex items-center space-x-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('sales')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
            activeTab === 'sales'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Sales & Revenue</span>
        </button>
        <button
          onClick={() => setActiveTab('purchases')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
            activeTab === 'purchases'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>Purchase History & Spend</span>
        </button>
        <button
          onClick={() => setActiveTab('inventory')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
            activeTab === 'inventory'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Inventory Valuations & Ledger</span>
        </button>
        <button
          onClick={() => setActiveTab('velocity')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
            activeTab === 'velocity'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Movement Velocity (Fast/Slow)</span>
        </button>
        <button
          onClick={() => setActiveTab('suppliers')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
            activeTab === 'suppliers'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Supplier Performance</span>
        </button>
      </div>

      {/* TAB 1: SALES & REVENUE REPORT */}
      {activeTab === 'sales' && (
        <div className="space-y-6">
          {/* Timeframe Comparison Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Daily Sales (Today)</span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                ${salesAnalytics?.today?.revenue?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {salesAnalytics?.today?.invoices || 0} completed invoices today
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Weekly Sales (Past 7 Days)</span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                ${salesAnalytics?.weekly?.revenue?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {salesAnalytics?.weekly?.invoices || 0} completed invoices
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Monthly Sales (Past 30 Days)</span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                ${salesAnalytics?.monthly?.revenue?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {salesAnalytics?.monthly?.invoices || 0} completed invoices
              </p>
            </div>
          </div>

          {/* Sales Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Daily Trend (2 cols) */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Daily Sales Revenue Timeline</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Aggregated revenue per day across selected period</p>
                </div>
                <Badge variant="success">${salesAnalytics?.total_revenue?.toFixed(2) || '0.00'}</Badge>
              </div>

              <div className="h-64 w-full">
                {salesAnalytics?.daily_trend?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={salesAnalytics.daily_trend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="areaRev" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        formatter={(val, name) => [`$${Number(val).toFixed(2)}`, 'Revenue']}
                        labelStyle={{ fontWeight: 'bold' }}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                      />
                      <Area type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2.5} fill="url(#areaRev)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                    No sales recorded in this timeframe.
                  </div>
                )}
              </div>
            </div>

            {/* Payment Methods Breakdown (1 col) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Payment Breakdown</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Distribution by payment method</p>
                </div>
              </div>

              <div className="h-64 w-full">
                {salesAnalytics?.payment_methods?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={salesAnalytics.payment_methods} margin={{ top: 10, right: 10, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="method" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        formatter={(val, name) => [`$${Number(val).toFixed(2)}`, 'Revenue']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                      />
                      <Bar dataKey="revenue" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                    No payment data recorded.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PURCHASES & PROCUREMENT SPEND */}
      {activeTab === 'purchases' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Purchase Spend Timeline */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Procurement Spend Timeline</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Daily purchase expenditure across selected period</p>
                </div>
                <Badge variant="purple">${purchaseAnalytics?.total_spend?.toFixed(2) || '0.00'}</Badge>
              </div>

              <div className="h-64 w-full">
                {purchaseAnalytics?.daily_trend?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={purchaseAnalytics.daily_trend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="areaSpend" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Spend']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                      />
                      <Area type="monotone" dataKey="spend" stroke="#8b5cf6" strokeWidth={2.5} fill="url(#areaSpend)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                    No procurement orders placed in this timeframe.
                  </div>
                )}
              </div>
            </div>

            {/* Top Suppliers by Spend */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Top Suppliers by Spend</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Highest vendor purchase expenditure</p>
                </div>
              </div>

              <div className="h-64 w-full">
                {purchaseAnalytics?.top_suppliers?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={purchaseAnalytics.top_suppliers} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="supplier_name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Spend']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                      />
                      <Bar dataKey="spend" fill="#a855f7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                    No vendor spend recorded yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INVENTORY VALUATION & AUDIT LEDGER */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {/* Detailed Valuation Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Purchase Cost Basis</span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                ${inventorySummary?.inventory_purchase_value?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Capital deployed across {inventorySummary?.total_stock_units || 0} non-expired units
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Retail Selling Value</span>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                ${inventorySummary?.inventory_selling_value?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Expected revenue at retail prices
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Potential Gross Profit</span>
              <div className="text-2xl font-black text-emerald-800 mt-1">
                ${inventorySummary?.potential_profit?.toFixed(2) || '0.00'}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Estimated margin: {(inventorySummary?.inventory_purchase_value > 0 ? ((inventorySummary.potential_profit / inventorySummary.inventory_purchase_value) * 100).toFixed(1) : 0)}%
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Near-Expiry Capital at Risk</span>
              <div className="text-2xl font-black text-amber-700 mt-1">
                ${(inventorySummary?.near_expiry_valuation || 0).toFixed(2)}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {inventorySummary?.near_expiry_batches_count || 0} batch lots expiring within 90 days
              </p>
            </div>
          </div>

          {/* Stock Movements Ledger Table (Audit Trail) */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs space-y-3 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Stock Movements & Audit Ledger</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Immutable historical trace of every inventory addition, deduction, adjustment, and disposal
                </p>
              </div>

              <div className="w-full sm:w-48">
                <select
                  value={movementTypeFilter}
                  onChange={(e) => {
                    setMovementTypeFilter(e.target.value);
                    setMovementsPage(1);
                  }}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50 uppercase font-semibold"
                >
                  <option value="">All Movement Types</option>
                  <option value="purchase">Purchases (Inflow)</option>
                  <option value="sale">Sales (Outflow)</option>
                  <option value="adjustment">Adjustments</option>
                  <option value="return">Returns</option>
                  <option value="expired_disposal">Expired Disposal</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                    <th className="py-2.5 px-4">Date / Time</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Medicine & Batch</th>
                    <th className="py-2.5 px-4 text-center">Quantity Delta</th>
                    <th className="py-2.5 px-4 text-center">Balance After</th>
                    <th className="py-2.5 px-4">Reference Invoice</th>
                    <th className="py-2.5 px-4">Staff / User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Loading ledger movements...
                      </td>
                    </tr>
                  ) : movements.length > 0 ? (
                    movements.map((m) => {
                      const isPositive = m.quantity > 0;
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-4 text-slate-600 font-mono">
                            {new Date(m.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                          </td>
                          <td className="py-2.5 px-4 uppercase font-bold text-[10px]">
                            <span
                              className={`px-2 py-0.5 rounded-md ${
                                m.movement_type === 'purchase'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : m.movement_type === 'sale'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {m.movement_type}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-slate-900">{m.medicine_name || `Med #${m.medicine_id}`}</div>
                            <div className="text-[10px] text-slate-400 font-mono">Batch #{m.batch_number || m.batch_id}</div>
                          </td>
                          <td className="py-2.5 px-4 text-center font-bold font-mono">
                            <span className={isPositive ? 'text-emerald-700' : 'text-rose-600'}>
                              {isPositive ? `+${m.quantity}` : m.quantity}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-center font-mono font-bold text-slate-900">
                            {m.balance_after}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">
                            {m.reference_id || '—'}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {m.user?.full_name || m.user?.username || 'System'}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No movements recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              page={movementsPage}
              totalPages={Math.ceil(totalMovements / 15)}
              totalItems={totalMovements}
              pageSize={15}
              onPageChange={setMovementsPage}
            />
          </div>
        </div>
      )}

      {/* TAB 4: MOVEMENT VELOCITY (FAST/SLOW MOVING MEDICINES) */}
      {activeTab === 'velocity' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Fast-Moving Medicines */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Fast-Moving Medicines (Top Turnover)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Highest sales volume and revenue generation</p>
                </div>
                <Badge variant="primary">High Demand</Badge>
              </div>

              <div className="h-72 w-full">
                {medicineVelocity?.fast_moving?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={medicineVelocity.fast_moving} margin={{ top: 10, right: 10, left: 0, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="medicine_name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(val, name) => [val, name === 'units_sold' ? 'Units Sold' : 'Revenue']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                      />
                      <Bar dataKey="units_sold" fill="#10b981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                    No sales velocity data recorded yet.
                  </div>
                )}
              </div>
            </div>

            {/* Slow-Moving / Dead Stock Candidates */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Slow-Moving Medicines (Low Turnover)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Items with 0 or minimal sales requiring discount or phase-out</p>
                </div>
                <Badge variant="warning">Low Demand</Badge>
              </div>

              <div className="h-72 w-full">
                {medicineVelocity?.slow_moving?.length > 0 ? (
                  <div className="overflow-y-auto max-h-64 border border-slate-100 rounded-xl">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                          <th className="py-2 px-3">Medicine Name</th>
                          <th className="py-2 px-3 text-center">Units Sold</th>
                          <th className="py-2 px-3 text-right">Revenue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {medicineVelocity.slow_moving.map((m) => (
                          <tr key={m.medicine_id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-semibold text-slate-900">{m.medicine_name}</td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-500">{m.units_sold}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-500">${m.revenue.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                    All formulations have recorded positive turnover.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SUPPLIER PERFORMANCE REPORT */}
      {activeTab === 'suppliers' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Cross-Supplier Procurement Matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparative analysis of vendor procurement spend, orders fulfilled, active stock, and expired batch lots.
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-3 px-4">Supplier Name</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4 text-center">Orders Fulfilled</th>
                  <th className="py-3 px-4 text-right">Total Spend ($)</th>
                  <th className="py-3 px-4 text-center">Batches Supplied</th>
                  <th className="py-3 px-4 text-center">Active Stock Units</th>
                  <th className="py-3 px-4 text-center">Expired Batches</th>
                  <th className="py-3 px-4 text-center">Vendor Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliersReport.length > 0 ? (
                  suppliersReport.map((sup) => (
                    <tr key={sup.supplier_id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{sup.supplier_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">ID #{sup.supplier_id}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{sup.contact_person}</div>
                        <div className="text-[10px] text-slate-400">{sup.phone}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-slate-800">
                        {sup.total_orders}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        ${sup.total_spend?.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-slate-700">
                        {sup.batches_supplied}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-emerald-700">
                        {sup.active_stock_units}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold">
                        <span className={sup.expired_batches_count > 0 ? 'text-rose-600' : 'text-slate-400'}>
                          {sup.expired_batches_count}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={sup.expired_batches_count > 0 ? 'warning' : 'success'}>
                          {sup.expired_batches_count > 0 ? 'Review Expiries' : 'Reliable'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      No supplier records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
