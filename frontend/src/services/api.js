import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Attach JWT Bearer Token automatically
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('pharma_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Handle Token Expiration and Session Logout
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('pharma_access_token');
      localStorage.removeItem('pharma_user_profile');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// --- AUTH APIS ---
export const loginApi = async (username, password) => {
  const response = await api.post('/api/auth/login', { username, password });
  return response.data;
};

export const logoutApi = async () => {
  try {
    await api.post('/api/auth/logout');
  } catch (err) {
    // Ignore error if already unauthorized
  } finally {
    localStorage.removeItem('pharma_access_token');
    localStorage.removeItem('pharma_user_profile');
  }
};

export const getCurrentUserProfile = async () => {
  const response = await api.get('/api/auth/me');
  return response.data;
};

// --- SYSTEM HEALTH ---
export const checkBackendHealth = async () => {
  const response = await api.get('/');
  return response.data;
};

export const checkDatabaseHealth = async () => {
  const response = await api.get('/db-health');
  return response.data;
};

// --- CATEGORIES APIS ---
export const getCategories = async (params = {}) => {
  const response = await api.get('/api/categories', { params });
  return response.data;
};

export const getCategoryById = async (id) => {
  const response = await api.get(`/api/categories/${id}`);
  return response.data;
};

export const createCategory = async (data) => {
  const response = await api.post('/api/categories', data);
  return response.data;
};

export const updateCategory = async (id, data) => {
  const response = await api.put(`/api/categories/${id}`, data);
  return response.data;
};

export const deleteCategory = async (id) => {
  const response = await api.delete(`/api/categories/${id}`);
  return response.data;
};

// --- SUPPLIERS APIS ---
export const getSuppliers = async (params = {}) => {
  const response = await api.get('/api/suppliers', { params });
  return response.data;
};

export const getSupplierById = async (id) => {
  const response = await api.get(`/api/suppliers/${id}`);
  return response.data;
};

export const getSupplierPerformance = async (id) => {
  const response = await api.get(`/api/suppliers/${id}/performance`);
  return response.data;
};

export const createSupplier = async (data) => {
  const response = await api.post('/api/suppliers', data);
  return response.data;
};

export const updateSupplier = async (id, data) => {
  const response = await api.put(`/api/suppliers/${id}`, data);
  return response.data;
};

export const deleteSupplier = async (id) => {
  const response = await api.delete(`/api/suppliers/${id}`);
  return response.data;
};

// --- MEDICINES APIS ---
export const getMedicines = async (params = {}) => {
  const response = await api.get('/api/medicines', { params });
  return response.data;
};

export const getMedicineById = async (id) => {
  const response = await api.get(`/api/medicines/${id}`);
  return response.data;
};

export const createMedicine = async (data) => {
  const response = await api.post('/api/medicines', data);
  return response.data;
};

export const updateMedicine = async (id, data) => {
  const response = await api.put(`/api/medicines/${id}`, data);
  return response.data;
};

export const deleteMedicine = async (id) => {
  const response = await api.delete(`/api/medicines/${id}`);
  return response.data;
};

// --- BATCHES APIS ---
export const getBatches = async (params = {}) => {
  const response = await api.get('/api/batches', { params });
  return response.data;
};

export const getBatchById = async (id) => {
  const response = await api.get(`/api/batches/${id}`);
  return response.data;
};

export const getFefoBatches = async (medicineId) => {
  const response = await api.get(`/api/batches/fefo/${medicineId}`);
  return response.data;
};

export const createBatch = async (data) => {
  const response = await api.post('/api/batches', data);
  return response.data;
};

export const updateBatch = async (id, data) => {
  const response = await api.put(`/api/batches/${id}`, data);
  return response.data;
};

// --- PURCHASES APIS ---
export const getPurchases = async (params = {}) => {
  const response = await api.get('/api/purchases', { params });
  return response.data;
};

export const getPurchaseById = async (id) => {
  const response = await api.get(`/api/purchases/${id}`);
  return response.data;
};

export const createPurchase = async (data) => {
  const response = await api.post('/api/purchases', data);
  return response.data;
};

// --- SALES & BILLING APIS ---
export const getSales = async (params = {}) => {
  const response = await api.get('/api/sales', { params });
  return response.data;
};

export const getSaleById = async (id) => {
  const response = await api.get(`/api/sales/${id}`);
  return response.data;
};

export const createSale = async (data) => {
  const response = await api.post('/api/sales', data);
  return response.data;
};

// --- INVENTORY APIS ---
export const getInventorySummary = async () => {
  const response = await api.get('/api/inventory/summary');
  return response.data;
};

export const getStockMovements = async (params = {}) => {
  const response = await api.get('/api/inventory/movements', { params });
  return response.data;
};

// --- ALERTS APIS ---
export const getAlerts = async (params = {}) => {
  const response = await api.get('/api/alerts', { params });
  return response.data;
};

export const scanAlerts = async (nearExpiryDays = 90) => {
  const response = await api.post(`/api/alerts/scan?near_expiry_days=${nearExpiryDays}`);
  return response.data;
};

export const resolveAlert = async (id) => {
  const response = await api.put(`/api/alerts/${id}/resolve`);
  return response.data;
};

// --- REPORTS APIS ---
export const getSalesAnalytics = async (days = 30, startDate = null, endDate = null) => {
  const params = { days };
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;
  const response = await api.get('/api/reports/sales', { params });
  return response.data;
};

export const getPurchaseAnalytics = async (days = 30, startDate = null, endDate = null) => {
  const params = { days };
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;
  const response = await api.get('/api/reports/purchases', { params });
  return response.data;
};

export const getSuppliersReport = async () => {
  const response = await api.get('/api/reports/suppliers');
  return response.data;
};

export const getMedicineVelocity = async (limit = 10) => {
  const response = await api.get(`/api/reports/movement-velocity?limit=${limit}`);
  return response.data;
};

export const downloadSalesCsv = async (startDate, endDate) => {
  const params = {};
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;
  const response = await api.get('/api/reports/export/sales-csv', {
    params,
    responseType: 'blob',
  });
  return response.data;
};

export const downloadInventoryCsv = async () => {
  const response = await api.get('/api/reports/export/inventory-csv', {
    responseType: 'blob',
  });
  return response.data;
};

export const downloadPurchasesCsv = async (startDate, endDate) => {
  const params = {};
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;
  const response = await api.get('/api/reports/export/purchases-csv', {
    params,
    responseType: 'blob',
  });
  return response.data;
};

export const downloadSuppliersCsv = async () => {
  const response = await api.get('/api/reports/export/suppliers-csv', {
    responseType: 'blob',
  });
  return response.data;
};

export const getSalesCsvUrl = () => `${API_BASE_URL}/api/reports/export/sales-csv`;
export const getInventoryCsvUrl = () => `${API_BASE_URL}/api/reports/export/inventory-csv`;

// --- USERS APIS (ADMIN ONLY) ---
export const getUsers = async (params = {}) => {
  const response = await api.get('/api/users', { params });
  return response.data;
};

export const getUserById = async (id) => {
  const response = await api.get(`/api/users/${id}`);
  return response.data;
};

export const createUser = async (data) => {
  const response = await api.post('/api/users', data);
  return response.data;
};

export const updateUser = async (id, data) => {
  const response = await api.put(`/api/users/${id}`, data);
  return response.data;
};

export const deleteUser = async (id) => {
  const response = await api.delete(`/api/users/${id}`);
  return response.data;
};

export default api;
