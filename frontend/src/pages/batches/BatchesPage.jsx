import React, { useState, useEffect } from 'react';
import {
  getBatches,
  createBatch,
  updateBatch,
  getMedicines,
  getSuppliers
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  Boxes,
  Search,
  Plus,
  Filter,
  Calendar,
  AlertTriangle,
  Skull,
  CheckCircle2,
  Edit2,
  RefreshCw,
  Clock
} from 'lucide-react';

export default function BatchesPage() {
  const { showToast } = useToast();

  const [batches, setBatches] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(''); // 'available', 'near_expiry', 'expired', 'out_of_stock'
  const [selectedMedicineId, setSelectedMedicineId] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    medicine_id: '',
    batch_number: '',
    supplier_id: '',
    manufacturing_date: '',
    expiry_date: '',
    purchase_price: '',
    selling_price: '',
    initial_quantity: 100,
    available_quantity: 100,
  });

  const fetchDropdownData = async () => {
    try {
      const [medRes, supRes] = await Promise.all([
        getMedicines({ page_size: 150, is_active: true }),
        getSuppliers({ page_size: 100, is_active: true })
      ]);
      setMedicines(medRes.items || []);
      setSuppliers(supRes.items || []);
    } catch {
      showToast('Error loading medicines or suppliers', 'error');
    }
  };

  const fetchBatchesList = async () => {
    setIsLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        status_filter: statusFilter || undefined,
        medicine_id: selectedMedicineId ? Number(selectedMedicineId) : undefined,
      };
      const res = await getBatches(params);
      setBatches(res.items || []);
      setTotalItems(res.total || 0);
    } catch {
      showToast('Error loading batch inventory', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDropdownData();
  }, []);

  useEffect(() => {
    fetchBatchesList();
  }, [page, search, statusFilter, selectedMedicineId]);

  const handleOpenAddModal = () => {
    setEditingBatch(null);
    setFormData({
      medicine_id: medicines[0]?.id ? String(medicines[0].id) : '',
      batch_number: '',
      supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
      manufacturing_date: '',
      expiry_date: '',
      purchase_price: '',
      selling_price: '',
      initial_quantity: 100,
      available_quantity: 100,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (batch) => {
    setEditingBatch(batch);
    setFormData({
      medicine_id: String(batch.medicine_id),
      batch_number: batch.batch_number,
      supplier_id: batch.supplier_id ? String(batch.supplier_id) : '',
      manufacturing_date: batch.manufacturing_date || '',
      expiry_date: batch.expiry_date,
      purchase_price: String(batch.purchase_price),
      selling_price: String(batch.selling_price),
      initial_quantity: batch.initial_quantity,
      available_quantity: batch.available_quantity,
    });
    setIsModalOpen(true);
  };

  const handleSaveBatch = async (e) => {
    e.preventDefault();
    if (!formData.medicine_id || !formData.batch_number.trim() || !formData.expiry_date) {
      showToast('Medicine, Batch number, and Expiry date are mandatory.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingBatch) {
        await updateBatch(editingBatch.id, {
          supplier_id: formData.supplier_id ? Number(formData.supplier_id) : null,
          manufacturing_date: formData.manufacturing_date || null,
          expiry_date: formData.expiry_date,
          purchase_price: Number(formData.purchase_price),
          selling_price: Number(formData.selling_price),
          available_quantity: Number(formData.available_quantity),
        });
        showToast(`Batch '${formData.batch_number}' updated successfully!`, 'success');
      } else {
        await createBatch({
          medicine_id: Number(formData.medicine_id),
          batch_number: formData.batch_number.trim().toUpperCase(),
          supplier_id: formData.supplier_id ? Number(formData.supplier_id) : null,
          manufacturing_date: formData.manufacturing_date || null,
          expiry_date: formData.expiry_date,
          purchase_price: Number(formData.purchase_price),
          selling_price: Number(formData.selling_price),
          initial_quantity: Number(formData.initial_quantity),
          available_quantity: Number(formData.available_quantity),
        });
        showToast(`Batch '${formData.batch_number}' recorded into inventory!`, 'success');
      }
      setIsModalOpen(false);
      fetchBatchesList();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to save batch.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalPages = Math.ceil(totalItems / pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Batch Tracking
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">{totalItems} Active Batches Tracked</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Batch-Level Inventory & Expiry Tracking
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Every medicine tracks individual batches, manufacturing dates, expiration dates, and FEFO priorities.
          </p>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Batch</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by batch number or medicine name..."
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50 hover:bg-white transition-colors"
          />
        </div>

        {/* Expiry Status Filter */}
        <div className="w-full md:w-56">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50 font-medium"
          >
            <option value="">All Expiry Statuses</option>
            <option value="available">Available (In-Stock)</option>
            <option value="near_expiry">Near-Expiry (&lt;90 Days)</option>
            <option value="expired">Expired Batches</option>
            <option value="out_of_stock">Out of Stock (0 Units)</option>
          </select>
        </div>

        {/* Medicine Filter */}
        <div className="w-full md:w-56">
          <select
            value={selectedMedicineId}
            onChange={(e) => {
              setSelectedMedicineId(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
          >
            <option value="">All Medicines</option>
            {medicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={fetchBatchesList}
          title="Refresh List"
          className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Batches Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-3 px-5">Batch Number</th>
                <th className="py-3 px-5">Medicine Form</th>
                <th className="py-3 px-5">Supplier</th>
                <th className="py-3 px-5">Mfg Date</th>
                <th className="py-3 px-5">Expiry Date</th>
                <th className="py-3 px-5 text-center">Remaining Stock</th>
                <th className="py-3 px-5 text-right">Pricing (Buy / Sell)</th>
                <th className="py-3 px-5 text-center">Expiry Health</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs font-medium">Loading batch records...</span>
                    </div>
                  </td>
                </tr>
              ) : batches.length > 0 ? (
                batches.map((batch) => {
                  const daysLeft = batch.days_until_expiry;
                  return (
                    <tr key={batch.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-5">
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          {batch.batch_number}
                        </span>
                      </td>
                      <td className="py-3 px-5">
                        <div className="font-semibold text-slate-900">
                          {medicines.find((m) => m.id === batch.medicine_id)?.name || `Medicine #${batch.medicine_id}`}
                        </div>
                      </td>
                      <td className="py-3 px-5 text-slate-600">
                        {batch.supplier?.name || 'Direct / Unknown'}
                      </td>
                      <td className="py-3 px-5 text-slate-500 font-mono">
                        {batch.manufacturing_date || '—'}
                      </td>
                      <td className="py-3 px-5 font-mono font-semibold">
                        <div className={batch.is_expired ? 'text-rose-600 font-bold' : batch.is_near_expiry ? 'text-amber-700 font-bold' : 'text-slate-800'}>
                          {batch.expiry_date}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {daysLeft <= 0 ? 'Expired' : `${daysLeft} days remaining`}
                        </div>
                      </td>
                      <td className="py-3 px-5 text-center">
                        <div className="font-bold text-slate-900 text-sm">
                          {batch.available_quantity} / {batch.initial_quantity}
                        </div>
                        {/* Progress Bar */}
                        <div className="w-20 bg-slate-100 h-1.5 rounded-full mx-auto mt-1 overflow-hidden">
                          <div
                            className={`h-full ${batch.available_quantity === 0 ? 'bg-slate-300' : 'bg-emerald-500'}`}
                            style={{
                              width: `${Math.min(100, (batch.available_quantity / (batch.initial_quantity || 1)) * 100)}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-5 text-right font-mono">
                        <div className="text-slate-900 font-bold">${Number(batch.selling_price).toFixed(2)}</div>
                        <div className="text-[10px] text-slate-400">Cost: ${Number(batch.purchase_price).toFixed(2)}</div>
                      </td>
                      <td className="py-3 px-5 text-center">
                        {batch.is_expired ? (
                          <Badge variant="critical">Expired</Badge>
                        ) : batch.is_near_expiry ? (
                          <Badge variant="warning">Near Expiry</Badge>
                        ) : batch.available_quantity === 0 ? (
                          <Badge variant="default">Depleted</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          onClick={() => handleOpenEditModal(batch)}
                          title="Edit Batch / Adjust Quantity"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <Boxes className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-1" />
                    <p className="text-xs font-semibold text-slate-700">No batches match the filters</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Check your filters or add a new batch to this medicine.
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

      {/* Add / Edit Batch Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingBatch ? 'Adjust Batch Details' : 'Record New Batch'}
        subtitle="Manage batch lot number, manufacturing date, and expiration timeline"
      >
        <form onSubmit={handleSaveBatch} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Medicine *
              </label>
              <select
                required
                disabled={!!editingBatch}
                value={formData.medicine_id}
                onChange={(e) => setFormData({ ...formData, medicine_id: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white disabled:bg-slate-100"
              >
                <option value="">Select Medicine</option>
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Batch Number (Lot ID) *
              </label>
              <input
                type="text"
                required
                disabled={!!editingBatch}
                value={formData.batch_number}
                onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                placeholder="e.g. LOT-2026-X1"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Supplier
              </label>
              <select
                value={formData.supplier_id}
                onChange={(e) => setFormData({ ...formData, supplier_id: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              >
                <option value="">Select Supplier (Optional)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Mfg Date
              </label>
              <input
                type="date"
                value={formData.manufacturing_date}
                onChange={(e) => setFormData({ ...formData, manufacturing_date: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Expiry Date *
              </label>
              <input
                type="date"
                required
                value={formData.expiry_date}
                onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Purchase Price ($) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formData.purchase_price}
                onChange={(e) => setFormData({ ...formData, purchase_price: e.target.value })}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Selling Price ($) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={formData.selling_price}
                onChange={(e) => setFormData({ ...formData, selling_price: e.target.value })}
                placeholder="0.00"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Initial Qty *
              </label>
              <input
                type="number"
                min="1"
                required
                disabled={!!editingBatch}
                value={formData.initial_quantity}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    initial_quantity: Number(e.target.value),
                    available_quantity: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Available Qty *
              </label>
              <input
                type="number"
                min="0"
                required
                value={formData.available_quantity}
                onChange={(e) => setFormData({ ...formData, available_quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end space-x-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50 flex items-center space-x-1.5"
            >
              {isSubmitting ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <span>Save Batch</span>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
