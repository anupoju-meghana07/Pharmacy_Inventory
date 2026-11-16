import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMedicines, getAlerts, scanAlerts } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  AlertTriangle,
  RefreshCw,
  ShoppingCart,
  Boxes,
  CheckCircle2,
  TrendingDown
} from 'lucide-react';

export default function LowStockAlertsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [lowStockMedicines, setLowStockMedicines] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);

  const fetchLowStockList = async () => {
    setIsLoading(true);
    try {
      const res = await getMedicines({
        page,
        page_size: pageSize,
        is_low_stock: true,
      });
      setLowStockMedicines(res.items || []);
      setTotalItems(res.total || 0);
    } catch {
      showToast('Error loading low-stock items', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLowStockList();
  }, [page]);

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const res = await scanAlerts(90);
      showToast(`Scan complete: Updated stock deficit alerts.`, 'success');
      fetchLowStockList();
    } catch {
      showToast('Scan execution failed.', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  const totalPages = Math.ceil(totalItems / pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
              Procurement Trigger
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">{totalItems} Critical Shortages</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Low-Stock & Reorder Recommendations
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Medicines where total non-expired inventory has dropped below the prescribed reorder safety threshold.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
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

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-3 px-5">Medicine & Formulation</th>
                <th className="py-3 px-5">Category</th>
                <th className="py-3 px-5 text-center">Current Stock</th>
                <th className="py-3 px-5 text-center">Reorder Threshold</th>
                <th className="py-3 px-5 text-center">Units Deficit</th>
                <th className="py-3 px-5 text-center">Urgency Level</th>
                <th className="py-3 px-5 text-right">Procurement Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs font-medium">Checking inventory thresholds...</span>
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
          page={page}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
