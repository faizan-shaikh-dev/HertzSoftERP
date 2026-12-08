'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { Mail, Lock, AlertCircle, Loader2, ArrowRight, Eye, EyeOff } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const clearAfterLogout = () => {
      if (sessionStorage.getItem('hz_clear_login_form') !== 'true') return;
      sessionStorage.removeItem('hz_clear_login_form');
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setError('');
    };

    clearAfterLogout();
    window.addEventListener('pageshow', clearAfterLogout);
    return () => window.removeEventListener('pageshow', clearAfterLogout);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await login({ email, password });
      setEmail('');
      setPassword('');
      setShowPassword(false);
      toast.success(`Welcome back, ${res?.data?.user?.full_name || 'Admin'}!`);
      // AuthContext automatically redirects to '/'
    } catch (err) {
      const msg = err.message || 'Invalid email or password. Please try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F8FC] flex flex-col font-sans text-[#19324D] transition-colors duration-150">
      {/* Top Banner Header: Primary Blue to Secondary Cyan Gradient */}
      <div className="relative z-0 bg-gradient-to-r from-[#3475B2] via-[#4689C8] to-[#5FC8D6] pt-10 pb-28 sm:pt-12 sm:pb-32 text-center text-white px-4">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-1.5">
            Welcome!
          </h1>
          <p className="text-[#E8F8FA] text-xs sm:text-sm font-normal">
            Please Login to Access your Account.
          </p>
        </div>
      </div>

      {/* Main Content Card with Negative Margin Overlap (-mt-16 sm:-mt-20) */}
      <div className="relative z-10 flex-1 -mt-16 sm:-mt-20 px-4 pb-10 flex flex-col items-center justify-start">
        <div className="w-full max-w-[440px] bg-white rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden">
          {/* Card Header with Hertzsoft Official Logo & Title */}
          <div className="pt-7 pb-4 px-6 sm:px-8 text-center border-b border-[#DFEAF2] bg-white">
            <div className="flex justify-center mb-3">
              <Image
                src="/logo.svg"
                alt="Hertzsoft Technologies"
                width={260}
                height={68}
                className="h-12 sm:h-13 w-auto object-contain"
                priority
              />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#19324D] tracking-tight">
              Login
            </h2>
            <p className="text-[11px] font-semibold text-[#71869B] uppercase tracking-wider mt-1">
              Centralized ERP & Operations Portal
            </p>
          </div>

          {/* Card Body & Login Form */}
          <div className="p-6 sm:p-7">
            {error && (
              <div className="mb-5 p-3 rounded-lg bg-[#FDF2F2] border border-[#F5365C]/30 text-[#F5365C] text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#F5365C]" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
              {/* Email Address Field */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#19324D] mb-1.5">
                  Email Address
                </label>
                <div className="relative rounded-lg shadow-xs transition-all focus-within:shadow-md border border-[#DFEAF2] focus-within:border-[#4689C8] focus-within:ring-2 focus-within:ring-[#5FC8D6]/20 bg-white overflow-hidden">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#71869B]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    autoComplete="off"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter Email"
                    className="w-full pl-10 pr-3.5 py-2.5 sm:py-3 text-sm text-[#19324D] bg-transparent outline-none placeholder-[#71869B] font-medium"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#19324D]">
                    Password
                  </label>
                  <Link href="/forgot-password" className="text-xs text-[#71869B] hover:text-[#4689C8] transition-colors cursor-pointer font-medium">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative rounded-lg shadow-xs transition-all focus-within:shadow-md border border-[#DFEAF2] focus-within:border-[#4689C8] focus-within:ring-2 focus-within:ring-[#5FC8D6]/20 bg-white overflow-hidden">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#71869B]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="off"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full pl-10 pr-11 py-2.5 sm:py-3 text-sm text-[#19324D] bg-transparent outline-none placeholder-[#71869B] font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#71869B] hover:text-[#4689C8] focus-visible:outline-2 focus-visible:outline-[#4689C8]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full mt-4 py-2.5 sm:py-3 px-4 rounded-lg text-white font-bold text-xs sm:text-sm uppercase tracking-wider bg-[#4689C8] hover:bg-[#3475B2] shadow-md shadow-[#4689C8]/25 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Login</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Footer Copyright */}
        <div className="mt-8 text-center text-xs text-[#71869B]">
          <p>
            &copy; 2026 | All rights reserved | Designed & Developed by{' '}
            <a
              href="https://www.hertzsoft.com"
              target="_blank"
              rel="noreferrer"
              className="text-[#4689C8] font-semibold hover:text-[#3475B2] hover:underline"
            >
              Hertzsoft
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
