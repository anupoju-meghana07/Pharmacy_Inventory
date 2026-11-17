import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMedicines, getAlerts, scanAlerts, resolveAlert } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  AlertTriangle,
  RefreshCw,
  ShoppingCart,
  Boxes,
  CheckCircle2,
  TrendingDown,
  Skull,
  ShieldAlert,
  Clock,
  Filter,
  ListFilter
} from 'lucide-react';

export default function LowStockAlertsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  // Active Tab: 'medicines' (Formulary shortages) or 'alerts' (Alert engine audit ledger)
  const [activeTab, setActiveTab] = useState('medicines');

  // Medicines Shortages State
  const [lowStockMedicines, setLowStockMedicines] = useState([]);
  const [totalMedicines, setTotalMedicines] = useState(0);
  const [medPage, setMedPage] = useState(1);
  const [medPageSize] = useState(15);

  // Alert Records State
  const [alertRecords, setAlertRecords] = useState([]);
  const [totalAlerts, setTotalAlerts] = useState(0);
  const [alertPage, setAlertPage] = useState(1);
  const [alertPageSize] = useState(15);
  const [alertTypeFilter, setAlertTypeFilter] = useState(''); // '', 'low_stock', 'out_of_stock'
  const [isResolvedFilter, setIsResolvedFilter] = useState('false'); // 'false', 'true', 'all'

  // Global State
  const [nearExpiryDays, setNearExpiryDays] = useState(90);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);

  // Summary Metrics
  const [metrics, setMetrics] = useState({
    outOfStockCount: 0,
    lowStockCount: 0,
    activeAlertsCount: 0,
    resolvedAlertsCount: 0,
  });

  const fetchMetrics = async () => {
    try {
      const [allMedsRes, activeAlertsRes, resolvedAlertsRes] = await Promise.all([
        getMedicines({ page: 1, page_size: 200, is_low_stock: true }),
        getAlerts({ page: 1, page_size: 100, is_resolved: false }),
        getAlerts({ page: 1, page_size: 100, is_resolved: true }),
      ]);

      const items = allMedsRes.items || [];
      const outOfStock = items.filter((m) => m.total_stock === 0).length;
      const lowStock = items.filter((m) => m.total_stock > 0 && m.total_stock <= m.reorder_threshold).length;

      const stockActive = (activeAlertsRes.items || []).filter(
        (a) => a.alert_type === 'low_stock' || a.alert_type === 'out_of_stock'
      ).length;

      const stockResolved = (resolvedAlertsRes.items || []).filter(
        (a) => a.alert_type === 'low_stock' || a.alert_type === 'out_of_stock'
      ).length;

      setMetrics({
        outOfStockCount: outOfStock,
        lowStockCount: lowStock,
        activeAlertsCount: stockActive,
        resolvedAlertsCount: stockResolved,
      });
    } catch {
      // Non-blocking metrics refresh
    }
  };

  const fetchLowStockMedicines = async () => {
    setIsLoading(true);
    try {
      const res = await getMedicines({
        page: medPage,
        page_size: medPageSize,
        is_low_stock: true,
      });
      setLowStockMedicines(res.items || []);
      setTotalMedicines(res.total || 0);
    } catch {
      showToast('Error loading low-stock items', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchAlertRecords = async () => {
    setIsLoading(true);
    try {
      const params = {
        page: alertPage,
        page_size: alertPageSize,
        alert_type: alertTypeFilter || undefined,
        is_resolved: isResolvedFilter === 'all' ? undefined : isResolvedFilter === 'true',
      };
      const res = await getAlerts(params);
      const stockOnly = (res.items || []).filter(
        (a) => a.alert_type === 'low_stock' || a.alert_type === 'out_of_stock'
      );
      setAlertRecords(stockOnly);
      setTotalAlerts(res.total || 0);
    } catch {
      showToast('Error loading stock alert records', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  useEffect(() => {
    if (activeTab === 'medicines') {
      fetchLowStockMedicines();
    } else {
      fetchAlertRecords();
    }
  }, [activeTab, medPage, alertPage, alertTypeFilter, isResolvedFilter]);

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const res = await scanAlerts(Number(nearExpiryDays));
      showToast(
        `Threshold scan complete (${nearExpiryDays}d near-expiry): ${res.new_alerts_registered} new alerts registered. Total active: ${res.total_active_alerts}.`,
        'success'
      );
      fetchMetrics();
      if (activeTab === 'medicines') {
        fetchLowStockMedicines();
      } else {
        fetchAlertRecords();
      }
    } catch {
      showToast('Scan execution failed.', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  const handleResolve = async (id) => {
    try {
      await resolveAlert(id);
      showToast('Stock alert marked as acknowledged and resolved.', 'success');
      fetchMetrics();
      fetchAlertRecords();
    } catch {
      showToast('Failed to resolve alert.', 'error');
    }
  };

  const totalMedPages = Math.ceil(totalMedicines / medPageSize);
  const totalAlertPages = Math.ceil(totalAlerts / alertPageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
              Inventory Safety Engine
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">Reorder Thresholds & Deficit Tracking</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Low-Stock & Reorder Alerts
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Identify medicines approaching depletion, prevent stockouts, audit resolved alerts, and trigger restock orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center space-x-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs text-slate-600 font-medium">Near Expiry:</span>
            <select
              value={nearExpiryDays}
              onChange={(e) => setNearExpiryDays(Number(e.target.value))}
              className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value={30}>30 Days</option>
              <option value={60}>60 Days</option>
              <option value={90}>90 Days</option>
              <option value={180}>180 Days</option>
              <option value={365}>365 Days</option>
            </select>
          </div>

          <button
            onClick={handleScan}
            disabled={isScanning}
            className="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Re-evaluate Levels</span>
          </button>
          <button
            onClick={() => navigate('/purchases')}
            className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Create Purchase Order</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center font-bold">
              <Skull className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-rose-950">{metrics.outOfStockCount}</div>
              <div className="text-[11px] font-semibold text-rose-700 uppercase">Completely Out of Stock</div>
            </div>
          </div>
          <span className="text-[10px] bg-rose-200 text-rose-800 font-bold px-2 py-0.5 rounded">Critical</span>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-amber-950">{metrics.lowStockCount}</div>
              <div className="text-[11px] font-semibold text-amber-700 uppercase">Below Safety Threshold</div>
            </div>
          </div>
          <span className="text-[10px] bg-amber-200 text-amber-800 font-bold px-2 py-0.5 rounded">Reorder</span>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-blue-950">{metrics.activeAlertsCount}</div>
              <div className="text-[11px] font-semibold text-blue-700 uppercase">Active Engine Alerts</div>
            </div>
          </div>
          <span className="text-[10px] bg-blue-200 text-blue-800 font-bold px-2 py-0.5 rounded">Unresolved</span>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-emerald-950">{metrics.resolvedAlertsCount}</div>
              <div className="text-[11px] font-semibold text-emerald-700 uppercase">Resolved / Replenished</div>
            </div>
          </div>
          <span className="text-[10px] bg-emerald-200 text-emerald-800 font-bold px-2 py-0.5 rounded">Audited</span>
        </div>
      </div>

      {/* Tab Switcher & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Navigation Tabs */}
        <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('medicines')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'medicines'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Formulary Deficits ({totalMedicines})
          </button>
          <button
            onClick={() => setActiveTab('alerts')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'alerts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Alert Engine Ledger ({totalAlerts})
          </button>
        </div>

        {/* Filters if on Alert Ledger tab */}
        {activeTab === 'alerts' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:w-44">
              <select
                value={alertTypeFilter}
                onChange={(e) => {
                  setAlertTypeFilter(e.target.value);
                  setAlertPage(1);
                }}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50"
              >
                <option value="">All Deficit Types</option>
                <option value="low_stock">Low Stock Warnings</option>
                <option value="out_of_stock">Out of Stock (Critical)</option>
              </select>
            </div>

            <div className="w-full sm:w-44">
              <select
                value={isResolvedFilter}
                onChange={(e) => {
                  setIsResolvedFilter(e.target.value);
                  setAlertPage(1);
                }}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50"
              >
                <option value="false">Active Only (Action Needed)</option>
                <option value="true">Resolved / Replenished</option>
                <option value="all">All Alerts (Complete History)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'medicines' ? (
        /* Tab 1: Formulary Shortages Table */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-3 px-5">Medicine & Formulation</th>
                  <th className="py-3 px-5">Category</th>
                  <th className="py-3 px-5 text-center">Current Stock</th>
                  <th className="py-3 px-5 text-center">Safety Reorder Level</th>
                  <th className="py-3 px-5 text-center">Quantity Deficit</th>
                  <th className="py-3 px-5 text-center">Stock Urgency</th>
                  <th className="py-3 px-5 text-right">Procurement Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <div className="w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-xs font-medium">Evaluating inventory reorder thresholds...</span>
                      </div>
                    </td>
                  </tr>
                ) : lowStockMedicines.length > 0 ? (
                  lowStockMedicines.map((med) => {
                    const deficit = Math.max(0, med.reorder_threshold - med.total_stock);
                    const isDepleted = med.total_stock === 0;
                    return (
                      <tr key={med.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-slate-900">{med.name}</div>
                          <div className="text-[11px] text-slate-500 font-medium">
                            {med.generic_name || med.brand || '—'}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-slate-600">
                          {med.category?.name || 'Unassigned'}
                        </td>
                        <td className="py-3.5 px-5 text-center font-bold font-mono text-sm">
                          <span className={isDepleted ? 'text-rose-600' : 'text-amber-700'}>
                            {med.total_stock}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-center font-mono text-slate-600">
                          {med.reorder_threshold} units
                        </td>
                        <td className="py-3.5 px-5 text-center font-bold font-mono text-rose-600">
                          -{deficit} units
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          <Badge variant={isDepleted ? 'critical' : 'warning'}>
                            {isDepleted ? 'STOCKOUT CRITICAL' : 'REORDER REQUIRED'}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            onClick={() => navigate('/purchases')}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg font-bold transition-colors cursor-pointer"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Restock Now</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 stroke-1" />
                      <p className="text-xs font-semibold text-slate-700">Healthy Stock Levels</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        All pharmaceutical formulations currently exceed their minimum reorder thresholds.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={medPage}
            totalPages={totalMedPages}
            totalItems={totalMedicines}
            pageSize={medPageSize}
            onPageChange={setMedPage}
          />
        </div>
      ) : (
        /* Tab 2: Alert Engine Audit Ledger Table */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-3 px-5">Severity</th>
                  <th className="py-3 px-5">Medicine Item</th>
                  <th className="py-3 px-5">Alert Type</th>
                  <th className="py-3 px-5">Message & Details</th>
                  <th className="py-3 px-5">Triggered Date</th>
                  <th className="py-3 px-5 text-center">Resolution State</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-xs font-medium">Loading stock deficit alert history...</span>
                      </div>
                    </td>
                  </tr>
                ) : alertRecords.length > 0 ? (
                  alertRecords.map((alert) => (
                    <tr key={alert.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3.5 px-5">
                        <Badge variant={alert.severity === 'critical' ? 'critical' : 'warning'}>
                          {alert.severity.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-900">
                          {alert.medicine_name || `Medicine #${alert.medicine_id}`}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 uppercase font-semibold text-[10px] text-slate-600">
                        {alert.alert_type.replace('_', ' ')}
                      </td>
                      <td className="py-3.5 px-5 max-w-md">
                        <p className="text-slate-800 leading-normal">{alert.message}</p>
                      </td>
                      <td className="py-3.5 px-5 text-slate-500 font-mono text-[11px]">
                        {new Date(alert.created_at).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        {alert.is_resolved ? (
                          <div className="inline-flex items-center space-x-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>RESOLVED</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center space-x-1 text-rose-700 bg-rose-50 px-2 py-0.5 rounded text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" />
                            <span>ACTIVE</span>
                          </div>
                        )}
                        {alert.resolved_at && (
                          <div className="text-[9px] text-slate-400 mt-0.5">
                            {new Date(alert.resolved_at).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {!alert.is_resolved ? (
                          <button
                            onClick={() => handleResolve(alert.id)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Acknowledge</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Archived</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 stroke-1" />
                      <p className="text-xs font-semibold text-slate-700">No Alert Records Found</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        There are currently no active or historical stock deficit alerts matching this filter.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={alertPage}
            totalPages={totalAlertPages}
            totalItems={totalAlerts}
            pageSize={alertPageSize}
            onPageChange={setAlertPage}
          />
        </div>
      )}
    </div>
  );
}
