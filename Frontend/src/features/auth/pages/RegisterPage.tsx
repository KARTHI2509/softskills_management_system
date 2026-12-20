import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { useToast } from '../../../shared/components/Toast';
import { getApiErrorMessage } from '../../../shared/api/client';
import { useAuth } from '../context/AuthContext';
import { getDashboardRouteForRole } from '../services/authService';

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState<'STUDENT' | 'FACULTY'>('STUDENT');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [rollNo, setRollNo] = useState('');
  const [year, setYear] = useState('4');
  const [cgpa, setCgpa] = useState('8.0');
  const [specialization, setSpecialization] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        department: department.trim() || 'CSE',
        ...(role === 'STUDENT'
          ? {
              rollNo: rollNo.trim() || undefined,
              year: Number(year) || 4,
              cgpa: Number(cgpa) || 8.0
            }
          : { specialization: specialization.trim() || 'Soft Skills & Placement' })
      });
      toast.success('Account created successfully!');
      navigate(getDashboardRouteForRole(user.role), { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Registration failed.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Create account</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Register as a Student or Faculty mentor.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(['STUDENT', 'FACULTY'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                role === r
                  ? 'bg-white text-indigo-600 shadow-xs dark:bg-slate-900 dark:text-indigo-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {r === 'STUDENT' ? 'Student' : 'Faculty'}
            </button>
          ))}
        </div>

        <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input
          label="Email Address"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Min 8 chars, letter + number"
          required
        />
        <Input
          label="Department"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          required
        />

        {role === 'STUDENT' ? (
          <div className="grid grid-cols-3 gap-2">
            <Input
              label="Roll No"
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value)}
              placeholder="23CS001"
            />
            <Input
              label="Year"
              type="number"
              min={1}
              max={4}
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
            <Input
              label="CGPA"
              type="number"
              step="0.1"
              min={0}
              max={10}
              value={cgpa}
              onChange={(e) => setCgpa(e.target.value)}
            />
          </div>
        ) : (
          <Input
            label="Specialization"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            placeholder="HR & Communication"
          />
        )}

        <Button type="submit" loading={submitting} className="w-full">
          Create Account
        </Button>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          Sign in
        </Link>
      </p>
    </div>
  );
}
