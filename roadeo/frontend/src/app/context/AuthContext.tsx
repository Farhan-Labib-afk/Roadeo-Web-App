import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { User } from '../types'; // type

interface AuthContextType {
  user: User | null;
  login: (
    email: string,
    password: string,
    sessionRole?: 'renter' | 'rentee'
  ) => Promise<{ success: boolean; error?: string }>;
  register: (data: RegisterData) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  syncUserFromStorage: () => void;
  isAuthenticated: boolean;
}

interface RegisterData {
  email: string;
  password: string;
  name: string;
  role: 'renter' | 'rentee';
  phone?: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);

  const syncUserFromStorage = () => {
    const storedUser = localStorage.getItem('roadeo_user');
    setUser(storedUser ? JSON.parse(storedUser) : null);
  };

  useEffect(() => {
    // Load user from localStorage on mount
    syncUserFromStorage();
  }, []);

  const login = async (
    email: string,
    password: string,
    sessionRole?: 'renter' | 'rentee'
  ): Promise<{ success: boolean; error?: string }> => {
    // Mock login - check against stored users
    const usersJson = localStorage.getItem('roadeo_users');
    const users: User[] = usersJson ? JSON.parse(usersJson) : [];
    
    const foundUser = users.find(u => u.email === email);
    
    if (!foundUser) {
      return { success: false, error: 'User not found. Please register first.' };
    }

    // In a real app, we'd verify password here
    const authenticatedUser: User = sessionRole ? { ...foundUser, role: sessionRole } : foundUser;
    setUser(authenticatedUser);
    localStorage.setItem('roadeo_user', JSON.stringify(authenticatedUser));
    return { success: true };
  };

  const register = async (data: RegisterData): Promise<{ success: boolean; error?: string }> => {
    const usersJson = localStorage.getItem('roadeo_users');
    const users: User[] = usersJson ? JSON.parse(usersJson) : [];
    
    // Check if user already exists
    if (users.find(u => u.email === data.email)) {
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
    localStorage.setItem('roadeo_users', JSON.stringify(users));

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
};