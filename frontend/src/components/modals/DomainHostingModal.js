'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import projectService from '@/services/projectService';
import domainHostingService from '@/services/domainHostingService';
import {
  X,
  Globe,
  Server,
  Calendar,
  IndianRupee,
  Bell,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';

const RECORD_TYPES = ['Domain + Hosting', 'Domain', 'Hosting', 'SSL / Email / Server'];
const OWNERSHIP_OPTIONS = ['Hertzsoft Managed', 'Client Owned'];
const RENEWAL_CYCLES = ['Yearly', '2 Years', 'Monthly', 'Custom'];

export default function DomainHostingModal({
  isOpen,
  onClose,
  record = null,
  defaultClientId = '',
  defaultProjectId = '',
  onSuccess
}) {
  const [mounted, setMounted] = useState(false);
  const isEdit = !!record;

  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loadingLists, setLoadingLists] = useState(false);

  // Fields
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [recordType, setRecordType] = useState('Domain + Hosting');
  const [domainName, setDomainName] = useState('');

  const [domainOwnership, setDomainOwnership] = useState('Hertzsoft Managed');
  const [hostingOwnership, setHostingOwnership] = useState('Hertzsoft Managed');
  const [domainProvider, setDomainProvider] = useState('');
  const [hostingProvider, setHostingProvider] = useState('');
  const [hostingPlan, setHostingPlan] = useState('');

  const [purchaseDate, setPurchaseDate] = useState('');
  const [domainExpiryDate, setDomainExpiryDate] = useState('');
  const [hostingExpiryDate, setHostingExpiryDate] = useState('');
  const [renewalCycle, setRenewalCycle] = useState('Yearly');

  const [domainRenewalCost, setDomainRenewalCost] = useState('');
  const [hostingRenewalCost, setHostingRenewalCost] = useState('');
  const [maintenanceCharge, setMaintenanceCharge] = useState('');
  const [reminderDaysBefore, setReminderDaysBefore] = useState('30');
  const [autoRenew, setAutoRenew] = useState(false);
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const formatYmdLocal = (dt) => {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const addOneYear = (baseDateStr) => {
    let dt;
    if (baseDateStr && /^\d{4}-\d{2}-\d{2}/.test(baseDateStr)) {
      const [y, m, d] = baseDateStr.slice(0, 10).split('-').map(Number);
      dt = new Date(y, m - 1, d);
    } else {
      dt = baseDateStr ? new Date(baseDateStr) : new Date();
    }
    dt.setFullYear(dt.getFullYear() + 1);
    return formatYmdLocal(dt);
  };

  const cleanDomainString = (raw) => {
    if (!raw) return '';
    return String(raw)
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '');
  };

  const applyClientAndProjectDefaults = (targetClientId, cList, pList, explicitProjId = '') => {
    const cObj = cList.find((c) => String(c.id) === String(targetClientId));
    const matchingProjs = pList.filter((p) => String(p.client_id) === String(targetClientId));
    const targetProj = explicitProjId
      ? matchingProjs.find((p) => String(p.id) === String(explicitProjId)) || matchingProjs[0] || null
      : matchingProjs[0] || null;

    setProjectId(targetProj ? String(targetProj.id) : '');

    if (cObj) {
      const autoDomain = cleanDomainString(cObj.website || cObj.lead_website || cObj.latest_domain || '');
      if (autoDomain) setDomainName(autoDomain);

      setDomainOwnership(cObj.domain_available === 'Yes' ? 'Client Owned' : 'Hertzsoft Managed');
      setHostingOwnership(cObj.hosting_available === 'Yes' ? 'Client Owned' : 'Hertzsoft Managed');

      const baseStart = targetProj?.start_date ? String(targetProj.start_date).slice(0, 10) : new Date().toISOString().slice(0, 10);
      setPurchaseDate(baseStart);
      const nextExp = addOneYear(baseStart);
      setDomainExpiryDate(nextExp);
      setHostingExpiryDate(nextExp);

      const noteParts = [];
      if (targetProj?.title) noteParts.push(`Project: ${targetProj.title}`);
      if (cObj.service_interest) noteParts.push(`Scope: ${cObj.service_interest}`);
      setNotes(noteParts.join(' • '));
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const loadDropdowns = async () => {
      try {
        setLoadingLists(true);
        const [cRes, pRes] = await Promise.all([
          projectService.getClients(),
          projectService.getProjects()
        ]);
        if (!active) return;
        const cList = cRes?.data || [];
        const pList = pRes?.data || [];
        setClients(cList);
        setProjects(pList);

        if (!record) {
          let resolvedClientId = '';
          if (defaultClientId) {
            const matched = cList.find(
              (c) => String(c.id) === String(defaultClientId) || String(c.converted_from_lead_id) === String(defaultClientId)
            );
            resolvedClientId = matched ? String(matched.id) : String(defaultClientId);
          } else if (cList.length > 0) {
            resolvedClientId = String(cList[0].id);
          }
          if (resolvedClientId) {
            setClientId(resolvedClientId);
            applyClientAndProjectDefaults(resolvedClientId, cList, pList, defaultProjectId);
          }
        }
      } catch (err) {
        console.error('Failed to load clients/projects:', err);
      } finally {
        if (active) setLoadingLists(false);
      }
    };

    loadDropdowns();
    setError('');

    if (record) {
      setClientId(String(record.client_id || ''));
      setProjectId(String(record.project_id || ''));
      setRecordType(record.record_type || 'Domain + Hosting');
      setDomainName(record.domain_name || '');
      setDomainOwnership(record.domain_ownership || 'Hertzsoft Managed');
      setHostingOwnership(record.hosting_ownership || 'Hertzsoft Managed');
      setDomainProvider(record.domain_provider || '');
      setHostingProvider(record.hosting_provider || '');
      setHostingPlan(record.hosting_plan || '');
      setPurchaseDate(record.purchase_date ? String(record.purchase_date).slice(0, 10) : '');
      setDomainExpiryDate(record.domain_expiry_date ? String(record.domain_expiry_date).slice(0, 10) : '');
      setHostingExpiryDate(record.hosting_expiry_date ? String(record.hosting_expiry_date).slice(0, 10) : '');
      setRenewalCycle(record.renewal_cycle || 'Yearly');
      setDomainRenewalCost(record.domain_renewal_cost ? String(record.domain_renewal_cost) : '');
      setHostingRenewalCost(record.hosting_renewal_cost ? String(record.hosting_renewal_cost) : '');
      setMaintenanceCharge(record.maintenance_charge ? String(record.maintenance_charge) : '');
      setReminderDaysBefore(String(record.reminder_days_before || 30));
      setAutoRenew(Boolean(record.auto_renew));
      setNotes(record.notes || '');
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const nextYear = addOneYear(today);
      setClientId(defaultClientId ? String(defaultClientId) : '');
      setProjectId(defaultProjectId ? String(defaultProjectId) : '');
      setRecordType('Domain + Hosting');
      setDomainName('');
      setDomainOwnership('Hertzsoft Managed');
      setHostingOwnership('Hertzsoft Managed');
      setDomainProvider('');
      setHostingProvider('');
      setHostingPlan('');
      setPurchaseDate(today);
      setDomainExpiryDate(nextYear);
      setHostingExpiryDate(nextYear);
      setRenewalCycle('Yearly');
      setDomainRenewalCost('');
      setHostingRenewalCost('');
      setMaintenanceCharge('');
      setReminderDaysBefore('30');
      setAutoRenew(false);
      setNotes('');
    }

    return () => {
      active = false;
    };
  }, [isOpen, record, defaultClientId, defaultProjectId]);

  if (!isOpen || !mounted) return null;

  const selectedClient = clients.find((c) => String(c.id) === String(clientId)) || null;
  const clientProjects = projects.filter(
    (p) => !clientId || String(p.client_id) === String(clientId)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!clientId) {
      setError('Please select a Client.');
      return;
    }
    if (!domainName.trim()) {
      setError('Domain name / Server identifier is required.');
      return;
    }
    if (!domainExpiryDate && !hostingExpiryDate) {
      setError('Please enter at least a Domain Expiry Date or Hosting Expiry Date.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        client_id: clientId,
        project_id: projectId || null,
        record_type: recordType,
        domain_name: domainName.trim(),
        domain_ownership: domainOwnership,
        hosting_ownership: hostingOwnership,
        domain_provider: domainProvider.trim() || null,
        hosting_provider: hostingProvider.trim() || null,
        hosting_plan: hostingPlan.trim() || null,
        purchase_date: purchaseDate || null,
        domain_expiry_date: domainExpiryDate || null,
        hosting_expiry_date: hostingExpiryDate || null,
        renewal_cycle: renewalCycle,
        domain_renewal_cost: domainRenewalCost ? Number(domainRenewalCost) : 0,
        hosting_renewal_cost: hostingRenewalCost ? Number(hostingRenewalCost) : 0,
        maintenance_charge: maintenanceCharge ? Number(maintenanceCharge) : 0,
        reminder_days_before: Number(reminderDaysBefore || 30),
        auto_renew: autoRenew,
        notes: notes.trim() || null
      };

      if (isEdit) {
        await domainHostingService.updateRecord(record.id, payload);
        toast.success(`Updated domain/hosting record for "${domainName}"!`);
      } else {
        await domainHostingService.createRecord(payload);
        toast.success(`Added yearly tracking for "${domainName}"!`);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('hertzsoft:refresh-alerts'));
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err?.message || 'Failed to save domain/hosting record.';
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
        className="relative w-full max-w-2xl bg-white rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden my-auto max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="erp-modal-header flex items-center justify-between px-6 py-4 border-b border-[#DFEAF2] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0077B6] to-[#5FC8D6] text-white flex items-center justify-center shadow-sm shadow-[#0077B6]/25 shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#19324D] tracking-tight m-0">
                {isEdit ? 'Edit Domain & Hosting Record' : 'Add Yearly Domain & Hosting Record'}
              </h3>
              <p className="text-xs text-[#71869B] mt-0.5">
                Track Hertzsoft-purchased or Client-owned assets with 1-month pre-expiry maintenance alerts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#71869B] hover:text-[#19324D] hover:bg-[#EAF3FB] transition cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1 bg-white">
          {error && (
            <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5365C]/30 text-xs text-[#F5365C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Client + Project */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Client / Company <span className="text-[#F5365C] font-bold">*</span>
              </label>
              <select
                value={clientId}
                onChange={(e) => {
                  const newCid = e.target.value;
                  setClientId(newCid);
                  if (!isEdit) {
                    applyClientAndProjectDefaults(newCid, clients, projects, '');
                  } else {
                    setProjectId('');
                  }
                }}
                disabled={loadingLists}
                required
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none cursor-pointer"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name ? `${c.company_name} (${c.name})` : c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Linked Project (Optional)
              </label>
              <select
                value={projectId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setProjectId(pid);
                  if (!isEdit && pid) {
                    const pObj = projects.find((p) => String(p.id) === String(pid));
                    if (pObj?.start_date) {
                      const sDate = String(pObj.start_date).slice(0, 10);
                      setPurchaseDate(sDate);
                      const nextExp = addOneYear(sDate);
                      setDomainExpiryDate(nextExp);
                      setHostingExpiryDate(nextExp);
                    }
                    if (pObj?.title && !notes) {
                      setNotes(`Project: ${pObj.title}`);
                    }
                  }
                }}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none cursor-pointer"
              >
                <option value="">All / General Client Asset</option>
                {clientProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedClient && (
            <div className="px-3.5 py-2 rounded-lg bg-[#F4F8FC] border border-[#DFEAF2] text-[11px] text-[#71869B] flex items-center justify-between gap-2 flex-wrap">
              <span>
                Contact: <strong className="text-[#19324D]">{selectedClient.name}</strong>
                {selectedClient.phone ? ` • ${selectedClient.phone}` : ''}
                {selectedClient.email ? ` • ${selectedClient.email}` : ''}
              </span>
              {(selectedClient.domain_available || selectedClient.hosting_available) && (
                <span className="font-semibold text-[#0077B6]">
                  Lead Status — Domain: {selectedClient.domain_available || 'Unknown'} · Hosting: {selectedClient.hosting_available || 'Unknown'}
                </span>
              )}
            </div>
          )}

          {/* Domain Name & Record Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Domain / Website URL <span className="text-[#F5365C] font-bold">*</span>
              </label>
              <input
                type="text"
                required
                value={domainName}
                onChange={(e) => setDomainName(e.target.value)}
                placeholder="e.g. clientwebsite.com"
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] placeholder-[#adb5bd] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Asset Scope
              </label>
              <select
                value={recordType}
                onChange={(e) => setRecordType(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none cursor-pointer"
              >
                {RECORD_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Domain Section */}
          <div className="p-4 erp-modal-section space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#19324D] flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#0077B6]" />
                <span>Domain Ownership &amp; Yearly Expiry</span>
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                domainOwnership === 'Hertzsoft Managed'
                  ? 'bg-[#EAF3FB] text-[#0077B6] border-[#0077B6]/30'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {domainOwnership}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Managed By
                </label>
                <select
                  value={domainOwnership}
                  onChange={(e) => setDomainOwnership(e.target.value)}
                  className="w-full px-3 py-2 bg-white text-xs font-semibold text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none cursor-pointer"
                >
                  {OWNERSHIP_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Registrar / Provider
                </label>
                <input
                  type="text"
                  value={domainProvider}
                  onChange={(e) => setDomainProvider(e.target.value)}
                  placeholder="GoDaddy / Hostinger"
                  className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Domain Expiry Date
                </label>
                <input
                  type="date"
                  value={domainExpiryDate}
                  onChange={(e) => setDomainExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white text-xs font-semibold text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Yearly Fee (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  value={domainRenewalCost}
                  onChange={(e) => setDomainRenewalCost(e.target.value)}
                  placeholder="e.g. 1200"
                  className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Hosting Section */}
          <div className="p-4 erp-modal-section space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#19324D] flex items-center gap-1.5">
                <Server className="w-4 h-4 text-[#20A36B]" />
                <span>Hosting Ownership &amp; Server Expiry</span>
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                hostingOwnership === 'Hertzsoft Managed'
                  ? 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {hostingOwnership}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Managed By
                </label>
                <select
                  value={hostingOwnership}
                  onChange={(e) => setHostingOwnership(e.target.value)}
                  className="w-full px-3 py-2 bg-white text-xs font-semibold text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none cursor-pointer"
                >
                  {OWNERSHIP_OPTIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Host / Server Provider
                </label>
                <input
                  type="text"
                  value={hostingProvider}
                  onChange={(e) => setHostingProvider(e.target.value)}
                  placeholder="Hostinger / AWS / VPS"
                  className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Hosting Expiry Date
                </label>
                <input
                  type="date"
                  value={hostingExpiryDate}
                  onChange={(e) => setHostingExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white text-xs font-semibold text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Yearly Fee (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  value={hostingRenewalCost}
                  onChange={(e) => setHostingRenewalCost(e.target.value)}
                  placeholder="e.g. 4500"
                  className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Server / Hosting Plan Details
                </label>
                <input
                  type="text"
                  value={hostingPlan}
                  onChange={(e) => setHostingPlan(e.target.value)}
                  placeholder="e.g. Cloud VPS 4GB / Shared Business Plan"
                  className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] mb-1">
                  Annual AMC / Maintenance Charge (INR)
                </label>
                <div className="relative">
                  <IndianRupee className="w-3.5 h-3.5 text-[#71869B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min="0"
                    value={maintenanceCharge}
                    onChange={(e) => setMaintenanceCharge(e.target.value)}
                    placeholder="e.g. 3000"
                    className="w-full pl-8 pr-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Dates, Reminder Window & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#0077B6]" />
                <span>Purchase / Start Date</span>
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Renewal Cycle
              </label>
              <select
                value={renewalCycle}
                onChange={(e) => setRenewalCycle(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] outline-none cursor-pointer"
              >
                {RENEWAL_CYCLES.map((rc) => (
                  <option key={rc} value={rc}>{rc}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5 flex items-center gap-1">
                <Bell className="w-3.5 h-3.5 text-amber-500" />
                <span>Alert Before Expiry (Days)</span>
              </label>
              <input
                type="number"
                min="1"
                max="180"
                value={reminderDaysBefore}
                onChange={(e) => setReminderDaysBefore(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm font-bold rounded-lg border border-[#DFEAF2] outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between p-3 bg-[#F8FAFD] border border-[#DFEAF2] rounded-xl text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0077B6]" />
              <span className="font-semibold text-[#19324D]">
                Auto-Renew Enabled with Provider (Card/Wallet Mandate)
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoRenew}
              onChange={(e) => setAutoRenew(e.target.checked)}
              className="w-4 h-4 accent-[#0077B6] cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
              Credentials Reference / Server &amp; Maintenance Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Registrar account note (e.g., Bought in Hertzsoft Hostinger account, DNS on Cloudflare, SSL auto)..."
              className="w-full px-3.5 py-2.5 bg-white text-[#19324D] placeholder-[#adb5bd] text-sm rounded-lg border border-[#DFEAF2] outline-none resize-y"
            />
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-[#DFEAF2] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 bg-white hover:bg-[#F4F8FC] border border-[#DFEAF2] text-[#71869B] hover:text-[#19324D] font-semibold text-xs sm:text-sm rounded-lg shadow-xs transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-gradient-to-r from-[#0077B6] to-[#4689C8] hover:from-[#005f92] hover:to-[#3475B2] text-white font-bold text-xs sm:text-sm rounded-lg shadow-md shadow-[#0077B6]/25 transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Record...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isEdit ? 'Update Domain/Hosting' : 'Save Yearly Record'}</span>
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
