import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { setCsrfToken } from '../../../shared/api/client';
import { queryClient } from '../../../shared/api/queryClient';
import type { User } from '../../../shared/api/types';
import { authService, type LoginPayload, type RegisterPayload } from '../services/authService';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem('user');
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(localStorage.getItem('user') || localStorage.getItem('token'))
  );

  const refreshProfile = useCallback(async () => {
    try {
      const res = await authService.getProfile();
      if (res.user) {
        setUser(res.user);
        localStorage.setItem('user', JSON.stringify(res.user));
      }
    } catch {
      setUser(null);
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      setCsrfToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!loading) return;
    let active = true;
    authService
      .getProfile()
      .then((res) => {
        if (!active) return;
        if (res.user) {
          setUser(res.user);
          localStorage.setItem('user', JSON.stringify(res.user));
        }
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        setCsrfToken(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loading]);

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await authService.login(payload);
    if (res.token) localStorage.setItem('token', res.token);
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    localStorage.setItem('user', JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await authService.register(payload);
    if (res.token) localStorage.setItem('token', res.token);
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    localStorage.setItem('user', JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    const logoutPromise = authService.logout().catch(() => {
      // Ignore network errors on logout
    });
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setCsrfToken(null);
    queryClient.clear();
    setUser(null);
    void logoutPromise;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
