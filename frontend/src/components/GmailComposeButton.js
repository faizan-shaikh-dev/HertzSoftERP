'use client';

import { Mail } from 'lucide-react';
import { toast } from 'react-toastify';

export default function GmailComposeButton({ recipient, subject, body, className = '' }) {
  const openDraft = () => {
    if (!recipient) {
      toast.info('Add an email address for this recipient before sharing.');
      return;
    }

    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject || 'Hertzsoft document')}&body=${encodeURIComponent(body || 'Please find the attached document. Save the document as a PDF and attach it before sending.')}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    toast.info('Gmail draft opened. Save the document as a PDF and attach it before sending.');
  };

  return (
    <button
      onClick={openDraft}
      type="button"
      disabled={!recipient}
      title={recipient ? 'Open a prefilled Gmail draft' : 'Recipient email is not available'}
      className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-bold text-white bg-[#0b8a62] hover:bg-[#087452] rounded-lg shadow-sm transition disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
    >
      <Mail className="w-3.5 h-3.5" />
      <span>Gmail</span>
    </button>
  );
}
