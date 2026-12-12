'use client';

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import certificateService from '@/services/certificateService';
import GmailComposeButton from '@/components/GmailComposeButton';
import { 
  X, 
  Printer, 
  Copy, 
  ExternalLink,
  Award, 
  Check, 
  Loader2,
  Send
} from 'lucide-react';

export default function CertificatePreviewModal({ isOpen, onClose, certificate = null }) {
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [htmlDoc, setHtmlDoc] = useState('');
  const [docLoading, setDocLoading] = useState(true);
  const [sendingEmail, setSendingEmail] = useState(false);
  const iframeRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen && certificate?.id) {
      setDocLoading(true);
      setHtmlDoc('');

      certificateService.getCertificatePreview(certificate.id)
        .then(setHtmlDoc)
        .catch((err) => {
          toast.error(err.message || 'Unable to load certificate preview.');
        })
        .finally(() => {
          setDocLoading(false);
        });
    }
  }, [isOpen, certificate?.id]);

  if (!isOpen || !mounted || !certificate) return null;

  const handleCopySerial = () => {
    const text = certificate.certificate_number || '';
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success(`Verification ID "${text}" copied to clipboard!`);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    if (!htmlDoc) {
      toast.error('Certificate preview is not available to print.');
      return;
    }

    try {
      if (iframeRef.current && iframeRef.current.contentWindow) {
        const printWindow = iframeRef.current.contentWindow;
        const printBody = iframeRef.current.contentDocument?.body;
        printBody?.classList.add('print-on-physical-letterhead');
        const cleanupPrintMode = () => printBody?.classList.remove('print-on-physical-letterhead');
        printWindow.addEventListener('afterprint', cleanupPrintMode, { once: true });
        window.setTimeout(cleanupPrintMode, 60_000);
        printWindow.focus();
        printWindow.print();
        return;
      }
    } catch (err) {
      console.warn('Iframe direct print failed:', err.message);
    }

    const printReadyHtml = htmlDoc.replace('<body>', '<body class="print-on-physical-letterhead">');
    const previewBlob = new Blob([printReadyHtml], { type: 'text/html' });
    const previewObjectUrl = URL.createObjectURL(previewBlob);
    window.open(previewObjectUrl, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(previewObjectUrl), 60_000);
  };

  const handleSendEmail = async () => {
    if (!certificate.candidate_email) {
      toast.error('This document has no recipient email address.');
      return;
    }
    const isIntern = certificate.employee_type === 'Intern' || String(certificate.certificate_number || '').startsWith('HRI');
    const confirmed = window.confirm(
      `Send ${certificate.document_type} PDF to ${certificate.candidate_email}?\n\nThe message will be tailored for this ${isIntern ? 'intern' : 'core staff'} document.`
    );
    if (!confirmed) return;

    try {
      setSendingEmail(true);
      const result = await certificateService.sendCertificateEmail(certificate.id);
      toast.success(`PDF email sent to ${result?.data?.recipient || certificate.candidate_email}.`);
    } catch (err) {
      const message = err?.response?.data?.error?.message || err?.response?.data?.message || err.message;
      toast.error(message || 'Could not send the document email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-slate-900/65 backdrop-blur-sm animate-in fade-in duration-150">
      <div 
        className="fixed inset-0 -z-10" 
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-5xl bg-white rounded-2xl erp-modal-panel border border-border overflow-hidden my-auto h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Top Control Bar */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-linear-to-r from-[#0072BC] via-[#0284c7] to-[#00AEEF] border-b border-white/20 text-white flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 shrink-0 shadow-md">
          <div className="flex items-center gap-3 min-w-0 xl:flex-1">
            <div className="w-10 h-10 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base lg:text-lg font-bold text-white leading-snug truncate">
                  {certificate.document_type} — {certificate.candidate_name}
                </h3>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-500/30 text-emerald-100 border border-emerald-400/40">
                  Verified Authentic
                </span>
              </div>
              <p className="text-xs text-[#e0f7fa] font-mono mt-0.5">
                Serial: {certificate.certificate_number}
              </p>
            </div>
          </div>

          <div className="w-full xl:w-auto xl:max-w-[66%] flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              onClick={handleSendEmail}
              disabled={sendingEmail || !certificate.candidate_email}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-bold text-white bg-[#0b8a62] hover:bg-[#087452] rounded-lg shadow-sm transition disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              title={certificate.candidate_email ? `Send PDF to ${certificate.candidate_email}` : 'Recipient email is unavailable'}
            >
              {sendingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{sendingEmail ? 'Sending…' : 'Send PDF Email'}</span>
            </button>
            <GmailComposeButton
              recipient={certificate.candidate_email}
              subject={`${certificate.document_type} - ${certificate.certificate_number || ''}`}
              body={`Hello ${certificate.candidate_name || 'there'},\n\nPlease find your ${certificate.document_type || 'document'} in the attached file.\nDocument reference: ${certificate.certificate_number || 'N/A'}\n\nRegards,\nHertzsoft\n\nSave this document as a PDF and attach it before sending.`}
              className="!px-2.5 sm:!px-3 whitespace-nowrap shrink-0"
            />
            <button
              onClick={handleCopySerial}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-lg border border-white/25 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Copy verification serial code"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy ID'}</span>
            </button>

            <button
              onClick={handlePrint}
              disabled={docLoading && !htmlDoc}
              title="Print the document text on pre-printed company letterhead. Use Download PDF for a branded digital copy."
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-bold text-text-primary bg-white hover:bg-background rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-[#0072BC]" />
              <span className="hidden sm:inline">Print</span>
            </button>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Document Iframe */}
        <div className="flex-1 bg-slate-100 relative">
          {docLoading && !htmlDoc && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/95 z-10 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#0072BC]" />
              <span className="text-xs font-semibold text-slate-600">Rendering document letterhead...</span>
            </div>
          )}

          <iframe
            ref={iframeRef}
            srcDoc={htmlDoc}
            title={`Certificate Preview - ${certificate.certificate_number}`}
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
