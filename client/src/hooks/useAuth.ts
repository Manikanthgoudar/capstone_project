import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { apiGet } from '../api/client';
import { User } from '../types';

export function useAuth() {
  const { token, user, isLoading, setAuth, clearAuth, setLoading } = useAuthStore();

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    apiGet<{ user: User }>('/auth/me')
      .then(({ user }) => {
        setAuth(token, user);
      })
      .catch(() => {
        clearAuth();
      })
      .finally(() => {
        setLoading(false);
      });
  }, []); // only on mount

  return { token, user, isLoading, isAuthenticated: !!token && !!user };
}
