'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Loader2, Mail } from 'lucide-react';
import authService from '@/services/authService';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authService.forgotPassword(email.trim().toLowerCase());
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || requestError.message || 'Could not request a reset link. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F8FC] flex items-center justify-center p-4 font-sans text-[#19324D]">
      <section className="w-full max-w-md rounded-2xl border border-[#DFEAF2] bg-white shadow-xl overflow-hidden">
        <header className="border-b border-[#DFEAF2] px-6 py-7 text-center">
          <Image src="/logo.svg" alt="Hertzsoft Technologies" width={240} height={64} className="mx-auto mb-4 h-12 w-auto" priority />
          <h1 className="text-2xl font-bold">Forgot password?</h1>
          <p className="mt-2 text-sm text-[#71869B]">We’ll email you a secure link to reset your ERP password.</p>
        </header>
        <div className="p-6 sm:p-8">
          {submitted ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800" role="status">
              <div className="mb-2 flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" /> Check your inbox</div>
              <p>If an account exists for that email address and email delivery is configured, reset instructions will arrive shortly. The link expires in 15 minutes. If no email arrives, check the backend SMTP settings.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
              <label className="block text-sm font-semibold" htmlFor="reset-email">Account email
                <span className="relative mt-2 block">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71869B]" />
                  <input id="reset-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" className="w-full rounded-lg border border-[#DFEAF2] py-3 pl-10 pr-3 text-sm font-normal outline-none focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15" />
                </span>
              </label>
              <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0077B6] px-4 py-3 text-sm font-bold text-white hover:bg-[#005f92] disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</> : 'Send reset link'}
              </button>
            </form>
          )}
          <Link href="/login" className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-[#0077B6] hover:underline"><ArrowLeft className="h-4 w-4" /> Back to login</Link>
        </div>
      </section>
    </main>
  );
}
