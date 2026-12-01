import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, ArrowRight, AlertCircle } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { apiPost } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { User as UserType } from '../types';

export function SignIn() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiPost<{ token: string; user: UserType }>('/auth/signin', form);
      setAuth(res.token, res.user);
      navigate('/app/overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="px-6 py-4 border-b border-slate-100 bg-white flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-display font-bold text-slate-800">
          <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect width="32" height="32" rx="9" fill="#14b8a6" />
            <circle cx="9" cy="16" r="2.6" fill="white" />
            <circle cx="16" cy="16" r="2.6" fill="white" opacity="0.85" />
            <circle cx="23" cy="16" r="2.6" fill="white" opacity="0.7" />
          </svg>
          CAMD
        </Link>
        <span className="text-sm text-slate-500">
          Need an account?{' '}
          <Link to="/signup" className="text-teal-600 hover:underline font-medium">Sign up</Link>
        </span>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-8">
            <h1 className="font-display text-2xl font-bold text-slate-800 mb-1">Welcome back</h1>
            <p className="text-slate-500 text-sm mb-6">Sign in to your account.</p>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-coral-50 border border-coral-100 text-coral-600 text-sm mb-5" role="alert">
                <AlertCircle size={16} className="flex-shrink-0" />
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">Email address</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    required
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800
                               focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent
                               placeholder:text-slate-400 text-sm"
                    aria-required="true"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    required
                    placeholder="Your password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800
                               focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent
                               placeholder:text-slate-400 text-sm"
                    aria-required="true"
                  />
                </div>
              </div>

              <Button type="submit" loading={loading} className="w-full" size="lg" rightIcon={<ArrowRight size={18} />}>
                Sign in
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
