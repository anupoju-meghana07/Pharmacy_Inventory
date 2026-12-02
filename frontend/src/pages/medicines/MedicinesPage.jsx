import React, { useState, useEffect } from 'react';
import {
  getMedicines,
  createMedicine,
  updateMedicine,
  deleteMedicine,
  getCategories,
  createCategory
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  Pill,
  Search,
  Plus,
  Filter,
  Edit2,
  Trash2,
  AlertTriangle,
  FolderPlus,
  Boxes,
  RefreshCw
} from 'lucide-react';

export default function MedicinesPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [medicines, setMedicines] = useState([]);
  const [categories, setCategories] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [stockFilter, setStockFilter] = useState(''); // '', 'low_stock', 'in_stock'
  const [isLoading, setIsLoading] = useState(true);

  // Modals state
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    generic_name: '',
    brand: '',
    category_id: '',
    manufacturer: '',
    description: '',
    reorder_threshold: 10,
  });

  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  const fetchCategoriesList = async () => {
    try {
      const res = await getCategories({ page_size: 100, is_active: true });
      setCategories(res.items || []);
    } catch {
      showToast('Error loading medicine categories', 'error');
    }
  };

  const fetchMedicinesList = async () => {
    setIsLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        category_id: selectedCategory ? Number(selectedCategory) : undefined,
        is_low_stock: stockFilter === 'low_stock' ? true : undefined,
      };
      const res = await getMedicines(params);
      setMedicines(res.items || []);
      setTotalItems(res.total || 0);
    } catch (err) {
      showToast('Error loading medicines catalog', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCategoriesList();
  }, []);

  useEffect(() => {
    fetchMedicinesList();
  }, [page, search, selectedCategory, stockFilter]);

  const handleOpenAddModal = () => {
    setEditingMedicine(null);
    setFormData({
      name: '',
      generic_name: '',
      brand: '',
      category_id: categories[0]?.id ? String(categories[0].id) : '',
      manufacturer: '',
      description: '',
      reorder_threshold: 10,
    });
    setIsAddEditModalOpen(true);
  };

  const handleOpenEditModal = (med) => {
    setEditingMedicine(med);
    setFormData({
      name: med.name,
      generic_name: med.generic_name || '',
      brand: med.brand || '',
      category_id: String(med.category_id),
      manufacturer: med.manufacturer || '',
      description: med.description || '',
      reorder_threshold: med.reorder_threshold,
    });
    setIsAddEditModalOpen(true);
  };

  const handleSaveMedicine = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.category_id) {
      showToast('Medicine name and Category are required.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        generic_name: formData.generic_name.trim() || null,
        brand: formData.brand.trim() || null,
        category_id: Number(formData.category_id),
        manufacturer: formData.manufacturer.trim() || null,
        description: formData.description.trim() || null,
        reorder_threshold: Number(formData.reorder_threshold) || 0,
      };

      if (editingMedicine) {
        await updateMedicine(editingMedicine.id, payload);
        showToast(`Medicine '${formData.name}' updated successfully!`, 'success');
      } else {
        await createMedicine(payload);
        showToast(`Medicine '${formData.name}' added to catalog!`, 'success');
      }
      setIsAddEditModalOpen(false);
      fetchMedicinesList();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to save medicine.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteConfirmTarget) return;
    setIsSubmitting(true);
    try {
      const res = await deleteMedicine(deleteConfirmTarget.id);
      showToast(res.message, 'success');
      setDeleteConfirmTarget(null);
      fetchMedicinesList();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to delete medicine.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      showToast('Category name is required.', 'error');
      return;
    }
    try {
      const cat = await createCategory({ name: newCatName.trim(), description: newCatDesc.trim() || null });
      showToast(`Category '${cat.name}' created!`, 'success');
      setNewCatName('');
      setNewCatDesc('');
      setIsCategoryModalOpen(false);
      fetchCategoriesList();
      setFormData((prev) => ({ ...prev, category_id: String(cat.id) }));
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to create category.', 'error');
    }
  };

  const totalPages = Math.ceil(totalItems / pageSize);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Formulary Master
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">{totalItems} Formulations Listed</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Medicine Management
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Configure pharmaceutical products, generic classifications, brands, and reorder levels.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => setIsCategoryModalOpen(true)}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-slate-600" />
            <span>Categories</span>
          </button>
          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Medicine</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-center gap-3">
        {/* Search Input */}
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by brand name, generic formulation, or manufacturer..."
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50 hover:bg-white transition-colors"
          />
        </div>

        {/* Category Dropdown */}
        <div className="w-full md:w-56">
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Stock Filter Dropdown */}
        <div className="w-full md:w-48">
          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
          >
            <option value="">All Stock Levels</option>
            <option value="low_stock">Low Stock Only</option>
          </select>
        </div>

        <button
          onClick={fetchMedicinesList}
          title="Refresh List"
          className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Medicines Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-3 px-5">Medicine & Brand</th>
                <th className="py-3 px-5">Generic Name</th>
                <th className="py-3 px-5">Category</th>
                <th className="py-3 px-5">Manufacturer</th>
                <th className="py-3 px-5 text-center">Reorder Level</th>
                <th className="py-3 px-5 text-center">Available Stock</th>
                <th className="py-3 px-5 text-center">Inventory Health</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs font-medium">Loading medicines catalog...</span>
                    </div>
                  </td>
                </tr>
              ) : medicines.length > 0 ? (
                medicines.map((med) => (
                  <tr key={med.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-5">
                      <div className="font-bold text-slate-900">{med.name}</div>
                      {med.brand && (
                        <div className="text-[11px] text-slate-500">Brand: {med.brand}</div>
                      )}
                    </td>
                    <td className="py-3 px-5 text-slate-700 font-medium">
                      {med.generic_name || '—'}
                    </td>
                    <td className="py-3 px-5 text-slate-600">
                      {med.category?.name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-5 text-slate-500">
                      {med.manufacturer || '—'}
                    </td>
                    <td className="py-3 px-5 text-center font-mono font-medium text-slate-600">
                      {med.reorder_threshold} units
                    </td>
                    <td className="py-3 px-5 text-center">
                      <span className="font-bold text-slate-900 text-sm">
                        {med.total_stock}
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        ({med.active_batches_count} batches)
                      </span>
                    </td>
                    <td className="py-3 px-5 text-center">
                      {med.total_stock === 0 ? (
                        <Badge variant="critical">Out of Stock</Badge>
                      ) : med.is_low_stock ? (
                        <Badge variant="warning">Low Stock</Badge>
                      ) : (
                        <Badge variant="success">In Stock</Badge>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="flex items-center justify-end space-x-1">
                        <button
                          onClick={() => handleOpenEditModal(med)}
                          title="Edit Medicine"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => setDeleteConfirmTarget(med)}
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
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Pill className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-1" />
                    <p className="text-xs font-semibold text-slate-700">No medicines found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Adjust your search or click "Add Medicine" to register new items.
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

      {/* Add / Edit Medicine Modal */}
      <Modal
        isOpen={isAddEditModalOpen}
        onClose={() => setIsAddEditModalOpen(false)}
        title={editingMedicine ? 'Edit Medicine' : 'Add New Medicine'}
        subtitle="Specify product attributes, category, and minimum stock threshold"
      >
        <form onSubmit={handleSaveMedicine} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Medicine Name *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Amoxicillin Trihydrate 500mg"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Generic Name
              </label>
              <input
                type="text"
                value={formData.generic_name}
                onChange={(e) => setFormData({ ...formData, generic_name: e.target.value })}
                placeholder="e.g. Amoxicillin"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Brand / Trade Name
              </label>
              <input
                type="text"
                value={formData.brand}
                onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                placeholder="e.g. Amoxil"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Category *
              </label>
              <select
                required
                value={formData.category_id}
                onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Reorder Threshold (Units) *
              </label>
              <input
                type="number"
                min="0"
                required
                value={formData.reorder_threshold}
                onChange={(e) => setFormData({ ...formData, reorder_threshold: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Manufacturer / Pharmaceutical Lab
            </label>
            <input
              type="text"
              value={formData.manufacturer}
              onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
              placeholder="e.g. Pfizer, GSK, Novartis"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Description & Dosage Notes
            </label>
            <textarea
              rows="2"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Optional clinical notes or storage conditions..."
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
                <span>Save Medicine</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Add Category Modal */}
      <Modal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        title="Manage Categories"
        subtitle="Create pharmaceutical classification categories"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              New Category Name *
            </label>
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Analgesics, Antivirals"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Description (Optional)
            </label>
            <textarea
              rows="2"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Category therapeutic notes..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors"
            >
              Add Category
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete / Deactivate Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteConfirmTarget}
        onClose={() => setDeleteConfirmTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Medicine"
        message={`Are you sure you want to remove '${deleteConfirmTarget?.name}'? If batches or sales exist, it will be safely deactivated to protect audit history.`}
        confirmText="Confirm Deletion"
        isLoading={isSubmitting}
      />
    </div>
  );
}
