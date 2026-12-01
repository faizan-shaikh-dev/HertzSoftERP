'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Reusable Bottom-Side Slide-Up Sheet Modal for Mobile & Tablet Detail Views.
 * Slides up cleanly from the bottom on small/medium screens and supports Escape/backdrop close.
 */
export default function BottomSheetModal({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  icon: Icon,
  accentColor = 'blue', // 'blue' | 'purple' | 'emerald' | 'amber'
  children,
  footer
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const headerGradients = {
    blue: 'from-[#0077B6] to-[#005f92]',
    purple: 'from-purple-600 to-indigo-600',
    emerald: 'from-[#20A36B] to-[#178553]',
    amber: 'from-[#FB6340] to-[#ea4c27]'
  };

  const sheetContent = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-4 bg-slate-900/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-2xl bg-white dark:bg-[#1E293B] rounded-t-2xl lg:rounded-2xl shadow-2xl border border-[#DFEAF2] dark:border-[#334155] flex flex-col max-h-[88dvh] overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Mobile Drag Pill + Gradient Header */}
        <div className={`bg-gradient-to-r ${headerGradients[accentColor] || headerGradients.blue} text-white px-4 sm:px-6 pt-2.5 pb-4 shrink-0`}>
          {/* Drag Handle Indicator */}
          <div className="w-12 h-1.5 rounded-full bg-white/40 mx-auto mb-3 lg:hidden" />

          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {Icon && (
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-white" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-lg font-bold text-white leading-snug m-0 break-words">
                    {title}
                  </h3>
                  {badge}
                </div>
                {subtitle && (
                  <p className="text-xs text-white/85 mt-0.5 break-words">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition shrink-0 cursor-pointer"
              aria-label="Close detail sheet"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 text-xs text-[#19324D] dark:text-[#F8FAFC]">
          {children}
        </div>

        {/* Sticky Bottom Action Bar */}
        {footer && (
          <div className="px-4 sm:px-6 py-3.5 border-t border-[#DFEAF2] dark:border-[#334155] bg-[#F8FAFD] dark:bg-[#0F172A] flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(sheetContent, document.body);
}

/**
 * Clean grouped section wrapper for BottomSheetModal content
 */
export function SheetSection({ title, children }) {
  return (
    <div className="bg-[#F8FAFD] dark:bg-[#0F172A]/60 border border-[#DFEAF2] dark:border-[#334155] rounded-xl p-3.5 space-y-2.5">
      {title && (
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-[#71869B] dark:text-[#94A3B8] border-b border-[#DFEAF2] dark:border-[#334155] pb-1.5 m-0">
          {title}
        </h4>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {children}
      </div>
    </div>
  );
}

/**
 * Clean key-value item inside SheetSection
 */
export function SheetField({ label, value, fullWidth = false, className = '' }) {
  return (
    <div className={`${fullWidth ? 'sm:col-span-2' : ''} min-w-0 ${className}`}>
      <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#71869B] dark:text-[#94A3B8] mb-0.5">
        {label}
      </span>
      <div className="text-xs font-semibold text-[#19324D] dark:text-[#F8FAFC] break-words">
        {value ?? '—'}
      </div>
    </div>
  );
}
