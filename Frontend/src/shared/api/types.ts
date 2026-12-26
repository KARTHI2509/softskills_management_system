export type UserRole = 'STUDENT' | 'FACULTY' | 'PLACEMENT_OFFICER' | 'ADMIN';

export interface User {
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  phone?: string;
  roll_no?: string;
  year?: number;
  cgpa?: number;
  placement_score?: number;
  tenth_pct?: number | null;
  twelfth_pct?: number | null;
  active_backlogs?: number;
  batch_year?: number;
  profile_verified?: boolean;
  verified_at?: string | null;
  specialization?: string;
  created_at?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  [key: string]: unknown;
}

export interface UserSettings {
  theme: 'dark' | 'light';
  accent_color: string;
  font_size: string;
  email_grade: boolean;
  weekly_summary: boolean;
  new_messages: boolean;
  upcoming_deadlines: boolean;
  marketing: boolean;
  notification_channel: string;
}
