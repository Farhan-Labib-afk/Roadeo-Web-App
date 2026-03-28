import { useCallback, useState, useEffect, type ReactNode } from 'react';
import type { User, UserRole } from '../types';
import { AuthContext, type AuthActionResult, type RegisterData } from './authShared';
import { apiFetch, ApiError, setToken, clearToken, getToken } from '../services/api';

/**function normalizeEmail(email: string): string {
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

function readUsersFromStorage(): User[] {
  const raw = localStorage.getItem('roadeo_users');
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as User[]) : [];
  } catch {
    return [];
  }
}

function writeUsersToStorage(users: User[]): void {
  localStorage.setItem('roadeo_users', JSON.stringify(users));
}

function fallbackUserForRole(role: UserRole, email: string): User {
  return {
    id: `temp_${role}_${Date.now()}`,
    email: email || `${role}@roadeo.local`,
    name: role === 'renter' ? 'Demo Owner' : 'Demo Driver',
    role,
    createdAt: new Date().toISOString(),
  };
} **/

interface AuthResponse {
  token: string;
  user: {
    id:    string;
    email: string;
    name:  string;
    role:  string;
  };
}

interface SessionUser {
  id:        string;
  email:     string;
  name:      string;
  role:      string;
  phone?:    string | null;
  createdAt: string;
}

const USER_CACHE_KEY = 'roadeo_user';

function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function cacheUser(user: User): void {
  localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
}

function clearCachedUser(): void {
  localStorage.removeItem(USER_CACHE_KEY);
}

function mapToUser(src: AuthResponse['user'] | SessionUser): User {
  return {
    id:        src.id,
    email:     src.email,
    name:      src.name,
    role:      src.role as UserRole,
    phone:     'phone' in src && src.phone ? src.phone : undefined,
    createdAt: 'createdAt' in src ? src.createdAt : new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readCachedUser());

  useEffect(() => {
  const token = getToken();

  if (!token) {
  clearCachedUser();
  setTimeout(() => setUser(null), 0); // FIX: avoid synchronous setState in effect — use setTimeout to prevent cascading renders
  return;
  }

  apiFetch<SessionUser>('/auth/session')
    .then((sessionUser) => {
      const mapped = mapToUser(sessionUser);
      setUser(mapped);
      cacheUser(mapped);
    })
    .catch(() => {
      clearToken();
      clearCachedUser();
      setUser(null);
    });
}, []);

  /**const syncUserFromStorage = useCallback(() => {
    setUser(readStoredUser());
  }, []); **/
  const syncUserFromStorage = useCallback(() => {
  const token = getToken();
  if (!token) {
    setUser(null);
    return;
  }

  apiFetch<SessionUser>('/auth/session')
    .then((sessionUser) => {
      const mapped = mapToUser(sessionUser);
      setUser(mapped);
      cacheUser(mapped);
    })
    .catch(() => {
      clearToken();
      clearCachedUser();
      setUser(null);
    });
}, []);

  /**const login = async (
    email: string,
    _password: string,
    sessionRole?: UserRole
  ): Promise<AuthActionResult> => {
    const normalizedEmail = normalizeEmail(email);
    const users = readUsersFromStorage();

    const matchingUser =
      (normalizedEmail ? users.find((candidate) => normalizeEmail(candidate.email) === normalizedEmail) : undefined) ||
      (sessionRole ? users.find((candidate) => candidate.role === sessionRole) : undefined) ||
      users[0];

    let authenticatedUser: User;

    if (matchingUser) {
      authenticatedUser = sessionRole ? { ...matchingUser, role: sessionRole } : matchingUser;
    } else {
      authenticatedUser = fallbackUserForRole(sessionRole ?? 'rentee', normalizedEmail);
      writeUsersToStorage([...users, authenticatedUser]);
    }

    setUser(authenticatedUser);
    localStorage.setItem('roadeo_user', JSON.stringify(authenticatedUser));
    return { success: true };
  }; **/

  const login = useCallback(async (
  email:         string,
  password:      string,
  __sessionRole?: UserRole, // FIX: double-underscore prefix silences unused-var lint rule for intentional compat param
): Promise<AuthActionResult> => {
  try {
    const response = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body:   JSON.stringify({ email, password }),
    });
    setToken(response.token);
    const mapped = mapToUser(response.user);
    setUser(mapped);
    cacheUser(mapped);
    return { success: true };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.isAuthError()) {
        return { success: false, error: 'Invalid email or password' };
      }
      return { success: false, error: err.message };
    }
    return { success: false, error: 'Unable to reach the server. Check your connection and try again.' };
  }
}, []);

  /**const register = async (data: RegisterData): Promise<AuthActionResult> => {
    const users = readUsersFromStorage();

    // Check if user already exists
    if (users.find(u => normalizeEmail(u.email) === normalizeEmail(data.email))) {
      return { success: false, error: 'Email already registered' };
    }

    const newUser: User = {
      id: `user_${Date.now()}`,
      email: data.email,
      name: data.name,
      role: data.role,
      phone: data.phone,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    writeUsersToStorage(users);

    // Registration should not auto-authenticate; user signs in explicitly.
    setUser(null);
    localStorage.removeItem('roadeo_user');

    return { success: true };
  }; **/

  const register = useCallback(async (data: RegisterData): Promise<AuthActionResult> => {
  try {
    await apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body:   JSON.stringify(data),
    });
    return { success: true };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 409) {
        return { success: false, error: 'An account with this email already exists' };
      }
      return { success: false, error: err.message };
    }
    return { success: false, error: 'Unable to reach the server. Check your connection and try again.' };
  }
}, []);

  /** const logout = () => {
    setUser(null);
    localStorage.removeItem('roadeo_user');
  }; **/


  const logout = useCallback(() => {
    clearToken();
    clearCachedUser();
    setUser(null);
    apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
  }, []);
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
