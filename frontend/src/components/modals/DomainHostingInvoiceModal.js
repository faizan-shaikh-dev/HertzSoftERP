'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import { CalendarDays, FileText, Loader2, X } from 'lucide-react';
import domainHostingService from '@/services/domainHostingService';

const dateValue = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export default function DomainHostingInvoiceModal({ isOpen, record, onClose, onIssued }) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({});

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!isOpen || !record) return;
    const today = new Date();
    const due = new Date(today);
    due.setDate(due.getDate() + 15);
    setForm({
      invoice_date: dateValue(today),
      due_date: dateValue(due),
      tax_rate: '0',
      subscription_id: '',
      hosting_type: record.record_type || 'Domain & Hosting',
      hosting_plan: record.hosting_plan || 'Standard',
      subscription_type: 'Renewal',
      validity: record.renewal_cycle || 'Yearly',
      activation_date: record.purchase_date ? String(record.purchase_date).slice(0, 10) : '',
      domain_expiry_date: record.domain_expiry_date ? String(record.domain_expiry_date).slice(0, 10) : '',
      hosting_expiry_date: record.hosting_expiry_date ? String(record.hosting_expiry_date).slice(0, 10) : '',
      notes: ''
    });
  }, [isOpen, record]);

  if (!isOpen || !mounted || !record) return null;

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const lineItems = [
    ['Domain Renewal', Number(record.domain_renewal_cost || 0)],
    [`Shared Web Hosting${record.hosting_plan ? ` - ${record.hosting_plan}` : ''}`, Number(record.hosting_renewal_cost || 0)],
    ['Maintenance Service', Number(record.maintenance_charge || 0)]
  ].filter(([, amount]) => amount > 0);
  const subtotal = lineItems.reduce((sum, [, amount]) => sum + amount, 0);
  const tax = Math.round(subtotal * Number(form.tax_rate || 0)) / 100;

  const submit = async (event) => {
    event.preventDefault();
    if (!lineItems.length) {
      toast.error('Add a renewal or maintenance charge to this Domain & Hosting record first.');
      return;
    }
    try {
      setLoading(true);
      const response = await domainHostingService.generateInvoice(record.id, form);
      toast.success(`Invoice ${response?.data?.invoice_number || ''} generated.`);
      onIssued?.(response?.data);
    } catch (error) {
      toast.error(error?.response?.data?.error?.message || error?.message || 'Could not generate invoice.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'w-full rounded-lg border border-[#C8D8E8] bg-white px-3 py-2.5 text-sm text-[#19324D] outline-none focus:border-[#0077B6]';
  const field = (label, key, type = 'text', required = false) => (
    <label className="block space-y-1.5 text-xs font-semibold text-[#526B84]">
      <span>{label}{required ? ' *' : ''}</span>
      <input className={inputClass} type={type} value={form[key] || ''} onChange={set(key)} required={required} />
    </label>
  );

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-900/60 p-3 sm:p-5">
      <button className="fixed inset-0 cursor-default" onClick={onClose} aria-label="Close invoice form" />
      <form onSubmit={submit} className="relative my-auto flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#DFEAF2] bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-4 bg-[#0077B6] px-5 py-4 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <FileText className="h-6 w-6 shrink-0" />
            <div className="min-w-0"><h2 className="m-0 text-lg font-bold">Generate Domain &amp; Hosting Invoice</h2><p className="m-0 truncate text-xs text-blue-100">{record.domain_name} · {record.client_name || record.client_company}</p></div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 hover:bg-white/15" aria-label="Close"><X className="h-5 w-5" /></button>
        </header>

        <div className="overflow-y-auto p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {field('Invoice Date', 'invoice_date', 'date', true)}
            {field('Due Date', 'due_date', 'date', true)}
            {field('Subscription ID', 'subscription_id')}
            {field('Hosting Type', 'hosting_type')}
            {field('Hosting Plan', 'hosting_plan')}
            <label className="block space-y-1.5 text-xs font-semibold text-[#526B84]"><span>Subscription Type</span><select className={inputClass} value={form.subscription_type || 'Renewal'} onChange={set('subscription_type')}><option>Renewal</option><option>New</option><option>Activation</option><option>Upgrade</option></select></label>
            {field('Validity', 'validity')}
            {field('Activation Date', 'activation_date', 'date')}
            {field('Domain Expiry Date', 'domain_expiry_date', 'date')}
            {field('Hosting Expiry Date', 'hosting_expiry_date', 'date')}
            {field('GST / Tax Rate (%)', 'tax_rate', 'number')}
          </div>

          <section className="mt-5 overflow-hidden rounded-xl border border-[#DFEAF2]">
            <div className="bg-[#F1F6FA] px-4 py-3 text-sm font-bold text-[#19324D]">Invoice line items</div>
            {lineItems.length ? lineItems.map(([name, amount]) => <div key={name} className="flex justify-between gap-4 border-t border-[#DFEAF2] px-4 py-3 text-sm"><span>{name}</span><strong>₹{amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>) : <p className="m-0 border-t border-[#DFEAF2] px-4 py-3 text-sm text-amber-700">No invoice charges are configured on this record yet.</p>}
            <div className="border-t border-[#DFEAF2] bg-[#F8FAFC] px-4 py-3 text-right text-sm">Subtotal ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · Tax ₹{tax.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · <strong>Total ₹{(subtotal + tax).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
          </section>

          <label className="mt-4 block space-y-1.5 text-xs font-semibold text-[#526B84]"><span>Invoice note (optional)</span><textarea className={`${inputClass} min-h-20`} value={form.notes || ''} onChange={set('notes')} /></label>
        </div>

        <footer className="flex justify-end gap-2 border-t border-[#DFEAF2] bg-white p-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#DFEAF2] px-4 py-2.5 text-sm text-[#526B84]">Cancel</button>
          <button disabled={loading || !lineItems.length} className="inline-flex items-center gap-2 rounded-lg bg-[#0077B6] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"><CalendarDays className="h-4 w-4" />{loading ? <><Loader2 className="h-4 w-4 animate-spin" />Generating…</> : 'Generate & Open Invoice'}</button>
        </footer>
      </form>
    </div>,
    document.body
  );
}
