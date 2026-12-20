import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { useToast } from '../../../shared/components/Toast';
import { getApiErrorMessage } from '../../../shared/api/client';
import { authService } from '../services/authService';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim() || newPassword.length < 8) {
      toast.error('Valid token and 8+ character password required.');
      return;
    }
    setSubmitting(true);
    try {
      await authService.resetPassword(token.trim(), newPassword);
      toast.success('Password reset! Please sign in.');
      navigate('/login');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Invalid or expired reset token.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Set new password</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Enter your reset token and choose a strong new password.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Reset Token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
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
        <Button type="submit" loading={submitting} className="w-full">
          Update Password
        </Button>
      </form>
      <p className="text-center text-sm">
        <Link to="/login" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
