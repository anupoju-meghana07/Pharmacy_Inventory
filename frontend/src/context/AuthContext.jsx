import React, { createContext, useContext, useState, useEffect } from 'react';
import { loginApi, logoutApi, getCurrentUserProfile } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('pharma_user_profile');
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('pharma_access_token'));
  const [loading, setLoading] = useState(true);

  // Validate session against backend on load
  useEffect(() => {
    const verifyExistingSession = async () => {
      const storedToken = localStorage.getItem('pharma_access_token');
      if (storedToken) {
        try {
          const profile = await getCurrentUserProfile();
          setUser(profile);
          localStorage.setItem('pharma_user_profile', JSON.stringify(profile));
        } catch (err) {
          console.warn('Session verification failed; clearing invalid credentials.');
          localStorage.removeItem('pharma_access_token');
          localStorage.removeItem('pharma_user_profile');
          setUser(null);
          setToken(null);
        }
      }
      setLoading(false);
    };

    verifyExistingSession();
  }, []);

  const login = async (username, password) => {
    const data = await loginApi(username, password);
    setToken(data.access_token);
    setUser(data.user);
    localStorage.setItem('pharma_access_token', data.access_token);
    localStorage.setItem('pharma_user_profile', JSON.stringify(data.user));
    return data.user;
  };

  const logout = async () => {
    await logoutApi();
    setUser(null);
    setToken(null);
  };

  const isAuthenticated = !!token && !!user;
  const isAdmin = user?.role === 'admin';
  const isPharmacist = user?.role === 'pharmacist' || user?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated,
        isAdmin,
        isPharmacist,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
