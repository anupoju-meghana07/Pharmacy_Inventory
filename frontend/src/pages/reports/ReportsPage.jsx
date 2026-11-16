import React, { useState, useEffect } from 'react';
import {
  getSalesAnalytics,
  getMedicineVelocity,
  getInventorySummary,
  getStockMovements,
  downloadSalesCsv,
  downloadInventoryCsv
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
  RefreshCw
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

  const [periodDays, setPeriodDays] = useState(30);
  const [salesAnalytics, setSalesAnalytics] = useState(null);
  const [medicineVelocity, setMedicineVelocity] = useState(null);
  const [inventorySummary, setInventorySummary] = useState(null);

  // Stock Movements Ledger State
  const [movements, setMovements] = useState([]);
  const [totalMovements, setTotalMovements] = useState(0);
  const [movementsPage, setMovementsPage] = useState(1);
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isExportingSales, setIsExportingSales] = useState(false);
  const [isExportingInv, setIsExportingInv] = useState(false);

  const fetchReportsData = async () => {
    setIsLoading(true);
    try {
      const [salesData, velocityData, invData, movementsData] = await Promise.all([
        getSalesAnalytics(periodDays),
        getMedicineVelocity(8),
        getInventorySummary(),
        getStockMovements({
          page: movementsPage,
          page_size: 15,
          movement_type: movementTypeFilter || undefined,
        }),
      ]);

      setSalesAnalytics(salesData);
      setMedicineVelocity(velocityData);
      setInventorySummary(invData);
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

  const handleDownloadSalesCsv = async () => {
    try {
      setIsExportingSales(true);
      const data = await downloadSalesCsv();
      const blob = new Blob([data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `sales_report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('Sales CSV downloaded successfully.', 'success');
    } catch {
      showToast('Failed to generate sales CSV report.', 'error');
    } finally {
      setIsExportingSales(false);
    }
  };

  const handleDownloadInventoryCsv = async () => {
    try {
      setIsExportingInv(true);
      const data = await downloadInventoryCsv();
      const blob = new Blob([data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `inventory_report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('Inventory CSV downloaded successfully.', 'success');
    } catch {
      showToast('Failed to generate inventory CSV report.', 'error');
    } finally {
      setIsExportingInv(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Business Intelligence
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">Financial & Movement Analytics</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Reports & Inventory Analytics
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Analyze daily sales revenue, stock turnover velocity, inventory valuation, and download CSV audit logs.
          </p>
        </div>

        {/* Period Selector & CSV Downloads */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={periodDays}
            onChange={(e) => setPeriodDays(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50 font-semibold"
          >
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>

          <button
            onClick={handleDownloadSalesCsv}
            disabled={isExportingSales}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExportingSales ? (
              <RefreshCw className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>{isExportingSales ? 'Exporting...' : 'Sales CSV'}</span>
          </button>

          <button
            onClick={handleDownloadInventoryCsv}
            disabled={isExportingInv}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExportingInv ? (
              <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-blue-600" />
            )}
            <span>{isExportingInv ? 'Exporting...' : 'Inventory CSV'}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title={`Total Revenue (${periodDays}d)`}
          value={salesAnalytics ? `$${salesAnalytics.total_revenue?.toFixed(2)}` : '...'}
          subtext={`Generated across ${salesAnalytics?.total_invoices || 0} completed invoices`}
          icon={DollarSign}
          variant="purple"
        />
        <StatCard
          title="Stock Purchase Valuation"
          value={inventorySummary ? `$${inventorySummary.inventory_purchase_value?.toFixed(2)}` : '...'}
          subtext={`${inventorySummary?.total_stock_units || 0} total units in stock`}
          icon={Boxes}
          variant="blue"
        />
        <StatCard
          title="Stock Retail Valuation"
          value={inventorySummary ? `$${inventorySummary.inventory_selling_value?.toFixed(2)}` : '...'}
          subtext={`Est. Margin: $${inventorySummary?.potential_profit?.toFixed(2) || '0.00'}`}
          icon={TrendingUp}
          variant="emerald"
        />
        <StatCard
          title="Wastage / Expired Loss"
          value={inventorySummary ? `$${inventorySummary.expired_inventory_loss?.toFixed(2)}` : '...'}
          subtext={`${inventorySummary?.expired_batches_count || 0} expired batch lots`}
          icon={BarChart3}
          variant={inventorySummary?.expired_inventory_loss > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Revenue Trends */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Daily Sales Revenue Trend</h3>
              <p className="text-xs text-slate-500 mt-0.5">Timeline of sales revenue across the selected period</p>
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
                    formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Revenue']}
                    labelStyle={{ fontWeight: 'bold' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2.5} fill="url(#areaRev)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                No revenue records in this timeframe.
              </div>
            )}
          </div>
        </div>

        {/* Chart 2: Fast-Moving Medicines Velocity */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Top Moving Medicines</h3>
              <p className="text-xs text-slate-500 mt-0.5">Highest volume sales dispensing</p>
            </div>
            <Badge variant="primary">Dispensed Units</Badge>
          </div>

          <div className="h-64 w-full">
            {medicineVelocity?.fast_moving?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={medicineVelocity.fast_moving} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="medicine_name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-15} textAnchor="end" />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val, name) => [val, name === 'units_sold' ? 'Units Sold' : name]}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                  />
                  <Bar dataKey="units_sold" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                No velocity data recorded yet.
              </div>
            )}
          </div>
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
  );
}
