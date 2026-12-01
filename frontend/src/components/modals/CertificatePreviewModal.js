'use client';

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import certificateService from '@/services/certificateService';
import { 
  X, 
  Printer, 
  Copy, 
  ExternalLink, 
  Award, 
  Check, 
  Loader2 
} from 'lucide-react';

export default function CertificatePreviewModal({ isOpen, onClose, certificate = null }) {
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [htmlDoc, setHtmlDoc] = useState('');
  const [docLoading, setDocLoading] = useState(true);
  const iframeRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const previewUrl = certificate?.id ? certificateService.getPreviewUrl(certificate.id) : '';

  useEffect(() => {
    if (isOpen && certificate?.id) {
      setDocLoading(true);
      setHtmlDoc('');

      const url = certificateService.getPreviewUrl(certificate.id);
      fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.text();
        })
        .then((text) => {
          setHtmlDoc(text);
        })
        .catch((err) => {
          console.warn('Direct fetch failed, falling back to iframe src:', err.message);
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
    try {
      if (iframeRef.current && iframeRef.current.contentWindow && htmlDoc) {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
        return;
      }
    } catch (err) {
      console.warn('Iframe direct print failed, opening printable tab:', err.message);
    }
    window.open(previewUrl, '_blank', 'noopener,noreferrer');
  };

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-slate-900/65 backdrop-blur-sm animate-in fade-in duration-150">
      <div 
        className="fixed inset-0 -z-10" 
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-5xl bg-white rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden my-auto h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Top Control Bar */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#0072BC] via-[#0284c7] to-[#00AEEF] border-b border-white/20 text-white flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 text-white border border-white/25 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white truncate">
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

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopySerial}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-lg border border-white/25 transition cursor-pointer"
              title="Copy verification serial code"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy ID'}</span>
            </button>

            <button
              onClick={handlePrint}
              disabled={docLoading && !htmlDoc}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#19324D] bg-white hover:bg-[#F4F8FC] rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5 text-[#0072BC]" />
              <span>Print / Download PDF</span>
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
            srcDoc={htmlDoc || undefined}
            src={!htmlDoc ? previewUrl : undefined}
            title={`Certificate Preview - ${certificate.certificate_number}`}
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
