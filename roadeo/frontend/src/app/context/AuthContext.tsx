import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { User, UserRole } from '../types';
import { AuthContext, type AuthActionResult, type RegisterData } from './authShared';
import {
  AuthServiceError,
  fetchCurrentUser,
  loginWithBackend,
  logoutFromBackendStorage,
  registerWithBackend,
} from '../services/authService';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function readStoredUser(): User | null {
  const raw = localStorage.getItem('roadeo_user');
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());

  const syncUserFromStorage = useCallback(() => {
    setUser(readStoredUser());
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const currentUser = await fetchCurrentUser();
        if (cancelled) return;
        setUser(currentUser);
        localStorage.setItem('roadeo_user', JSON.stringify(currentUser));
      } catch (error) {
        if (cancelled) return;

        if (error instanceof AuthServiceError && error.status === 401) {
          logoutFromBackendStorage();
          localStorage.removeItem('roadeo_user');
          setUser(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (
    email: string,
    password: string,
    sessionRole?: UserRole
  ): Promise<AuthActionResult> => {
    void sessionRole;
    try {
      const authenticatedUser = await loginWithBackend(normalizeEmail(email), password);
      setUser(authenticatedUser);
      localStorage.setItem('roadeo_user', JSON.stringify(authenticatedUser));
      return { success: true };
    } catch (error) {
      if (error instanceof AuthServiceError) {
        return { success: false, error: error.message };
      }

      return { success: false, error: 'Login failed' };
    }
  };

  const register = async (data: RegisterData): Promise<AuthActionResult> => {
    try {
      await registerWithBackend({
        ...data,
        email: normalizeEmail(data.email),
      });
      setUser(null);
      localStorage.removeItem('roadeo_user');
      return { success: true };
    } catch (error) {
      if (error instanceof AuthServiceError) {
        return { success: false, error: error.message };
      }

      return { success: false, error: 'Registration failed' };
    }
  };

  const logout = () => {
    setUser(null);
    logoutFromBackendStorage();
    localStorage.removeItem('roadeo_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        logout,
        syncUserFromStorage,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
