import { useState, useEffect, useCallback } from 'react';
import { getAdminKey, clearAdminKey } from '../lib/api.js';

export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    setIsAuthenticated(!!getAdminKey());

    const handleStorage = () => {
      setIsAuthenticated(!!getAdminKey());
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const logout = useCallback(() => {
    clearAdminKey();
    setIsAuthenticated(false);
    window.location.href = '/login';
  }, []);

  return { isAuthenticated, logout };
}
