import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { useToast } from '../../../shared/components/Toast';
import { useTheme } from '../../../shared/contexts/ThemeContext';
import { getApiErrorMessage } from '../../../shared/api/client';
import { authService } from '../services/authService';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['auth', 'settings'],
    queryFn: () => authService.getSettings()
  });

  const [overrides, setOverrides] = useState<{
    email_grade?: boolean;
    weekly_summary?: boolean;
    upcoming_deadlines?: boolean;
  }>({});
  const [saving, setSaving] = useState(false);

  if (isLoading) return <PageSkeleton />;

  const emailGrade = overrides.email_grade ?? data?.settings?.email_grade ?? true;
  const weeklySummary = overrides.weekly_summary ?? data?.settings?.weekly_summary ?? true;
  const upcomingDeadlines =
    overrides.upcoming_deadlines ?? data?.settings?.upcoming_deadlines ?? true;

  const handleSave = async () => {
    setSaving(true);
    try {
      await authService.updateSettings({
        theme,
        email_grade: emailGrade,
        weekly_summary: weeklySummary,
        upcoming_deadlines: upcomingDeadlines
      });
      toast.success('Settings saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>

      <Card>
        <CardHeader title="Appearance" description="Choose light or dark interface theme." />
        <div className="flex gap-3">
          {(['light', 'dark'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className={`rounded-xl border px-4 py-2 text-sm font-medium capitalize transition ${
                theme === t
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t} mode
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Notifications" description="Manage alerts for evaluations and deadlines." />
        <div className="space-y-3 text-sm">
          {[
            {
              label: 'Grade & evaluation alerts',
              checked: emailGrade,
              onChange: (v: boolean) => setOverrides((p) => ({ ...p, email_grade: v }))
            },
            {
              label: 'Weekly readiness summary',
              checked: weeklySummary,
              onChange: (v: boolean) => setOverrides((p) => ({ ...p, weekly_summary: v }))
            },
            {
              label: 'Upcoming task deadlines',
              checked: upcomingDeadlines,
              onChange: (v: boolean) => setOverrides((p) => ({ ...p, upcoming_deadlines: v }))
            }
          ].map((item) => (
            <label key={item.label} className="flex items-center justify-between py-1">
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.onChange(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
            </label>
          ))}
        </div>
        <div className="mt-5">
          <Button onClick={handleSave} loading={saving}>
            Save Preferences
          </Button>
        </div>
      </Card>
    </div>
  );
}
