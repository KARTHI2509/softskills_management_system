import { apiGet, apiPost, apiPut } from '../../../shared/api/client';
import type { User, UserRole, UserSettings } from '../../../shared/api/types';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role: 'STUDENT' | 'FACULTY';
  department: string;
  rollNo?: string;
  year?: number;
  cgpa?: number;
  specialization?: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  csrfToken?: string;
  user: User;
  message?: string;
}

export function getDashboardRouteForRole(role?: UserRole): string {
  switch (role) {
    case 'FACULTY':
      return '/faculty/dashboard';
    case 'PLACEMENT_OFFICER':
      return '/placement/dashboard';
    case 'ADMIN':
      return '/admin/dashboard';
    default:
      return '/student/dashboard';
  }
}

export const authService = {
  login: (payload: LoginPayload) => apiPost<AuthResponse, LoginPayload>('/auth/login', payload),
  register: (payload: RegisterPayload) =>
    apiPost<AuthResponse, RegisterPayload>('/auth/register', payload),
  logout: () => apiPost<{ success: boolean }>('/auth/logout'),
  getProfile: () => apiGet<{ success: boolean; user: User }>('/auth/profile'),
  updateProfile: (payload: Partial<User>) =>
    apiPut<{ success: boolean; user: User }>('/auth/profile', payload),
  forgotPassword: (email: string) =>
    apiPost<{ success: boolean; message: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) =>
    apiPost<{ success: boolean; message: string }>('/auth/reset-password', { token, newPassword }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiPut<{ success: boolean; message: string }>('/auth/change-password', {
      currentPassword,
      newPassword
    }),
  getSettings: () => apiGet<{ success: boolean; settings: UserSettings }>('/auth/settings'),
  updateSettings: (payload: Partial<UserSettings>) =>
    apiPut<{ success: boolean; settings: UserSettings }>('/auth/settings', payload)
};
