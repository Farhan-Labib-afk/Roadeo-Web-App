import { useState, type ReactNode } from "react";
import type { User, UserRole } from "../types";
import { STORAGE_KEYS } from "../utils/mockData";
import { AuthContext, type AuthActionResult, type RegisterData } from "./authShared";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function readUsersFromStorage(): User[] {
  const raw = localStorage.getItem(STORAGE_KEYS.users);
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
  localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
}

function readUserSession(): User | null {
  const raw = localStorage.getItem(STORAGE_KEYS.user);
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
  const [user, setUser] = useState<User | null>(() => readUserSession());

  const syncUserFromStorage = () => {
    setUser(readUserSession());
  };

  const login = async (
    email: string,
    password: string,
    sessionRole?: UserRole,
  ): Promise<AuthActionResult> => {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return { success: false, error: "Email is required" };
    }
    if (!password.trim()) {
      return { success: false, error: "Password is required" };
    }

    const users = readUsersFromStorage();
    const foundUser = users.find((candidate) => normalizeEmail(candidate.email) === normalizedEmail);

    if (!foundUser) {
      return { success: false, error: "User not found. Please register first." };
    }

    // Password storage/verification is intentionally mocked in this frontend-only phase.
    const authenticatedUser: User = sessionRole
      ? {
          ...foundUser,
          role: sessionRole,
        }
      : foundUser;

    setUser(authenticatedUser);
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(authenticatedUser));
    return { success: true };
  };

  const register = async (data: RegisterData): Promise<AuthActionResult> => {
    const normalizedEmail = normalizeEmail(data.email);
    const normalizedName = data.name.trim();

    if (!normalizedName) {
      return { success: false, error: "Name is required" };
    }
    if (!normalizedEmail) {
      return { success: false, error: "Email is required" };
    }
    if (data.password.trim().length < 6) {
      return { success: false, error: "Password must be at least 6 characters" };
    }

    const users = readUsersFromStorage();
    const exists = users.some((candidate) => normalizeEmail(candidate.email) === normalizedEmail);

    if (exists) {
      return { success: false, error: "Email already registered" };
    }

    const newUser: User = {
      id: `user_${Date.now()}`,
      email: normalizedEmail,
      name: normalizedName,
      role: data.role,
      phone: data.phone?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    writeUsersToStorage([...users, newUser]);

    // Registration should not auto-authenticate. Login flow handles session creation.
    setUser(null);
    localStorage.removeItem(STORAGE_KEYS.user);

    return { success: true };
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(STORAGE_KEYS.user);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        syncUserFromStorage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
