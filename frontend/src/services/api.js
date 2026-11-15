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
      // Redirect to login if not already on the login page
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Auth Service APIs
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

// System Health APIs
export const checkBackendHealth = async () => {
  const response = await api.get('/');
  return response.data;
};

export const checkDatabaseHealth = async () => {
  const response = await api.get('/db-health');
  return response.data;
};

export default api;
