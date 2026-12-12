'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Mail, Printer, X } from 'lucide-react';
import { toast } from 'react-toastify';
import AccountStatementDocument from '@/components/templates/AccountStatementDocument';

const formatAmount = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2
}).format(Number(value) || 0);

export default function AccountStatementModal({ isOpen, onClose, statement }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const printStyle = document.createElement('style');
    printStyle.dataset.accountStatementPage = 'true';
    printStyle.textContent = '@page { size: A4 landscape; margin: 8mm; }';
    document.head.appendChild(printStyle);
    const cleanupPrint = () => document.body.classList.remove('printing-modal');
    window.addEventListener('afterprint', cleanupPrint);
    return () => {
      window.removeEventListener('afterprint', cleanupPrint);
      document.body.classList.remove('printing-modal');
      printStyle.remove();
    };
  }, [isOpen]);

  if (!isOpen || !mounted || !statement) return null;

  const handlePrint = () => {
    document.body.classList.add('printing-modal');
    window.print();
    window.setTimeout(() => document.body.classList.remove('printing-modal'), 1500);
  };

  const handleEmailShare = (provider) => {
    const email = statement.client?.email;
    if (!email) {
      toast.info('Add the client email address before sharing this statement.');
      return;
    }

    const subject = `Account Statement ${statement.statement_number} - ${statement.project?.title || 'Project'}`;
    const body = [
      `Hello ${statement.client?.name || 'there'},`,
      '',
      `Please find the account statement summary for ${statement.project?.title || 'your project'}:`,
      `Statement: ${statement.statement_number}`,
      `Statement date: ${statement.statement_date || ''}`,
      `Project value: ${formatAmount(statement.summary?.project_value)}`,
      `Total invoiced: ${formatAmount(statement.summary?.total_invoiced)}`,
      `Payments received: ${formatAmount(statement.summary?.payment_received)}`,
      `Outstanding: ${formatAmount(statement.summary?.outstanding)}`,
      '',
      'I have attached the detailed account statement PDF for your records.',
      'Please save this statement as a PDF from the ERP and attach it before sending.',
      '',
      'Regards,',
      'Hertzsoft'
    ].join('\n');

    const url = provider === 'gmail'
      ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
      : `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    toast.info(`Email draft opened. Save the statement PDF and attach it before sending.`);
  };

  const close = () => {
    document.body.classList.remove('printing-modal');
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-sm printable-modal-backdrop">
      <div className="fixed inset-0 -z-10 print:hidden" onClick={close} aria-hidden="true" />
      <div className="relative w-full max-w-6xl bg-slate-100 rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden my-auto max-h-[95vh] flex flex-col printable-modal-box print:bg-white print:border-none print:shadow-none print:p-0 print:m-0">
        <div className="px-5 sm:px-6 py-3.5 bg-gradient-to-r from-[#0077B6] to-[#005f92] text-white flex items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="m-0 text-sm sm:text-base font-bold">Account Statement</h3>
              <p className="m-0 mt-0.5 text-[11px] text-blue-100 truncate">
                {statement.statement_number} · {statement.project?.title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => handleEmailShare('gmail')} type="button" className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-bold text-white bg-[#0b8a62] hover:bg-[#087452] rounded-lg shadow-sm">
              <Mail className="w-3.5 h-3.5" /><span>Gmail</span>
            </button>
            <button onClick={() => handleEmailShare('email')} type="button" className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-bold text-[#0077B6] bg-white hover:bg-[#F4F8FC] rounded-lg shadow-sm">
              <Mail className="w-3.5 h-3.5" /><span>Email</span>
            </button>
            <button onClick={handlePrint} type="button" className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-bold text-[#0077B6] bg-white hover:bg-[#F4F8FC] rounded-lg shadow-sm">
              <Printer className="w-3.5 h-3.5" /><span>Print / Save PDF</span>
            </button>
            <button onClick={close} type="button" aria-label="Close" className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-3 sm:p-5 overflow-auto flex-1 bg-slate-100 print:p-0 print:m-0 print:bg-white print:overflow-visible">
          <AccountStatementDocument statement={statement} />
        </div>
      </div>
    </div>,
    document.body
  );
}
