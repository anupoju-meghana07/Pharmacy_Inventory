import React, { useState, useEffect } from 'react';
import {
  getMedicines,
  getFefoBatches,
  createSale,
  getSales
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/common/Modal';
import Badge from '../../components/common/Badge';
import Pagination from '../../components/common/Pagination';
import {
  Receipt,
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  User as UserIcon,
  Phone,
  CreditCard,
  DollarSign,
  Printer,
  CheckCircle2,
  AlertCircle,
  Clock,
  Pill,
  ArrowRight,
  History
} from 'lucide-react';

export default function SalesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('pos'); // 'pos' or 'history'

  // POS State
  const [medicines, setMedicines] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState([]); // [{ medicine, quantity, fefoBatches, unitPrice }]
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [discount, setDiscount] = useState('0.00');
  const [tax, setTax] = useState('0.00');
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedSale, setCompletedSale] = useState(null);

  // History State
  const [salesHistory, setSalesHistory] = useState([]);
  const [totalSalesCount, setTotalSalesCount] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearch, setHistorySearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  // Fetch available medicines for POS
  useEffect(() => {
    getMedicines({ page_size: 100, is_active: true })
      .then((res) => setMedicines(res.items || []))
      .catch(() => showToast('Failed to load medicines for POS', 'error'));
  }, []);

  // Fetch history when tab changes
  useEffect(() => {
    if (activeTab === 'history') {
      fetchSalesHistory();
    }
  }, [activeTab, historyPage, historySearch]);

  const fetchSalesHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await getSales({
        page: historyPage,
        page_size: 15,
        search: historySearch.trim() || undefined,
      });
      setSalesHistory(res.items || []);
      setTotalSalesCount(res.total || 0);
    } catch {
      showToast('Error loading sales history', 'error');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleAddToCart = async (med) => {
    if (med.total_stock <= 0) {
      showToast(`'${med.name}' is out of stock!`, 'warning');
      return;
    }

    const existingIndex = cart.findIndex((item) => item.medicine.id === med.id);
    if (existingIndex >= 0) {
      const currentQty = cart[existingIndex].quantity;
      if (currentQty + 1 > med.total_stock) {
        showToast(`Cannot add more than available stock (${med.total_stock} units).`, 'warning');
        return;
      }
      const updated = [...cart];
      updated[existingIndex].quantity += 1;
      setCart(updated);
    } else {
      try {
        const fefoBatches = await getFefoBatches(med.id);
        if (!fefoBatches || fefoBatches.length === 0) {
          showToast(`No active non-expired batches found for '${med.name}'.`, 'error');
          return;
        }
        const unitPrice = Number(fefoBatches[0].selling_price) || 10.0;
        setCart([
          ...cart,
          {
            medicine: med,
            quantity: 1,
            unitPrice,
            fefoBatches,
            selectedBatchId: null, // null means automatic FEFO allocation
          },
        ]);
      } catch {
        showToast('Error fetching batch pricing.', 'error');
      }
    }
  };

  const handleUpdateQty = (idx, newQty) => {
    const itm = cart[idx];
    if (newQty <= 0) {
      handleRemoveFromCart(idx);
      return;
    }
    const maxAllowed = itm.selectedBatchId
      ? itm.fefoBatches.find((b) => b.id === Number(itm.selectedBatchId))?.available_quantity || itm.medicine.total_stock
      : itm.medicine.total_stock;

    if (newQty > maxAllowed) {
      showToast(`Cannot exceed available units (${maxAllowed} units).`, 'warning');
      return;
    }
    const updated = [...cart];
    updated[idx].quantity = newQty;
    setCart(updated);
  };

  const handleBatchChange = (idx, batchIdStr) => {
    const updated = [...cart];
    const itm = updated[idx];
    if (!batchIdStr) {
      // Revert to Auto FEFO
      itm.selectedBatchId = null;
      itm.unitPrice = Number(itm.fefoBatches[0]?.selling_price) || 10.0;
    } else {
      const bId = Number(batchIdStr);
      const chosen = itm.fefoBatches.find((b) => b.id === bId);
      if (chosen) {
        itm.selectedBatchId = bId;
        itm.unitPrice = Number(chosen.selling_price) || itm.unitPrice;
        if (itm.quantity > chosen.available_quantity) {
          itm.quantity = chosen.available_quantity;
        }
      }
    }
    setCart(updated);
  };

  const handleRemoveFromCart = (idx) => {
    setCart(cart.filter((_, i) => i !== idx));
  };

  const calculateSubtotal = () => {
    return cart.reduce((acc, itm) => acc + itm.quantity * itm.unitPrice, 0);
  };

  const calculateTotal = () => {
    const sub = calculateSubtotal();
    const d = Number(discount) || 0;
    const t = Number(tax) || 0;
    return Math.max(0, sub + t - d);
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) {
      showToast('Billing cart is empty.', 'warning');
      return;
    }

    setIsProcessing(true);
    try {
      const payload = {
        customer_name: customerName.trim() || 'Walk-in Customer',
        customer_phone: customerPhone.trim() || null,
        payment_method: paymentMethod,
        discount: Number(discount) || 0,
        tax: Number(tax) || 0,
        items: cart.map((itm) => ({
          medicine_id: itm.medicine.id,
          batch_id: itm.selectedBatchId ? Number(itm.selectedBatchId) : undefined,
          quantity: itm.quantity,
          unit_price: itm.unitPrice,
        })),
      };

      const sale = await createSale(payload);
      showToast(`Invoice ${sale.invoice_number} created successfully!`, 'success');
      setCompletedSale(sale);
      // Reset POS Cart
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscount('0.00');
      setTax('0.00');

      // Refresh medicine stock counts in the background
      getMedicines({ page_size: 100, is_active: true }).then((res) => setMedicines(res.items || []));
    } catch (err) {
      showToast(err.response?.data?.detail || 'Checkout transaction failed.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const filteredMedicines = medicines.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.generic_name && m.generic_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (m.brand && m.brand.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-5">
      {/* View Toggle Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setActiveTab('pos')}
            className={`inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'pos'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>POS Billing Terminal</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'history'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Sales History & Invoices</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center space-x-2 text-xs text-slate-500">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>FEFO Dispensing Active</span>
        </div>
      </div>

      {activeTab === 'pos' ? (
        /* POS TERMINAL INTERFACE */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Medicine Search & Selector (7 columns) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Scan or type medicine brand, generic formulation..."
                  className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50 hover:bg-white transition-colors"
                />
              </div>
            </div>

            {/* Medicines Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
              {filteredMedicines.map((med) => {
                const inCart = cart.find((i) => i.medicine.id === med.id);
                return (
                  <div
                    key={med.id}
                    onClick={() => handleAddToCart(med)}
                    className={`bg-white rounded-2xl border p-4 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between ${
                      inCart ? 'border-emerald-500 bg-emerald-50/20 ring-1 ring-emerald-500' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900 text-xs leading-snug">
                          {med.name}
                        </div>
                        {med.total_stock === 0 ? (
                          <Badge variant="critical" size="xs">Out</Badge>
                        ) : med.is_low_stock ? (
                          <Badge variant="warning" size="xs">Low</Badge>
                        ) : (
                          <Badge variant="success" size="xs">Stock</Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-medium">
                        {med.generic_name || med.brand || 'Standard form'}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Available Units:</span>
                        <span className="font-bold text-slate-800 font-mono">{med.total_stock}</span>
                      </div>
                      <button
                        type="button"
                        className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Cart & Billing Checkout Panel (5 columns) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                    <ShoppingCart className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Billing Cart</h3>
                    <p className="text-[11px] text-slate-500">{cart.length} item(s) selected</p>
                  </div>
                </div>
                {cart.length > 0 && (
                  <button
                    onClick={() => setCart([])}
                    className="text-xs text-rose-600 hover:underline font-semibold"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {/* Cart Items List */}
              <div className="mt-3 space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {cart.length > 0 ? (
                  cart.map((item, idx) => (
                    <div
                      key={item.medicine.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-bold text-slate-900 text-xs">{item.medicine.name}</div>
                          <div className="text-[10px] text-emerald-700 font-mono mt-0.5">
                            Unit Price: ${item.unitPrice.toFixed(2)}
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveFromCart(idx)}
                          className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Quantity Selector & Item Total */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center space-x-1.5 bg-white border border-slate-200 rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(idx, item.quantity - 1)}
                            className="p-1 rounded text-slate-600 hover:bg-slate-100"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            max={item.medicine.total_stock}
                            value={item.quantity}
                            onChange={(e) => handleUpdateQty(idx, Number(e.target.value))}
                            className="w-12 text-center text-xs font-bold text-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(idx, item.quantity + 1)}
                            className="p-1 rounded text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="font-mono font-bold text-slate-900 text-xs">
                          ${(item.quantity * item.unitPrice).toFixed(2)}
                        </div>
                      </div>

                      {/* FEFO Batch Transparency & Manual Override */}
                      {item.fefoBatches && item.fefoBatches.length > 0 && (
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            Batch Allocation (FEFO)
                          </label>
                          <select
                            value={item.selectedBatchId || ''}
                            onChange={(e) => handleBatchChange(idx, e.target.value)}
                            className="w-full text-[11px] font-mono px-2 py-1 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          >
                            <option value="">
                              ⚡ Auto FEFO: {item.fefoBatches[0].batch_number} (Exp: {item.fefoBatches[0].expiry_date})
                            </option>
                            {item.fefoBatches.map((b) => (
                              <option key={b.id} value={b.id}>
                                Batch #{b.batch_number} • Exp {b.expiry_date} • {b.available_quantity} avail • ${Number(b.selling_price).toFixed(2)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-slate-400">
                    <Pill className="w-8 h-8 mx-auto text-slate-300 mb-1 stroke-1" />
                    <p className="text-xs font-semibold text-slate-600">Cart is empty</p>
                    <p className="text-[11px] text-slate-400">Select medicines from the catalog to bill.</p>
                  </div>
                )}
              </div>

              {/* Customer & Payment Inputs */}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Customer Name
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Walk-in Customer"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="e.g. 555-0144"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Payment
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white capitalize"
                    >
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                      <option value="upi">UPI</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Discount ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tax ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={tax}
                      onChange={(e) => setTax(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Checkout Pricing Total & Action */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal:</span>
                  <span className="font-mono font-medium">${calculateSubtotal().toFixed(2)}</span>
                </div>
                {Number(discount) > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount:</span>
                    <span className="font-mono font-medium">-${Number(discount).toFixed(2)}</span>
                  </div>
                )}
                {Number(tax) > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>Tax:</span>
                    <span className="font-mono font-medium">+${Number(tax).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1 border-t border-slate-100">
                  <span>Grand Total:</span>
                  <span className="font-mono text-emerald-700">${calculateTotal().toFixed(2)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCheckout}
                disabled={isProcessing || cart.length === 0}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-colors disabled:opacity-50 flex items-center justify-center space-x-2 cursor-pointer"
              >
                {isProcessing ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Receipt className="w-4 h-4" />
                    <span>Complete Sale & Deduct FEFO Stock</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* SALES HISTORY TAB */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs space-y-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Search sales history by invoice number, customer name, or phone..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50/50"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-semibold">
                  <th className="py-3 px-5">Invoice #</th>
                  <th className="py-3 px-5">Date & Time</th>
                  <th className="py-3 px-5">Customer</th>
                  <th className="py-3 px-5">Payment Method</th>
                  <th className="py-3 px-5 text-center">Items Count</th>
                  <th className="py-3 px-5 text-right">Total Amount</th>
                  <th className="py-3 px-5 text-center">Status</th>
                  <th className="py-3 px-5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyLoading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Loading sales history...
                    </td>
                  </tr>
                ) : salesHistory.length > 0 ? (
                  salesHistory.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-5 font-mono font-bold text-slate-900">
                        {s.invoice_number}
                      </td>
                      <td className="py-3 px-5 text-slate-600">
                        {new Date(s.sale_date).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      <td className="py-3 px-5 font-medium text-slate-800">
                        {s.customer_name || 'Walk-in'}
                      </td>
                      <td className="py-3 px-5 uppercase font-semibold text-slate-600">
                        {s.payment_method}
                      </td>
                      <td className="py-3 px-5 text-center font-bold text-slate-700">
                        {s.items?.length || 0}
                      </td>
                      <td className="py-3 px-5 text-right font-mono font-bold text-slate-900">
                        ${Number(s.total_amount).toFixed(2)}
                      </td>
                      <td className="py-3 px-5 text-center">
                        <Badge variant={s.status === 'completed' ? 'success' : 'default'}>
                          {s.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          onClick={() => setCompletedSale(s)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg font-semibold transition-colors cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Receipt</span>
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No sales history records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={historyPage}
            totalPages={Math.ceil(totalSalesCount / 15)}
            totalItems={totalSalesCount}
            pageSize={15}
            onPageChange={setHistoryPage}
          />
        </div>
      )}

      {/* Printable Receipt Modal */}
      <Modal
        isOpen={!!completedSale}
        onClose={() => setCompletedSale(null)}
        title="Official Sales Invoice Receipt"
        subtitle={`Invoice sequence: ${completedSale?.invoice_number}`}
        maxWidth="max-w-md"
      >
        {completedSale && (
          <div id="printable-receipt" className="space-y-4 text-xs font-sans bg-white p-2">
            {/* Header / Pharmacy Info */}
            <div className="text-center pb-3 border-b border-dashed border-slate-300">
              <h3 className="font-extrabold text-slate-900 text-sm">PHARMAFLOW PHARMACY</h3>
              <p className="text-[11px] text-slate-500">Medical Center Dispensary • License #PH-2026-991</p>
              <div className="mt-2 font-mono text-[10px] text-slate-600">
                Invoice: <strong>{completedSale.invoice_number}</strong><br />
                Date: {new Date(completedSale.sale_date).toLocaleString()}
              </div>
            </div>

            {/* Customer */}
            <div className="text-slate-600 text-[11px]">
              Customer: <strong>{completedSale.customer_name || 'Walk-in'}</strong>{' '}
              {completedSale.customer_phone && `(${completedSale.customer_phone})`}
            </div>

            {/* Items Table */}
            <div className="border-t border-b border-dashed border-slate-300 py-2.5">
              <table className="w-full text-left">
                <thead className="text-[10px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="pb-1">Item / Batch</th>
                    <th className="pb-1 text-center">Qty</th>
                    <th className="pb-1 text-right">Price</th>
                    <th className="pb-1 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {completedSale.items?.map((item) => (
                    <tr key={item.id}>
                      <td className="py-1">
                        <div className="font-bold text-slate-900">
                          {item.medicine_name || medicines.find((m) => m.id === item.medicine_id)?.name || `Med #${item.medicine_id}`}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          Batch: {item.batch_number || `Lot #${item.batch_id}`}
                        </div>
                      </td>
                      <td className="py-1 text-center font-bold">{item.quantity}</td>
                      <td className="py-1 text-right font-mono">${Number(item.unit_price).toFixed(2)}</td>
                      <td className="py-1 text-right font-mono font-bold">${Number(item.total_price).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Summary */}
            <div className="space-y-1 text-right font-mono">
              <div className="text-slate-600">Subtotal: ${Number(completedSale.subtotal).toFixed(2)}</div>
              {Number(completedSale.discount) > 0 && (
                <div className="text-emerald-700">Discount: -${Number(completedSale.discount).toFixed(2)}</div>
              )}
              {Number(completedSale.tax) > 0 && (
                <div className="text-slate-600">Tax: +${Number(completedSale.tax).toFixed(2)}</div>
              )}
              <div className="text-sm font-extrabold text-slate-900 pt-1 border-t border-slate-200">
                Grand Total: ${Number(completedSale.total_amount).toFixed(2)}
              </div>
              <div className="text-[10px] text-slate-500 uppercase">Paid via {completedSale.payment_method}</div>
            </div>

            <div className="text-center pt-2 text-[10px] text-slate-400">
              Thank you for trusting Pharmaflow Health Services!
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 no-print">
              <button
                type="button"
                onClick={() => setCompletedSale(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold flex items-center space-x-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
