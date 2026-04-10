import { createContext, useContext } from "react";
import type { User, UserRole } from "../types";

type RegisterRole = Exclude<UserRole, "admin">;

export type AuthActionResult = {
  success: boolean;
  error?: string;
};

export type RegisterData = {
  email: string;
  password: string;
  name: string;
  role: RegisterRole;
  phone?: string;
};

export type AuthContextType = {
  user: User | null;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  login: (
    email: string,
    password: string,
    sessionRole?: UserRole,
  ) => Promise<AuthActionResult>;
  register: (data: RegisterData) => Promise<AuthActionResult>;
  logout: () => void;
  syncUserFromStorage: () => void;
};

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
