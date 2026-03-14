import { useCallback, useState, type ReactNode } from 'react';
import type { User, UserRole } from '../types';
import { AuthContext, type AuthActionResult, type RegisterData } from './authShared';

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
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());

  const syncUserFromStorage = useCallback(() => {
    setUser(readStoredUser());
  }, []);

  const login = async (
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
  };

  const register = async (data: RegisterData): Promise<AuthActionResult> => {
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
  };

  const logout = () => {
    setUser(null);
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
