import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User, UserRole } from '../types';
import { AuthContext, type AuthActionResult, type RegisterData } from './authShared';
import {
  AuthServiceError,
  fetchCurrentUser,
  loginWithBackend,
  logoutFromBackend,
  registerWithBackend,
} from '../services/authService';
import {
  clearAuthToken,
  clearCachedAuthUser,
  readAuthToken,
  readCachedAuthUser,
  writeCachedAuthUser,
} from '../services/authStorage';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const mountedRef = useRef(true);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(() => !readAuthToken());

  useEffect(() => {
    // React Strict Mode re-runs effects during development, so we need to
    // restore the mounted flag on each effect setup rather than only on init.
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const restoreAuthenticatedUser = useCallback(async () => {
    const token = readAuthToken();

    if (!token) {
      if (!mountedRef.current) return;
      clearCachedAuthUser();
      setUser(null);
      setIsAuthReady(true);
      return;
    }

    if (mountedRef.current) {
      setIsAuthReady(false);
    }

    try {
      const currentUser = await fetchCurrentUser({ token });
      if (!mountedRef.current) return;
      setUser(currentUser);
      writeCachedAuthUser(currentUser);
    } catch (error) {
      if (!mountedRef.current) return;

      if (
        error instanceof AuthServiceError &&
        (error.status === 401 || error.code === 'ACCOUNT_SUSPENDED')
      ) {
        clearAuthToken();
        clearCachedAuthUser();
        setUser(null);
      } else {
        const cachedUser = readCachedAuthUser();
        setUser((currentUser) => cachedUser ?? currentUser);
      }
    } finally {
      if (mountedRef.current) {
        setIsAuthReady(true);
      }
    }
  }, []);

  const syncUserFromStorage = useCallback(() => {
    void restoreAuthenticatedUser();
  }, [restoreAuthenticatedUser]);

  useEffect(() => {
    if (!isAuthReady) {
      void restoreAuthenticatedUser();
    }
  }, [isAuthReady, restoreAuthenticatedUser]);

  const login = async (
    email: string,
    password: string,
    sessionRole?: UserRole,
  ): Promise<AuthActionResult> => {
    void sessionRole;

    try {
      const authenticatedUser = await loginWithBackend(normalizeEmail(email), password);
      setUser(authenticatedUser);
      writeCachedAuthUser(authenticatedUser);
      setIsAuthReady(true);
      return { success: true };
    } catch (error) {
      clearAuthToken();
      clearCachedAuthUser();

      if (error instanceof AuthServiceError) {
        setUser(null);
        setIsAuthReady(true);
        return { success: false, error: error.message };
      }

      setUser(null);
      setIsAuthReady(true);
      return {
        success: false,
        error: error instanceof Error && error.message.trim() ? error.message : 'Login failed',
      };
    }
  };

  const register = async (data: RegisterData): Promise<AuthActionResult> => {
    try {
      await registerWithBackend({
        ...data,
        email: normalizeEmail(data.email),
      });
      setUser(null);
      setIsAuthReady(true);
      return { success: true };
    } catch (error) {
      if (error instanceof AuthServiceError) {
        setIsAuthReady(true);
        return { success: false, error: error.message };
      }

      setIsAuthReady(true);
      return { success: false, error: 'Registration failed' };
    }
  };

  const logout = () => {
    setUser(null);
    setIsAuthReady(true);
    clearCachedAuthUser();
    void logoutFromBackend();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthReady,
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
