'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { 
  X, 
  User,
  Lock, 
  KeyRound, 
  ShieldCheck, 
  Loader2, 
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';

export default function EditProfileModal({ isOpen, onClose }) {
  const { user, updateProfile } = useAuth();
  const [mounted, setMounted] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState({ current: false, new: false, confirm: false });
  const [showPasswordSection, setShowPasswordSection] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Ensure portal only renders on client
  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync state whenever modal opens or user profile changes
  useEffect(() => {
    if (user && isOpen) {
      setFullName(user.full_name || user.name || '');
      setEmail(user.email || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setVisiblePasswords({ current: false, new: false, confirm: false });
      setShowPasswordSection(false);
      setError('');
      setSuccess('');
    }
  }, [user, isOpen]);

  if (!isOpen || !mounted) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const payload = {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase()
      };

      const changingPassword = showPasswordSection && Boolean(currentPassword || newPassword || confirmPassword);
      if (changingPassword) {
        if (!currentPassword || !newPassword || !confirmPassword) {
          const msg = 'Enter your current password, new password, and confirmation to change your password.';
          setError(msg);
          toast.warning(msg);
          setLoading(false);
          return;
        }
        if (newPassword.length < 6) {
          const msg = 'New password must be at least 6 characters long.';
          setError(msg);
          toast.warning(msg);
          setLoading(false);
          return;
        }
        if (newPassword !== confirmPassword) {
          const msg = 'New password and confirmation do not match.';
          setError(msg);
          toast.warning(msg);
          setLoading(false);
          return;
        }
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }

      await updateProfile(payload);
      toast.success('Profile updated successfully!');
      setSuccess('Profile updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setVisiblePasswords({ current: false, new: false, confirm: false });
      setShowPasswordSection(false);

      // Auto-close after brief confirmation
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err) {
      console.error('Failed to update account profile:', err);
      const msg = 
        err.response?.data?.error?.message || 
        err.message || 
        'Failed to update profile. Please try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-lg bg-white rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="erp-modal-header flex items-center justify-between px-6 py-4 border-b border-[#DFEAF2]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0077B6] to-[#5FC8D6] text-white flex items-center justify-center shadow-sm shadow-[#0077B6]/25 shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#19324D] tracking-tight m-0">
                Edit Profile
              </h3>
              <p className="text-xs text-[#71869B] mt-0.5">
                Update your display name, contact email, and credentials
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#71869B] hover:text-[#19324D] hover:bg-[#EAF3FB] transition cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 bg-white">
          {/* Success Banner */}
          {success && (
            <div className="p-3.5 rounded-lg bg-[#eafaf1] border border-[#20A36B]/30 flex items-center gap-2.5 text-[#20A36B] text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="p-3.5 rounded-lg bg-[#FDF2F2] border border-[#F5365C]/30 flex items-center gap-2.5 text-[#F5365C] text-xs font-semibold">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Full Name Field */}
          <div>
            <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
              Full Name <span className="text-[#F5365C] font-bold ml-0.5">*</span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="w-full px-3.5 py-2.5 bg-white text-[#19324D] placeholder-[#adb5bd] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition"
            />
          </div>

          {/* Email Address Field */}
          <div>
            <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
              Email Address <span className="text-[#F5365C] font-bold ml-0.5">*</span>
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@hertzsoft.com"
              className="w-full px-3.5 py-2.5 bg-white text-[#19324D] placeholder-[#adb5bd] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition"
            />
          </div>

          {/* Role Display (Read-Only) */}
          <div>
            <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
              System Role
            </label>
            <div className="flex items-center gap-2 px-3.5 py-2.5 erp-modal-section text-[#71869B] text-xs font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#0077B6]" />
              <span className="text-[#19324D]">{user?.role || 'Administrator'}</span>
              <span className="text-[10px] text-[#71869B] font-normal ml-auto">(Assigned by System)</span>
            </div>
          </div>

          {/* Password Change Toggle */}
          <div className="pt-2">
            {!showPasswordSection ? (
              <button
                type="button"
                onClick={() => setShowPasswordSection(true)}
                className="text-xs font-bold text-[#0077B6] hover:underline flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Want to change your password?</span>
              </button>
            ) : (
              <div className="p-4 erp-modal-section space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#19324D] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#0077B6]" />
                    Change Password
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPasswordSection(false);
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmPassword('');
                      setVisiblePasswords({ current: false, new: false, confirm: false });
                    }}
                    className="text-[11px] font-semibold text-[#F5365C] hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#71869B] mb-1">
                    Current Password
                  </label>
                  <div className="relative">
                    <input
                      type={visiblePasswords.current ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2 pr-11 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none"
                    />
                    <button type="button" onClick={() => setVisiblePasswords((state) => ({ ...state, current: !state.current }))} aria-label={visiblePasswords.current ? 'Hide current password' : 'Show current password'} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#71869B] hover:text-[#0077B6]">
                      {visiblePasswords.current ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#71869B] mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={visiblePasswords.new ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter at least 6 characters"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2 pr-11 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none"
                    />
                    <button type="button" onClick={() => setVisiblePasswords((state) => ({ ...state, new: !state.new }))} aria-label={visiblePasswords.new ? 'Hide new password' : 'Show new password'} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#71869B] hover:text-[#0077B6]">
                      {visiblePasswords.new ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#71869B] mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={visiblePasswords.confirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2 pr-11 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none"
                    />
                    <button type="button" onClick={() => setVisiblePasswords((state) => ({ ...state, confirm: !state.confirm }))} aria-label={visiblePasswords.confirm ? 'Hide confirmed password' : 'Show confirmed password'} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#71869B] hover:text-[#0077B6]">
                      {visiblePasswords.confirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Full-Width Action Button */}
          <div className="pt-3 border-t border-[#DFEAF2]">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-gradient-to-r from-[#0077B6] to-[#4689C8] hover:from-[#005f92] hover:to-[#3475B2] text-white font-bold text-xs sm:text-sm rounded-lg shadow-md shadow-[#0077B6]/25 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
