import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../shared/contexts/ThemeContext';
import { ToastProvider } from '../../../shared/components/Toast';
import LoginPage from '../pages/LoginPage';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorBoundary } from '../../../shared/components/ErrorBoundary';

const mockLogin = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    isAuthenticated: false,
    login: mockLogin,
    register: vi.fn(),
    logout: vi.fn(),
    refreshProfile: vi.fn()
  })
}));

function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>{ui}</ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Frontend Component Tests', () => {
  beforeEach(() => {
    mockLogin.mockReset();
  });

  it('LoginPage validates empty submission and calls login on valid input', async () => {
    mockLogin.mockResolvedValue({
      user_id: '1',
      name: 'Test Student',
      email: 'student@test.local',
      role: 'STUDENT',
      department: 'CSE'
    });

    renderWithProviders(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/email and password are required/i);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'student@test.local' }
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'TestPass123!' }
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: 'student@test.local',
        password: 'TestPass123!'
      });
    });
  });

  it('EmptyState renders title and description', () => {
    renderWithProviders(
      <EmptyState title="No items" description="Nothing to show yet." />
    );
    expect(screen.getByText('No items')).toBeInTheDocument();
    expect(screen.getByText('Nothing to show yet.')).toBeInTheDocument();
  });

  it('ErrorBoundary catches child rendering error and displays fallback', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Broken(): React.ReactNode {
      throw new Error('Boom');
    }
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Boom');
    spy.mockRestore();
  });
});
