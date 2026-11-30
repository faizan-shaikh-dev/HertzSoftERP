'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import EstimateDocument from '@/components/templates/EstimateDocument';
import { X, Printer, FileSpreadsheet } from 'lucide-react';

export default function QuotationPreviewModal({ isOpen, onClose, quotation }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-modal');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-modal');
    };
  }, []);

  if (!isOpen || !mounted || !quotation) return null;

  const handlePrint = () => {
    document.body.classList.add('printing-modal');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('printing-modal');
    }, 1500);
  };

  const handleModalClose = () => {
    document.body.classList.remove('printing-modal');
    onClose();
  };

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-xs printable-modal-backdrop">
      <div className="fixed inset-0 -z-10 print:hidden" onClick={handleModalClose} aria-hidden="true" />

      <div className="relative w-full max-w-4xl bg-slate-100 dark:bg-[#0F172A] rounded-xl shadow-2xl border border-slate-200 dark:border-[#334155] overflow-hidden my-auto max-h-[95vh] flex flex-col printable-modal-box print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        {/* Top Control Bar */}
        <div className="px-6 py-3.5 bg-[#0077B6] dark:bg-[#0F172A] dark:border-b dark:border-[#334155] text-white flex items-center justify-between shrink-0 shadow-sm print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/15 text-white border border-white/25 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white font-mono">
                  {quotation.quotation_number || 'HE26001'}
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white border border-white/30">
                  Version {quotation.version || 1}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white border border-white/30">
                  {quotation.status || 'Draft'}
                </span>
              </div>
              <p className="text-[11px] text-blue-100 dark:text-[#94A3B8] mt-0.5">
                Official Commercial Estimate Document Preview
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              type="button"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#0077B6] dark:text-[#5FC8D6] bg-white dark:bg-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#253349] dark:border dark:border-[#334155] rounded-md shadow-xs transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>

            <button
              onClick={handleModalClose}
              type="button"
              className="text-white hover:bg-white/20 p-1.5 rounded-full transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: 1:1 EstimateDocument */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-auto flex-1 bg-slate-100 dark:bg-[#0B132B] print:p-0 print:m-0 print:bg-white print:overflow-visible">
          <EstimateDocument quotation={quotation} printable={true} />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
