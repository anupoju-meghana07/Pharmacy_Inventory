import React, { useState, useEffect } from 'react';
import {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierPerformance
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  Truck,
  Search,
  Plus,
  Phone,
  Mail,
  MapPin,
  TrendingUp,
  Edit2,
  Trash2,
  Boxes,
  RefreshCw
} from 'lucide-react';

export default function SuppliersPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [suppliers, setSuppliers] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [performanceTarget, setPerformanceTarget] = useState(null);
  const [performanceData, setPerformanceData] = useState(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    address: '',
  });

  const fetchSuppliersList = async () => {
    setIsLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
      };
      const res = await getSuppliers(params);
      setSuppliers(res.items || []);
      setTotalItems(res.total || 0);
    } catch {
      showToast('Error loading suppliers directory', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliersList();
  }, [page, search]);

  const handleOpenAdd = () => {
    setEditingSupplier(null);
    setFormData({
      name: '',
      contact_person: '',
      email: '',
      phone: '',
      address: '',
    });
    setIsAddEditModalOpen(true);
  };

  const handleOpenEdit = (sup) => {
    setEditingSupplier(sup);
    setFormData({
      name: sup.name,
      contact_person: sup.contact_person || '',
      email: sup.email || '',
      phone: sup.phone,
      address: sup.address || '',
    });
    setIsAddEditModalOpen(true);
  };

  const handleOpenPerformance = async (sup) => {
    setPerformanceTarget(sup);
    setPerformanceData(null);
    try {
      const data = await getSupplierPerformance(sup.id);
      setPerformanceData(data);
    } catch {
      showToast('Error fetching supplier performance metrics.', 'error');
    }
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim()) {
      showToast('Supplier Name and Phone number are required.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        contact_person: formData.contact_person.trim() || null,
        email: formData.email.trim() || null,
        phone: formData.phone.trim(),
        address: formData.address.trim() || null,
      };

      if (editingSupplier) {
        await updateSupplier(editingSupplier.id, payload);
        showToast(`Supplier '${formData.name}' updated!`, 'success');
      } else {
        await createSupplier(payload);
        showToast(`Supplier '${formData.name}' registered!`, 'success');
      }
      setIsAddEditModalOpen(false);
      fetchSuppliersList();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to save supplier.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteConfirmTarget) return;
    setIsSubmitting(true);
    try {
      const res = await deleteSupplier(deleteConfirmTarget.id);
      showToast(res.message, 'success');
      setDeleteConfirmTarget(null);
      fetchSuppliersList();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to delete supplier.', 'error');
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
              Procurement Directory
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">{totalItems} Registered Vendors</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Supplier Management
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Manage pharmaceutical distributors, sales representatives, contact records, and procurement spend.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Supplier</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search suppliers by name, representative, phone, or email address..."
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50 hover:bg-white transition-colors"
          />
        </div>
        <button
          onClick={fetchSuppliersList}
          title="Refresh List"
          className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Suppliers Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-3 px-5">Supplier Name</th>
                <th className="py-3 px-5">Contact Person</th>
                <th className="py-3 px-5">Phone Number</th>
                <th className="py-3 px-5">Email Address</th>
                <th className="py-3 px-5">Address / Facility</th>
                <th className="py-3 px-5 text-center">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs font-medium">Loading suppliers directory...</span>
                    </div>
                  </td>
                </tr>
              ) : suppliers.length > 0 ? (
                suppliers.map((sup) => (
                  <tr key={sup.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-5">
                      <div className="font-bold text-slate-900">{sup.name}</div>
                    </td>
                    <td className="py-3 px-5 text-slate-700 font-medium">
                      {sup.contact_person || '—'}
                    </td>
                    <td className="py-3 px-5 text-slate-700 font-mono">
                      <div className="flex items-center space-x-1.5">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{sup.phone}</span>
                      </div>
                    </td>
                    <td className="py-3 px-5 text-slate-600">
                      {sup.email ? (
                        <div className="flex items-center space-x-1.5">
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{sup.email}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-5 text-slate-500 max-w-xs truncate">
                      {sup.address || '—'}
                    </td>
                    <td className="py-3 px-5 text-center">
                      <Badge variant={sup.is_active ? 'success' : 'default'}>
                        {sup.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="flex items-center justify-end space-x-1">
                        <button
                          onClick={() => handleOpenPerformance(sup)}
                          title="View Spend & Batch Metrics"
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <TrendingUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleOpenEdit(sup)}
                          title="Edit Supplier"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => setDeleteConfirmTarget(sup)}
                            title="Delete or Deactivate"
                            className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Truck className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-1" />
                    <p className="text-xs font-semibold text-slate-700">No suppliers found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Click "Add New Supplier" to create your first vendor record.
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

      {/* Add / Edit Supplier Modal */}
      <Modal
        isOpen={isAddEditModalOpen}
        onClose={() => setIsAddEditModalOpen(false)}
        title={editingSupplier ? 'Edit Supplier' : 'Register New Supplier'}
        subtitle="Maintain vendor contact details and official addresses"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Supplier / Company Name *
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. Apex Global Pharmaceuticals Ltd"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Contact Representative Name
              </label>
              <input
                type="text"
                value={formData.contact_person}
                onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                placeholder="e.g. Dr. Sarah Jenkins"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Phone Number *
              </label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="e.g. +1-800-555-0199"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Email Address
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="e.g. orders@apexpharma.com"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Physical / Dispatch Address
            </label>
            <textarea
              rows="2"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Warehouse address, Suite, City..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end space-x-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAddEditModalOpen(false)}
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
                <span>Save Supplier</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Supplier Performance Metrics Modal */}
      <Modal
        isOpen={!!performanceTarget}
        onClose={() => setPerformanceTarget(null)}
        title="Supplier Performance Analysis"
        subtitle={performanceTarget ? performanceTarget.name : ''}
        maxWidth="max-w-lg"
      >
        {performanceData ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Total Purchase Spend</div>
                <div className="text-xl font-bold text-slate-900 mt-1 font-mono">
                  ${Number(performanceData.total_spend).toFixed(2)}
                </div>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Invoices Processed</div>
                <div className="text-xl font-bold text-slate-900 mt-1">
                  {performanceData.total_invoices} Invoices
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Batches Supplied</div>
                <div className="text-base font-bold text-slate-900 mt-1">
                  {performanceData.total_supplied_batches} Batches
                </div>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Active Stock Batches</div>
                <div className="text-base font-bold text-emerald-700 mt-1">
                  {performanceData.active_stock_batches} Batches
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setPerformanceTarget(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Close Analysis
              </button>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-slate-400">Loading performance data...</div>
        )}
      </Modal>

      {/* Delete / Deactivate Confirm Dialog */}
      <ConfirmDialog
        isOpen={!!deleteConfirmTarget}
        onClose={() => setDeleteConfirmTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Supplier"
        message={`Are you sure you want to remove '${deleteConfirmTarget?.name}'? If purchase orders or batches reference this supplier, it will be safely deactivated.`}
        confirmText="Confirm Deletion"
        isLoading={isSubmitting}
      />
    </div>
  );
}
