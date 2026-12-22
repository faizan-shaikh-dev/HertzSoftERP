'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import InvoiceDocument from '@/components/templates/InvoiceDocument';
import { X, Printer, FileText, Edit3 } from 'lucide-react';
import GmailComposeButton from '@/components/GmailComposeButton';

export default function TaxInvoiceModal({ isOpen, onClose, quotation, onEdit = null }) {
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

  const invoiceNo = quotation.invoice_number || quotation.quotation_number?.replace('HE', 'HIN') || 'HIN26001';

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-sm printable-modal-backdrop animate-in fade-in duration-150">
      <div className="fixed inset-0 -z-10 print:hidden" onClick={handleModalClose} aria-hidden="true" />

      <div className="relative w-full max-w-4xl bg-slate-100 rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden my-auto max-h-[95vh] flex flex-col printable-modal-box print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        {/* Top Control Bar */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#0077B6] to-[#005f92] text-white flex items-center justify-between shrink-0 shadow-md print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white font-mono">
                  {invoiceNo}
                </h3>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-500/30 text-white border border-emerald-400/40">
                  Tax Invoice
                </span>
              </div>
              <p className="text-[11px] text-blue-100 mt-0.5">
                Official Commercial GST Tax Invoice Preview
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <GmailComposeButton
              recipient={quotation.client_email}
              subject={`Invoice ${invoiceNo} - ${quotation.title || 'Project'}`}
              body={`Hello ${quotation.client_name || 'there'},\n\nPlease find the tax invoice for ${quotation.title || 'your project'} in the attached document.\nInvoice: ${invoiceNo}\nTotal: INR ${Number(quotation.total_amount || 0).toLocaleString('en-IN')}\n\nPlease contact us if you need any clarification.\n\nRegards,\nHertzsoft\n\nSave this invoice as a PDF and attach it before sending.`}
            />
            {onEdit && quotation.invoice_category !== 'Domain Hosting' && quotation.status !== 'Superseded' && (
              <button
                onClick={onEdit}
                type="button"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Invoice</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              type="button"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0077B6] bg-white hover:bg-[#F4F8FC] rounded-lg shadow-sm transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>

            <button
              onClick={handleModalClose}
              type="button"
              className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body: 1:1 InvoiceDocument */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-auto flex-1 bg-slate-100 print:p-0 print:m-0 print:bg-white print:overflow-visible">
          <InvoiceDocument quotation={quotation} printable={true} />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
