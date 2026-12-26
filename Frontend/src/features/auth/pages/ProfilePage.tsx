import React, { useState } from 'react';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { Badge } from '../../../shared/components/Badge';
import { useToast } from '../../../shared/components/Toast';
import { getApiErrorMessage } from '../../../shared/api/client';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [rollNo, setRollNo] = useState(user?.roll_no || '');
  const [year, setYear] = useState(String(user?.year ?? 4));
  const [cgpa, setCgpa] = useState(String(user?.cgpa ?? ''));
  const [tenthPct, setTenthPct] = useState(user?.tenth_pct != null ? String(user.tenth_pct) : '');
  const [twelfthPct, setTwelfthPct] = useState(user?.twelfth_pct != null ? String(user.twelfth_pct) : '');
  const [backlogs, setBacklogs] = useState(String(user?.active_backlogs ?? 0));
  const [batchYear, setBatchYear] = useState(String(user?.batch_year ?? 2026));
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authService.updateProfile({
        name,
        phone,
        department,
        ...(user?.role === 'STUDENT'
          ? {
              roll_no: rollNo || undefined,
              year: Number(year) || 4,
              cgpa: cgpa !== '' ? Number(cgpa) : undefined,
              tenth_pct: tenthPct !== '' ? Number(tenthPct) : null,
              twelfth_pct: twelfthPct !== '' ? Number(twelfthPct) : null,
              active_backlogs: Number(backlogs) || 0,
              batch_year: Number(batchYear) || 2026
            }
          : {})
      });
      await refreshProfile();
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPw(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password changed successfully.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to change password.'));
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Profile</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
        </div>
        <div className="flex items-center gap-2">
          {user?.role === 'STUDENT' && (
            <Badge variant={user.profile_verified ? 'success' : 'warning'}>
              {user.profile_verified ? 'TPO Verified' : 'Pending Verification'}
            </Badge>
          )}
          <Badge variant="info">{user?.role}</Badge>
        </div>
      </div>

      <Card>
        <CardHeader title="Account Details" description="Keep your contact and academic details accurate for placement drives." />
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input
              label="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              required
            />
          </div>
          {user?.role === 'STUDENT' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Input label="Roll No" value={rollNo} onChange={(e) => setRollNo(e.target.value)} />
                <Input label="CGPA" type="number" step="0.01" min={0} max={10} value={cgpa} onChange={(e) => setCgpa(e.target.value)} />
                <Input label="Active Backlogs" type="number" min={0} max={50} value={backlogs} onChange={(e) => setBacklogs(e.target.value)} />
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <Input label="10th %" type="number" step="0.1" min={0} max={100} value={tenthPct} onChange={(e) => setTenthPct(e.target.value)} />
                <Input label="12th %" type="number" step="0.1" min={0} max={100} value={twelfthPct} onChange={(e) => setTwelfthPct(e.target.value)} />
                <Input label="Year" type="number" min={1} max={4} value={year} onChange={(e) => setYear(e.target.value)} />
                <Input label="Batch Year" type="number" min={2020} max={2035} value={batchYear} onChange={(e) => setBatchYear(e.target.value)} />
              </div>
              <p className="text-xs text-slate-500">
                Updating CGPA, 10th/12th %, or active backlogs resets TPO verification until re-approved.
              </p>
            </>
          )}
          <Button type="submit" loading={saving}>
            Save Changes
          </Button>
        </form>
      </Card>

      <Card>
        <CardHeader title="Security" description="Change your account password." />
        <form onSubmit={handleChangePassword} className="space-y-4">
          <Input
            label="Current Password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
          <Input
            label="New Password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min 8 chars, letter + number"
            required
          />
          <Button type="submit" variant="secondary" loading={changingPw}>
            Update Password
          </Button>
        </form>
      </Card>
    </div>
  );
}
