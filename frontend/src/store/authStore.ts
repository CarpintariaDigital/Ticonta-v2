import { create } from 'zustand';
import type { LocalUserItem } from '@/services/db';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Gerente' | 'Operador' | 'Mecânico' | 'Garçom';
  operatorCode: string;
  allowedModules?: string[];
  shiftActive: boolean;
}

export interface Company {
  name: string;
  nuit: string;
  address: string;
  phone: string;
  currency: string;
  taxRate: number;
}

interface AuthState {
  user: User | null;
  company: Company;
  isAuthenticated: boolean;
  login: (email: string, role?: User['role']) => void;
  loginWithLocalUser: (localUser: LocalUserItem) => void;
  logout: () => void;
  toggleShift: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: {
    id: 'USR-0941',
    name: 'Ildino Engenheiro',
    email: 'ildino@carpintaria.digital',
    role: 'Admin',
    operatorCode: 'OP-01',
    allowedModules: ['*'],
    shiftActive: true,
  },
  company: {
    name: 'Carpintaria Digital & Serviços',
    nuit: '100482914',
    address: 'Av. Eduardo Mondlane, 1420 - Maputo',
    phone: '+258 84 000 0000',
    currency: 'MZN',
    taxRate: 16,
  },
  isAuthenticated: true,
  login: (email: string, role: User['role'] = 'Operador') => {
    set({
      user: {
        id: `USR-${Math.floor(1000 + Math.random() * 9000)}`,
        name: email.split('@')[0],
        email,
        role,
        operatorCode: role === 'Admin' ? 'OP-01' : 'OP-02',
        allowedModules: role === 'Admin' ? ['*'] : undefined,
        shiftActive: true,
      },
      isAuthenticated: true,
    });
  },
  loginWithLocalUser: (localUser: LocalUserItem) => {
    set({
      user: {
        id: `USR-${localUser.id ?? 1}`,
        name: localUser.name,
        email: localUser.email,
        role: localUser.role,
        operatorCode: localUser.operatorCode,
        allowedModules: localUser.allowedModules,
        shiftActive: true,
      },
      isAuthenticated: true,
    });
  },
  logout: () => set({ user: null, isAuthenticated: false }),
  toggleShift: () =>
    set((state) =>
      state.user
        ? { user: { ...state.user, shiftActive: !state.user.shiftActive } }
        : state
    ),
}));
