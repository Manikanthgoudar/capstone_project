import { create } from 'zustand';
import { User } from '../types';

interface AuthState {
  token: string | null;
  user: User | null;
  isLoading: boolean;
  setAuth: (token: string, user: User) => void;
  clearAuth: () => void;
  setLoading: (v: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('camd_token'),
  user: (() => {
    try {
      const raw = localStorage.getItem('camd_user');
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  })(),
  isLoading: true,

  setAuth: (token, user) => {
    localStorage.setItem('camd_token', token);
    localStorage.setItem('camd_user', JSON.stringify(user));
    set({ token, user });
  },

  clearAuth: () => {
    localStorage.removeItem('camd_token');
    localStorage.removeItem('camd_user');
    set({ token: null, user: null });
  },

  setLoading: (v) => set({ isLoading: v }),
}));
