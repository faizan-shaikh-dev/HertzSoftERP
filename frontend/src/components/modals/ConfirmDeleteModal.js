'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, X, Loader2 } from 'lucide-react';

export default function ConfirmDeleteModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message = 'This action cannot be undone. Are you sure you want to delete this record?',
  itemName = '',
  loading = false
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-md bg-white rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden my-auto p-6 sm:p-8 text-center animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          disabled={loading}
          type="button"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-[#71869B] hover:text-[#19324D] hover:bg-[#F4F8FC] transition cursor-pointer"
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Warning Icon Badge */}
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-[#FDF2F2] to-rose-100/70 border border-[#F5365C]/20 text-[#F5365C] flex items-center justify-center shadow-sm">
          <Trash2 className="w-7 h-7" />
        </div>

        {/* Title & Message */}
        <h3 className="text-lg font-bold text-[#19324D] tracking-tight">
          {title}
        </h3>
        
        {itemName && (
          <p className="mt-1.5 text-sm font-semibold text-[#F5365C] truncate max-w-xs mx-auto">
            &ldquo;{itemName}&rdquo;
          </p>
        )}

        <p className="mt-2 text-xs sm:text-sm text-[#71869B] leading-relaxed max-w-sm mx-auto">
          {message}
        </p>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto px-5 py-2.5 rounded-lg border border-[#DFEAF2] bg-white text-xs font-semibold text-[#71869B] hover:text-[#19324D] hover:bg-[#F4F8FC] shadow-xs transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F5365C] hover:bg-[#d02548] text-xs font-bold text-white shadow-md shadow-[#F5365C]/25 transition disabled:opacity-50 cursor-pointer"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? 'Deleting...' : 'Yes, Delete Record'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
