import React, { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  ClipboardCheck,
  Code2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  Settings,
  Shield,
  Sun,
  Trophy,
  User as UserIcon,
  Users,
  Video,
  X
} from 'lucide-react';
import { useAuth } from '../../features/auth/context/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { apiGet } from '../api/client';
import type { UserRole } from '../api/types';
import { cn } from '../lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['STUDENT'] },
  { to: '/student/drives', label: 'Campus Drives', icon: Briefcase, roles: ['STUDENT'] },
  { to: '/student/tasks', label: 'My Tasks', icon: ClipboardCheck, roles: ['STUDENT'] },
  { to: '/communication', label: 'Communication', icon: Mic, roles: ['STUDENT'] },
  { to: '/mock-interview', label: 'Mock Interview', icon: Video, roles: ['STUDENT'] },
  { to: '/aptitude', label: 'Aptitude', icon: BookOpen, roles: ['STUDENT'] },
  { to: '/coding', label: 'Coding Arena', icon: Code2, roles: ['STUDENT'] },
  { to: '/resume-builder', label: 'Resume Builder', icon: FileText, roles: ['STUDENT'] },
  { to: '/advisor', label: 'AI Career Advisor', icon: Bot, roles: ['STUDENT'] },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy, roles: ['STUDENT'] },
  { to: '/faculty/dashboard', label: 'Faculty Hub', icon: LayoutDashboard, roles: ['FACULTY'] },
  { to: '/faculty/tasks', label: 'Task Manager', icon: ClipboardCheck, roles: ['FACULTY', 'ADMIN'] },
  { to: '/faculty/questions', label: 'Question Bank', icon: BookOpen, roles: ['FACULTY'] },
  { to: '/placement/dashboard', label: 'Placement Hub', icon: Briefcase, roles: ['PLACEMENT_OFFICER'] },
  { to: '/admin/dashboard', label: 'Admin Console', icon: Shield, roles: ['ADMIN'] },
  {
    to: '/live-interview/schedule',
    label: 'Live Interviews',
    icon: Video,
    roles: ['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']
  },
  {
    to: '/group-discussion',
    label: 'Group Discussion',
    icon: Users,
    roles: ['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']
  },
  {
    to: '/forum',
    label: 'Forum',
    icon: MessageSquare,
    roles: ['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']
  },
  {
    to: '/reports',
    label: 'Reports',
    icon: BarChart3,
    roles: ['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']
  }
];

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => apiGet<{ success: boolean; count: number }>('/notifications/count'),
    enabled: Boolean(user),
    refetchInterval: 60_000
  });

  const unreadCount = unreadData?.count ?? 0;
  const visibleItems = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
        <Link to="/" className="flex items-center gap-2.5 font-bold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <GraduationCap className="h-4 w-4" />
          </span>
          <span>SkillForge</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <Link
          to="/profile"
          onClick={() => setSidebarOpen(false)}
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <UserIcon className="h-4 w-4" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{user?.name}</p>
            <p className="truncate text-xs text-slate-500">{user?.role}</p>
          </div>
        </Link>
        <div className="mt-1 flex items-center gap-1">
          <Link
            to="/settings"
            onClick={() => setSidebarOpen(false)}
            className="flex flex-1 items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <Settings className="h-3.5 w-3.5" />
            Settings
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex flex-1 items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-slate-900">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-900/85">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden text-sm font-medium text-slate-500 sm:inline dark:text-slate-400">
              {user?.department ? `${user.department} Department` : 'Placement Readiness'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <Link
              to="/profile"
              className="hidden items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 sm:flex dark:border-slate-800 dark:hover:bg-slate-800"
            >
              <Award className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              {user?.name}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
