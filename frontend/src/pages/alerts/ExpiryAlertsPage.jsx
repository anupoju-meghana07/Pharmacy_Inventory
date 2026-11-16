import React, { useState, useEffect } from 'react';
import { getAlerts, scanAlerts, resolveAlert } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  CalendarClock,
  Skull,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Boxes,
  ShieldAlert,
  Clock,
  Filter
} from 'lucide-react';

export default function ExpiryAlertsPage() {
  const { showToast } = useToast();

  const [alerts, setAlerts] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [selectedFilter, setSelectedFilter] = useState(''); // '', 'expired', 'near_expiry'
  const [isResolvedFilter, setIsResolvedFilter] = useState('false');
  const [nearExpiryDays, setNearExpiryDays] = useState(90); // Configurable threshold
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);

  // Metrics summary
  const [metrics, setMetrics] = useState({
    expired: 0,
    nearExpiry: 0,
    resolved: 0
  });

  const fetchExpiryAlerts = async () => {
    setIsLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        alert_type: selectedFilter || undefined,
        is_resolved: isResolvedFilter === 'all' ? undefined : isResolvedFilter === 'true',
      };
      const res = await getAlerts(params);
      const expiryOnly = (res.items || []).filter(
        (a) => a.alert_type === 'near_expiry' || a.alert_type === 'expired'
      );
      setAlerts(expiryOnly);
      setTotalItems(res.total || 0);

      // Compute quick metrics from batch data
      const expCount = expiryOnly.filter(a => a.alert_type === 'expired' && !a.is_resolved).length;
      const nearCount = expiryOnly.filter(a => a.alert_type === 'near_expiry' && !a.is_resolved).length;
      const resCount = expiryOnly.filter(a => a.is_resolved).length;
      setMetrics({ expired: expCount, nearExpiry: nearCount, resolved: resCount });
    } catch {
      showToast('Error loading expiry alerts', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchExpiryAlerts();
  }, [page, selectedFilter, isResolvedFilter]);

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const res = await scanAlerts(Number(nearExpiryDays));
      showToast(
        `Scan complete (${nearExpiryDays}d threshold): ${res.new_alerts_registered} new alerts registered. Total active: ${res.total_active_alerts}.`,
        'success'
      );
      fetchExpiryAlerts();
    } catch {
      showToast('Scan execution failed.', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  const handleResolve = async (id) => {
    try {
      await resolveAlert(id);
      showToast('Alert marked as resolved / quarantined.', 'success');
      fetchExpiryAlerts();
    } catch {
      showToast('Failed to resolve alert.', 'error');
    }
  };

  const totalPages = Math.ceil(totalItems / pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
              Quality Assurance
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">Automated Expiry Surveillance</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Medicine Expiry & Quarantine Management
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Identify near-expiry inventory approaching your configured shelf-life threshold and quarantine expired batches to prevent sales.
          </p>
        </div>

        {/* Configurable Threshold Scanner Controls */}
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <div className="flex items-center space-x-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs text-slate-600 font-medium">Threshold:</span>
            <select
              value={nearExpiryDays}
              onChange={(e) => setNearExpiryDays(Number(e.target.value))}
              className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value={30}>30 Days (Urgent)</option>
              <option value={60}>60 Days (2 Months)</option>
              <option value={90}>90 Days (Quarterly)</option>
              <option value={180}>180 Days (Half-Year)</option>
              <option value={365}>365 Days (1 Year)</option>
            </select>
          </div>

          <button
            onClick={handleScan}
            disabled={isScanning}
            className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>Scan Batches Now</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center font-bold">
              <Skull className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-rose-950">{metrics.expired}</div>
              <div className="text-[11px] font-semibold text-rose-700 uppercase">Expired (Quarantine Required)</div>
            </div>
          </div>
          <span className="text-[10px] bg-rose-200 text-rose-800 font-bold px-2 py-0.5 rounded">Critical</span>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-amber-950">{metrics.nearExpiry}</div>
              <div className="text-[11px] font-semibold text-amber-700 uppercase">Near Expiry (&lt;{nearExpiryDays} Days)</div>
            </div>
          </div>
          <span className="text-[10px] bg-amber-200 text-amber-800 font-bold px-2 py-0.5 rounded">Action Needed</span>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-emerald-950">{metrics.resolved}</div>
              <div className="text-[11px] font-semibold text-emerald-700 uppercase">Resolved / Quarantined</div>
            </div>
          </div>
          <span className="text-[10px] bg-emerald-200 text-emerald-800 font-bold px-2 py-0.5 rounded">Audited</span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-56">
          <select
            value={selectedFilter}
            onChange={(e) => {
              setSelectedFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
          >
            <option value="">All Expiry Alerts</option>
            <option value="near_expiry">Near Expiry Only</option>
            <option value="expired">Expired Batches Only</option>
          </select>
        </div>

        <div className="w-full sm:w-48">
          <select
            value={isResolvedFilter}
            onChange={(e) => {
              setIsResolvedFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
          >
            <option value="false">Active Alerts Only</option>
            <option value="true">Resolved / Quarantined</option>
            <option value="all">All Alerts</option>
          </select>
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-3 px-5">Severity</th>
                <th className="py-3 px-5">Alert Type</th>
                <th className="py-3 px-5">Target Medicine & Batch</th>
                <th className="py-3 px-5">Alert Message / Action</th>
                <th className="py-3 px-5 text-center">Detected On</th>
                <th className="py-3 px-5 text-center">Status</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs font-medium">Scanning for expiry alerts...</span>
                    </div>
                  </td>
                </tr>
              ) : alerts.length > 0 ? (
                alerts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-5">
                      <Badge variant={a.severity === 'critical' ? 'critical' : 'warning'}>
                        {a.severity}
                      </Badge>
                    </td>
                    <td className="py-3 px-5 font-bold uppercase text-slate-800">
                      {a.alert_type.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-5">
                      <div className="font-bold text-slate-900">{a.medicine_name || `Medicine #${a.medicine_id}`}</div>
                      {a.batch_number && (
                        <div className="text-[11px] font-mono text-slate-500">Lot #{a.batch_number}</div>
                      )}
                    </td>
                    <td className="py-3 px-5 text-slate-700 max-w-md leading-relaxed">
                      {a.message}
                    </td>
                    <td className="py-3 px-5 text-center text-slate-500">
                      {new Date(a.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-5 text-center">
                      <Badge variant={a.is_resolved ? 'success' : 'default'}>
                        {a.is_resolved ? 'Resolved' : 'Active'}
                      </Badge>
                    </td>
                    <td className="py-3 px-5 text-right">
                      {!a.is_resolved ? (
                        <button
                          onClick={() => handleResolve(a.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold transition-colors cursor-pointer"
                        >
                          Quarantine / Resolve
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-medium">Archived</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 stroke-1" />
                    <p className="text-xs font-semibold text-slate-700">No active expiry alerts</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      All medicine batches are within normal shelf-life parameters.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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
