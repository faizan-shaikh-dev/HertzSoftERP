'use client';

import { Suspense, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import authService from '@/services/authService';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#F4F8FC]" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await authService.resetPassword({ token, new_password: newPassword, confirm_password: confirmPassword });
      setSuccess(true);
      setTimeout(() => router.replace('/login?passwordReset=1'), 1500);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || requestError.message || 'Could not reset the password. Request a new link and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F8FC] flex items-center justify-center p-4 font-sans text-[#19324D]">
      <section className="w-full max-w-md rounded-2xl border border-[#DFEAF2] bg-white shadow-xl overflow-hidden">
        <header className="border-b border-[#DFEAF2] px-6 py-7 text-center">
          <Image src="/logo.svg" alt="Hertzsoft Technologies" width={240} height={64} className="mx-auto mb-4 h-12 w-auto" priority />
          <h1 className="text-2xl font-bold">Set a new password</h1>
          <p className="mt-2 text-sm text-[#71869B]">Choose a new password for your ERP account.</p>
        </header>
        <div className="p-6 sm:p-8">
          {success ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800" role="status"><CheckCircle2 className="mr-2 inline h-5 w-5" />Password updated. Redirecting you to login…</div>
          ) : !token ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700" role="alert">This reset link is missing or invalid. Request a fresh link.</div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
              <label className="block text-sm font-semibold" htmlFor="new-password">New password
                <span className="relative mt-2 block"><KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71869B]" /><input id="new-password" type="password" required minLength={6} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-lg border border-[#DFEAF2] py-3 pl-10 pr-3 text-sm font-normal outline-none focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15" /></span>
              </label>
              <label className="block text-sm font-semibold" htmlFor="confirm-password">Confirm new password
                <input id="confirm-password" type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-[#DFEAF2] px-3 py-3 text-sm font-normal outline-none focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15" />
              </label>
              <p className="text-xs text-[#71869B]">Use at least 6 characters. The reset link can be used once and expires after 15 minutes.</p>
              <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0077B6] px-4 py-3 text-sm font-bold text-white hover:bg-[#005f92] disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Updating…</> : 'Update password'}
              </button>
            </form>
          )}
          {!success && <Link href="/login" className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-[#0077B6] hover:underline"><ArrowLeft className="h-4 w-4" /> Back to login</Link>}
        </div>
      </section>
    </main>
  );
}
