import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getPurchases,
  createPurchase,
  getPurchaseById,
  getMedicines,
  getSuppliers,
  getStockMovements
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import Badge from '../../components/common/Badge';
import {
  ShoppingCart,
  Search,
  Plus,
  Trash2,
  Eye,
  FileText,
  Calendar,
  DollarSign,
  Boxes,
  RefreshCw,
  CheckCircle2,
  ShieldCheck,
  History,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight
} from 'lucide-react';

export default function PurchasesPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  // Active view tab: 'invoices' | 'movements'
  const [activeTab, setActiveTab] = useState('invoices');

  // Dropdown reference data
  const [medicines, setMedicines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  // Purchases Invoices State
  const [purchases, setPurchases] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Stock Movements Ledger State
  const [movements, setMovements] = useState([]);
  const [totalMovements, setTotalMovements] = useState(0);
  const [movementsPage, setMovementsPage] = useState(1);
  const [movementsLoading, setMovementsLoading] = useState(false);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [viewingPurchase, setViewingPurchase] = useState(null);
  const [verifiedResult, setVerifiedResult] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Multi-item Purchase Form State
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [purchaseItems, setPurchaseItems] = useState([
    {
      medicine_id: '',
      batch_number: '',
      manufacturing_date: '',
      expiry_date: '',
      quantity: 50,
      unit_cost: 5.00,
      selling_price: 9.00,
    },
  ]);

  const fetchDropdowns = async () => {
    try {
      const [medRes, supRes] = await Promise.all([
        getMedicines({ page_size: 200, is_active: true }),
        getSuppliers({ page_size: 100, is_active: true }),
      ]);
      setMedicines(medRes.items || []);
      setSuppliers(supRes.items || []);
    } catch {
      showToast('Error loading medicines or suppliers', 'error');
    }
  };

  const fetchPurchasesList = async () => {
    setIsLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        supplier_id: selectedSupplier ? Number(selectedSupplier) : undefined,
      };
      const res = await getPurchases(params);
      setPurchases(res.items || []);
      setTotalItems(res.total || 0);
    } catch {
      showToast('Error loading purchase records', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchStockMovements = async () => {
    setMovementsLoading(true);
    try {
      const res = await getStockMovements({
        page: movementsPage,
        page_size: 15,
        movement_type: 'purchase',
      });
      setMovements(res.items || []);
      setTotalMovements(res.total || 0);
    } catch {
      showToast('Error loading stock movement audit records', 'error');
    } finally {
      setMovementsLoading(false);
    }
  };

  useEffect(() => {
    fetchDropdowns();
  }, []);

  useEffect(() => {
    if (activeTab === 'invoices') {
      fetchPurchasesList();
    } else {
      fetchStockMovements();
    }
  }, [activeTab, page, search, selectedSupplier, movementsPage]);

  const handleOpenAdd = () => {
    const autoInv = `PO-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}${String(new Date().getDate()).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;
    setInvoiceNumber(autoInv);
    setSupplierId(suppliers[0]?.id ? String(suppliers[0].id) : '');
    setNotes('');
    setPurchaseItems([
      {
        medicine_id: medicines[0]?.id ? String(medicines[0].id) : '',
        batch_number: `LOT-${Math.floor(100 + Math.random() * 900)}`,
        manufacturing_date: new Date().toISOString().split('T')[0],
        expiry_date: '',
        quantity: 100,
        unit_cost: 5.00,
        selling_price: 9.00,
      },
    ]);
    setIsAddModalOpen(true);
  };

  const handleAddItemRow = () => {
    setPurchaseItems([
      ...purchaseItems,
      {
        medicine_id: medicines[0]?.id ? String(medicines[0].id) : '',
        batch_number: `LOT-${Math.floor(100 + Math.random() * 900)}`,
        manufacturing_date: new Date().toISOString().split('T')[0],
        expiry_date: '',
        quantity: 50,
        unit_cost: 5.00,
        selling_price: 9.00,
      },
    ]);
  };

  const handleRemoveItemRow = (idx) => {
    if (purchaseItems.length === 1) {
      showToast('A purchase must contain at least one medicine item.', 'warning');
      return;
    }
    setPurchaseItems(purchaseItems.filter((_, i) => i !== idx));
  };

  const handleItemChange = (idx, field, value) => {
    const updated = [...purchaseItems];
    updated[idx][field] = value;
    setPurchaseItems(updated);
  };

  const calculateTotalCost = () => {
    return purchaseItems.reduce((acc, itm) => {
      const q = Number(itm.quantity) || 0;
      const c = Number(itm.unit_cost) || 0;
      return acc + q * c;
    }, 0);
  };

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    if (!invoiceNumber.trim() || !supplierId) {
      showToast('Invoice number and Supplier are required.', 'error');
      return;
    }

    // 1. Client-side Duplicate Batch Validation across line items
    const seenBatchKeys = new Set();
    for (let i = 0; i < purchaseItems.length; i++) {
      const itm = purchaseItems[i];
      if (!itm.medicine_id || !itm.batch_number.trim() || !itm.expiry_date) {
        showToast(`Item #${i + 1}: Please select Medicine, Batch lot, and Expiry Date.`, 'error');
        return;
      }
      if (Number(itm.quantity) <= 0 || Number(itm.unit_cost) < 0) {
        showToast(`Item #${i + 1}: Quantity must be > 0 and unit cost cannot be negative.`, 'error');
        return;
      }

      const key = `${itm.medicine_id}_${itm.batch_number.trim().toUpperCase()}`;
      if (seenBatchKeys.has(key)) {
        const med = medicines.find((m) => String(m.id) === String(itm.medicine_id));
        const medName = med ? med.name : `Medicine ID ${itm.medicine_id}`;
        showToast(
          `Duplicate Batch Error: Batch '${itm.batch_number.trim().toUpperCase()}' for '${medName}' is listed multiple times. Consolidate quantities into a single item.`,
          'error'
        );
        return;
      }
      seenBatchKeys.add(key);
    }

    setIsSubmitting(true);
    try {
      const payload = {
        invoice_number: invoiceNumber.trim(),
        supplier_id: Number(supplierId),
        notes: notes.trim() || null,
        items: purchaseItems.map((itm) => ({
          medicine_id: Number(itm.medicine_id),
          batch_number: itm.batch_number.trim().toUpperCase(),
          manufacturing_date: itm.manufacturing_date || null,
          expiry_date: itm.expiry_date,
          quantity: Number(itm.quantity),
          unit_cost: Number(itm.unit_cost),
          selling_price: Number(itm.selling_price),
        })),
      };

      const res = await createPurchase(payload);
      showToast(`Purchase invoice '${res.invoice_number}' recorded! Inventory verified.`, 'success');
      setIsAddModalOpen(false);

      // Trigger post-purchase verification modal
      if (res.verified_inventory && res.verified_inventory.length > 0) {
        setVerifiedResult({
          purchase: res,
          reconciled: res.verified_inventory,
        });
      }

      fetchPurchasesList();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to record purchase.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalPages = Math.ceil(totalItems / pageSize);
  const movementsTotalPages = Math.ceil(totalMovements / 15);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Procurement & Inflow
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-medium">Automated Inventory Verification Active</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Purchase & Stock Inflow Management
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Log supplier deliveries, enforce duplicate batch validation, and track automatic inventory reconciliation.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Record New Purchase</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab('invoices')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center space-x-2 cursor-pointer ${
            activeTab === 'invoices'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>Purchase Invoices ({totalItems})</span>
        </button>
        <button
          onClick={() => setActiveTab('movements')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 flex items-center space-x-2 cursor-pointer ${
            activeTab === 'movements'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Stock Inflow Movements ({totalMovements})</span>
        </button>
      </div>

      {/* TAB 1: PURCHASES INVOICES */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by invoice number or supplier name..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50 hover:bg-white transition-colors"
              />
            </div>

            <div className="w-full md:w-56">
              <select
                value={selectedSupplier}
                onChange={(e) => {
                  setSelectedSupplier(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
              >
                <option value="">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={fetchPurchasesList}
              title="Refresh List"
              className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Purchases Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                    <th className="py-3 px-5">Invoice #</th>
                    <th className="py-3 px-5">Date Received</th>
                    <th className="py-3 px-5">Supplier Vendor</th>
                    <th className="py-3 px-5 text-center">Batches Ingested</th>
                    <th className="py-3 px-5 text-right">Invoice Amount</th>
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
                          <span className="text-xs font-medium">Loading purchase records...</span>
                        </div>
                      </td>
                    </tr>
                  ) : purchases.length > 0 ? (
                    purchases.map((po) => (
                      <tr key={po.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-5">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {po.invoice_number}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-slate-600">
                          {new Date(po.purchase_date).toLocaleDateString([], { dateStyle: 'medium' })}
                        </td>
                        <td className="py-3 px-5 font-medium text-slate-800">
                          {po.supplier?.name || `Supplier #${po.supplier_id}`}
                        </td>
                        <td className="py-3 px-5 text-center font-bold text-slate-700">
                          {po.items?.length || 0} Batches
                        </td>
                        <td className="py-3 px-5 text-right font-mono font-bold text-slate-900 text-sm">
                          ${Number(po.total_amount).toFixed(2)}
                        </td>
                        <td className="py-3 px-5 text-center">
                          <Badge variant={po.status === 'received' ? 'success' : 'default'}>
                            {po.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            onClick={() => setViewingPurchase(po)}
                            title="View Purchase Details"
                            className="inline-flex items-center space-x-1 px-2.5 py-1 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <ShoppingCart className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-1" />
                        <p className="text-xs font-semibold text-slate-700">No purchase records found</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Click "Record New Purchase" to log a supplier delivery.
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
      )}

      {/* TAB 2: AUDITED STOCK INFLOW MOVEMENTS */}
      {activeTab === 'movements' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div>
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Audited Stock Inflow Ledger
              </h3>
              <p className="text-[11px] text-slate-500">
                Verified inventory additions recorded through purchase intakes.
              </p>
            </div>
            <button
              onClick={fetchStockMovements}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-200 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${movementsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-3 px-5">Movement Date</th>
                  <th className="py-3 px-5">Medicine Item</th>
                  <th className="py-3 px-5">Batch Lot #</th>
                  <th className="py-3 px-5 text-center">Quantity In</th>
                  <th className="py-3 px-5 text-center">Batch Balance After</th>
                  <th className="py-3 px-5">Purchase Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movementsLoading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Loading stock audit movements...
                    </td>
                  </tr>
                ) : movements.length > 0 ? (
                  movements.map((mov) => (
                    <tr key={mov.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-5 text-slate-600">
                        {new Date(mov.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      <td className="py-3 px-5 font-bold text-slate-900">
                        {mov.medicine?.name || `Medicine #${mov.medicine_id}`}
                      </td>
                      <td className="py-3 px-5 font-mono text-slate-700">
                        {mov.batch?.batch_number || `Batch #${mov.batch_id}`}
                      </td>
                      <td className="py-3 px-5 text-center">
                        <span className="inline-flex items-center text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          +{mov.quantity}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-center font-bold text-slate-800">
                        {mov.balance_after} units
                      </td>
                      <td className="py-3 px-5 font-mono text-slate-600">
                        {mov.reference_id || 'PO-Direct'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No stock inflow movements recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={movementsPage}
            totalPages={movementsTotalPages}
            totalItems={totalMovements}
            pageSize={15}
            onPageChange={setMovementsPage}
          />
        </div>
      )}

      {/* Multi-Item Purchase Creation Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Record Stock Purchase"
        subtitle="Ingest multi-medicine shipments, validate duplicate batches, and increment stock"
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSavePurchase} className="space-y-5">
          {/* Header Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Purchase Invoice # *
              </label>
              <input
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. PO-20261115-001"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Supplier Vendor *
              </label>
              <select
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Delivery Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional delivery notes..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              />
            </div>
          </div>

          {/* Line Items Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Shipment Line Items ({purchaseItems.length})
              </h4>
              <button
                type="button"
                onClick={handleAddItemRow}
                className="inline-flex items-center space-x-1 px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Medicine Item</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 font-semibold">
                  <tr>
                    <th className="p-2.5">Medicine</th>
                    <th className="p-2.5">Batch / Lot #</th>
                    <th className="p-2.5">Expiry Date</th>
                    <th className="p-2.5 text-center w-20">Qty</th>
                    <th className="p-2.5 text-right w-24">Unit Cost ($)</th>
                    <th className="p-2.5 text-right w-24">Selling ($)</th>
                    <th className="p-2.5 text-right w-24">Subtotal</th>
                    <th className="p-2.5 text-center w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseItems.map((item, idx) => {
                    const lineSubtotal = (Number(item.quantity) || 0) * (Number(item.unit_cost) || 0);
                    return (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="p-2">
                          <select
                            required
                            value={item.medicine_id}
                            onChange={(e) => handleItemChange(idx, 'medicine_id', e.target.value)}
                            className="w-full p-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                          >
                            <option value="">Select Medicine</option>
                            {medicines.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            required
                            value={item.batch_number}
                            onChange={(e) => handleItemChange(idx, 'batch_number', e.target.value)}
                            placeholder="LOT-123"
                            className="w-full p-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono uppercase"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="date"
                            required
                            value={item.expiry_date}
                            onChange={(e) => handleItemChange(idx, 'expiry_date', e.target.value)}
                            className="w-full p-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="1"
                            required
                            value={item.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                            className="w-full p-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-center"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={item.unit_cost}
                            onChange={(e) => handleItemChange(idx, 'unit_cost', e.target.value)}
                            className="w-full p-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-right font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={item.selling_price}
                            onChange={(e) => handleItemChange(idx, 'selling_price', e.target.value)}
                            className="w-full p-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 text-right font-mono"
                          />
                        </td>
                        <td className="p-2 text-right font-mono font-bold text-slate-800">
                          ${lineSubtotal.toFixed(2)}
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItemRow(idx)}
                            className="text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Total Cost Summary & Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <div>
              <span className="text-xs text-slate-500">Calculated Purchase Total:</span>
              <div className="text-xl font-extrabold text-slate-900 font-mono">
                ${calculateTotalCost().toFixed(2)}
              </div>
            </div>

            <div className="flex items-center space-x-2.5">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50 flex items-center space-x-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <span>Commit Purchase & Ingest Stock</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Verified Inventory Reconciliation Modal */}
      <Modal
        isOpen={!!verifiedResult}
        onClose={() => setVerifiedResult(null)}
        title="Purchase Ingested & Inventory Reconciled"
        subtitle={`Invoice: ${verifiedResult?.purchase?.invoice_number} • Transaction Confirmed`}
        maxWidth="max-w-3xl"
      >
        {verifiedResult && (
          <div className="space-y-4 text-xs">
            {/* Reconciliation Banner */}
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center space-x-3">
              <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
              <div>
                <h4 className="font-bold text-sm">Automated Inventory Verification Passed</h4>
                <p className="text-emerald-700 mt-0.5">
                  All batch allocations and updated medicine stock balances have been verified in the database.
                </p>
              </div>
            </div>

            {/* Reconciled Medicines Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-100 text-slate-700 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Medicine</th>
                    <th className="py-2.5 px-3">Batch Lot #</th>
                    <th className="py-2.5 px-3 text-center">Qty Added</th>
                    <th className="py-2.5 px-3 text-center">Batch Stock</th>
                    <th className="py-2.5 px-3 text-center">Total Stock (Before → Now)</th>
                    <th className="py-2.5 px-3 text-center">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {verifiedResult.reconciled.map((item, i) => (
                    <tr key={i} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {item.medicine_name}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-700">
                        {item.batch_number}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-emerald-600">
                        +{item.quantity_added}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        {item.batch_available_quantity} units
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-700">
                        {item.previous_medicine_stock} →{' '}
                        <span className="text-emerald-700 font-bold">{item.total_medicine_stock}</span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Verified</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                onClick={() => navigate('/batches')}
                className="inline-flex items-center space-x-1.5 text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
              >
                <span>View Batches Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => setVerifiedResult(null)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* View Purchase Details Modal */}
      <Modal
        isOpen={!!viewingPurchase}
        onClose={() => setViewingPurchase(null)}
        title={`Purchase Invoice: ${viewingPurchase?.invoice_number}`}
        subtitle={`Recorded on ${viewingPurchase ? new Date(viewingPurchase.purchase_date).toLocaleString() : ''}`}
        maxWidth="max-w-2xl"
      >
        {viewingPurchase && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-500 font-medium">Supplier:</span>
                <div className="font-bold text-slate-900 mt-0.5">{viewingPurchase.supplier?.name}</div>
              </div>
              <div>
                <span className="text-slate-500 font-medium">Status:</span>
                <div className="mt-0.5"><Badge variant="success">{viewingPurchase.status}</Badge></div>
              </div>
              <div>
                <span className="text-slate-500 font-medium">Total Cost:</span>
                <div className="font-bold text-slate-900 mt-0.5 font-mono text-sm">
                  ${Number(viewingPurchase.total_amount).toFixed(2)}
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-100 text-slate-700 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Batch ID</th>
                    <th className="py-2.5 px-3 text-center">Quantity</th>
                    <th className="py-2.5 px-3 text-right">Unit Cost</th>
                    <th className="py-2.5 px-3 text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingPurchase.items?.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3 font-mono">
                        Batch #{item.batch_id} (Med #{item.medicine_id})
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{item.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono">${Number(item.unit_cost).toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">${Number(item.total_cost).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-3">
              <button
                onClick={() => setViewingPurchase(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
              >
                Close Invoice View
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
