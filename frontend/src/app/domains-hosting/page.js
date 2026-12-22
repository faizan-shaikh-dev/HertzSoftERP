'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'react-toastify';
import AppLayout from '@/components/AppLayout';
import TableActionMenu from '@/components/TableActionMenu';
import domainHostingService from '@/services/domainHostingService';
import { useAuth } from '@/context/AuthContext';
import {
  DomainHostingModal,
  DomainHostingInvoiceModal,
  TaxInvoiceModal,
  ConfirmDeleteModal,
  BottomSheetModal,
  SheetSection,
  SheetField
} from '@/components/modals';
import {
  Globe,
  Server,
  Plus,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  Mail,
  MessageCircle,
  RotateCw,
  Edit,
  Trash2,
  Eye,
  Copy,
  ShieldCheck,
  Loader2,
  Building2,
  FileText
} from 'lucide-react';

function DomainsHostingContent() {
  const searchParams = useSearchParams();
  const initialFilter = searchParams.get('filter') || 'All';
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase().includes('admin');

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState('All');
  const [alertFilter, setAlertFilter] = useState(initialFilter);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [detailRecord, setDetailRecord] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [invoiceRecord, setInvoiceRecord] = useState(null);
  const [previewInvoice, setPreviewInvoice] = useState(null);

  const fetchRecords = async (isManual = false) => {
    try {
      setLoading(true);
      const res = await domainHostingService.getRecords();
      setRecords(res?.data || []);
      if (isManual) toast.success('Domains & Hosting ledger refreshed!');
    } catch (err) {
      toast.error(err?.message || 'Failed to load domains & hosting records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords(false);
  }, []);

  const openDetails = async (item) => {
    setDetailRecord(item);
    try {
      setDetailLoading(true);
      const res = await domainHostingService.getRecordById(item.id);
      if (res?.data) setDetailRecord(res.data);
    } catch {
      // keep fallback item
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRenewYear = async (item) => {
    try {
      setActionBusyId(item.id);
      await domainHostingService.renewRecord(item.id, { target: 'both', years: 1 });
      toast.success(`Renewed "${item.domain_name}" for +1 Year!`);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('hertzsoft:refresh-alerts'));
      fetchRecords(false);
      if (detailRecord?.id === item.id) openDetails(item);
    } catch (err) {
      toast.error(err?.message || 'Failed to renew record.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleNotifyClient = async (item, channel) => {
    const composeWindow = ['WhatsApp', 'Gmail'].includes(channel)
      ? window.open('about:blank', '_blank')
      : null;
    try {
      setActionBusyId(item.id);
      const res = await domainHostingService.notifyClient(item.id, { channel });
      const data = res?.data;
      if (channel === 'WhatsApp' && data?.whatsapp_url) {
        if (composeWindow) composeWindow.location.href = data.whatsapp_url;
        else window.open(data.whatsapp_url, '_blank', 'noopener,noreferrer');
        toast.success(`Opening WhatsApp reminder for ${item.client_name} & logged in history!`);
      } else if (channel === 'Gmail') {
        if (data?.gmail_url) {
          if (composeWindow) composeWindow.location.href = data.gmail_url;
          else window.open(data.gmail_url, '_blank', 'noopener,noreferrer');
          toast.success('Gmail reminder draft opened & logged in history. Review it before sending.');
        } else {
          composeWindow?.close();
          toast.info('Client has no email on file. Add an email address to create a Gmail draft.');
        }
      } else if (channel === 'Email') {
        if (data?.auto_dispatched) {
          toast.success(`Maintenance email dispatched directly to ${item.client_email}!`);
        } else if (data?.mailto_url) {
          window.location.href = data.mailto_url;
          toast.info('Opened pre-filled Email reminder & logged notification!');
        } else {
          toast.info('Client has no email on file — reminder text copied/logged.');
        }
      }
      fetchRecords(false);
      if (detailRecord?.id === item.id) openDetails(item);
    } catch (err) {
      composeWindow?.close();
      toast.error(err?.message || 'Failed to trigger maintenance notification.');
    } finally {
      setActionBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!recordToDelete) return;
    try {
      setDeleting(true);
      await domainHostingService.deleteRecord(recordToDelete.id);
      toast.success(`Deleted "${recordToDelete.domain_name}" record.`);
      setIsDeleteModalOpen(false);
      setRecordToDelete(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('hertzsoft:refresh-alerts'));
      fetchRecords(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete record.');
    } finally {
      setDeleting(false);
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (ownershipFilter === 'Hertzsoft Managed') {
        if (r.domain_ownership !== 'Hertzsoft Managed' && r.hosting_ownership !== 'Hertzsoft Managed') return false;
      } else if (ownershipFilter === 'Client Owned') {
        if (r.domain_ownership !== 'Client Owned' && r.hosting_ownership !== 'Client Owned') return false;
      }

      if (alertFilter === 'attention' && !r.needs_maintenance_alert) return false;
      if (alertFilter === 'expiring_soon' && !r.is_expiring_soon) return false;
      if (alertFilter === 'expired' && !r.is_expired) return false;
      if (alertFilter === 'active' && (r.needs_maintenance_alert || r.effective_status !== 'Active')) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = [
          r.domain_name,
          r.client_name,
          r.client_company,
          r.project_title,
          r.domain_provider,
          r.hosting_provider
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [records, ownershipFilter, alertFilter, searchQuery]);

  const attentionCount = records.filter((r) => r.needs_maintenance_alert).length;
  const expiredCount = records.filter((r) => r.is_expired).length;
  const hertzsoftCount = records.filter(
    (r) => r.domain_ownership === 'Hertzsoft Managed' || r.hosting_ownership === 'Hertzsoft Managed'
  ).length;
  const clientOwnedCount = records.filter(
    (r) => r.domain_ownership === 'Client Owned' || r.hosting_ownership === 'Client Owned'
  ).length;

  const formatDate = (d) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  const formatCurrency = (val) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(val || 0);

  return (
    <AppLayout title="Domains, Hosting & Yearly Maintenance">
      <div className="space-y-5">
        <div className="card mainCard bg-white border border-[#DFEAF2] rounded-xl overflow-hidden">
          {/* Header */}
          <div className="card-header px-4 sm:px-6 py-4 bg-white border-b border-[#DFEAF2] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#19324D] tracking-tight m-0 flex items-center gap-2">
                <Globe className="w-6 h-6 text-[#0077B6]" />
                <span>Domains, Hosting &amp; Yearly Maintenance</span>
              </h2>
              <p className="text-xs text-[#71869B] mt-0.5">
                Track yearly renewals for Hertzsoft-bought &amp; Client-owned domains/hosting with 1-month pre-expiry maintenance alerts.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
              <button
                type="button"
                onClick={() => {
                  setEditingRecord(null);
                  setIsModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0077B6] hover:bg-[#005f92] rounded-lg shadow-xs transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Add Domain / Hosting</span>
              </button>

              <button
                type="button"
                onClick={() => fetchRecords(true)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#19324D] bg-white hover:bg-[#EAF3FB] border border-[#DFEAF2] rounded-lg shadow-xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin text-[#0077B6]' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      Total Tracked Assets
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#19324D] tracking-tight tabular-nums mt-1">
                      {records.length}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#EAF3FB] border border-[#0077B6]/20 text-[#0077B6] flex items-center justify-center shadow-xs">
                    <Globe className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[#DFEAF2] text-xs text-[#71869B]">
                  Yearly Domain &amp; Server Registry
                </div>
              </div>

              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      Hertzsoft Managed
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#0077B6] tracking-tight tabular-nums mt-1">
                      {hertzsoftCount}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#EAF3FB] border border-[#0077B6]/20 text-[#0077B6] flex items-center justify-center shadow-xs">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[#DFEAF2] text-xs text-[#71869B]">
                  Purchased &amp; renewed by Hertzsoft
                </div>
              </div>

              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      Client Self-Owned
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#20A36B] tracking-tight tabular-nums mt-1">
                      {clientOwnedCount}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#EAF8F1] border border-[#20A36B]/20 text-[#20A36B] flex items-center justify-center shadow-xs">
                    <Server className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[#DFEAF2] text-xs text-[#71869B]">
                  Client&apos;s own registrar / server
                </div>
              </div>

              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      1-Month Expiry Alerts
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#F5365C] tracking-tight tabular-nums mt-1">
                      {attentionCount}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#FDF2F2] border border-[#F5365C]/20 text-[#F5365C] flex items-center justify-center shadow-xs">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[#DFEAF2] text-xs text-[#F5365C] font-semibold">
                  {expiredCount > 0 ? `${expiredCount} Expired • Check urgently` : 'Due within 30 days'}
                </div>
              </div>
            </div>

            {/* 30-Day Pre-Expiry Alert Callout */}
            {attentionCount > 0 && (
              <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-amber-900 m-0">
                      {attentionCount} Domain / Hosting Record(s) Require 1-Month Pre-Expiry Maintenance Action
                    </h4>
                    <p className="text-xs text-amber-800 mt-0.5 m-0">
                      Send the maintenance &amp; renewal alert to the client directly via WhatsApp / Email, or renew +1 year once completed.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAlertFilter(alertFilter === 'attention' ? 'All' : 'attention')}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer shrink-0"
                >
                  {alertFilter === 'attention' ? 'Show All Records' : `View Due (${attentionCount})`}
                </button>
              </div>
            )}

            {/* Filters Toolbar (Single-Line Desktop Layout) */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pb-3 border-b border-[#DFEAF2]">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {[
                  { id: 'All', label: 'All Records' },
                  { id: 'attention', label: `Due (${attentionCount})` },
                  { id: 'expiring_soon', label: 'Expiring <= 30d' },
                  { id: 'expired', label: 'Expired' },
                  { id: 'active', label: 'Active' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAlertFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                      alertFilter === tab.id
                        ? 'bg-[#0077B6] text-white border-[#0077B6] shadow-xs'
                        : 'bg-white text-[#71869B] border-[#DFEAF2] hover:bg-[#EAF3FB] hover:text-[#19324D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-nowrap shrink-0">
                <select
                  value={ownershipFilter}
                  onChange={(e) => setOwnershipFilter(e.target.value)}
                  className="text-xs px-3 py-1.5 bg-white border border-[#DFEAF2] rounded-lg text-[#19324D] font-semibold outline-none cursor-pointer whitespace-nowrap shrink-0"
                >
                  <option value="All">All Ownerships</option>
                  <option value="Hertzsoft Managed">Hertzsoft Managed</option>
                  <option value="Client Owned">Client Owned</option>
                </select>

                <div className="relative flex-1 xl:flex-initial">
                  <Search className="w-3.5 h-3.5 text-[#71869B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search domain, client, provider..."
                    className="text-xs pl-8 pr-3 py-1.5 bg-white border border-[#DFEAF2] rounded-lg text-[#19324D] outline-none w-full sm:w-56 xl:w-52"
                  />
                </div>
              </div>
            </div>

            {/* Mobile/Tablet Card View (< lg) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 lg:hidden">
              {loading ? (
                <div className="col-span-full py-12 text-center text-[#71869B]">
                  <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#0077B6] mb-2" />
                  <span className="text-xs font-semibold">Loading domain &amp; hosting records...</span>
                </div>
              ) : filteredRecords.length === 0 ? (
                <div className="col-span-full py-12 text-center border border-dashed border-[#DFEAF2] rounded-xl text-[#71869B]">
                  <Globe className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-xs font-semibold text-[#19324D]">No domain or hosting records found</p>
                </div>
              ) : (
                filteredRecords.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white border border-[#DFEAF2] rounded-xl p-4 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#19324D] truncate">{item.domain_name}</div>
                        <div className="text-[11px] text-[#71869B] flex items-center gap-1 mt-0.5 truncate">
                          <Building2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">{item.client_company || item.client_name}</span>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 border ${
                        item.is_expired
                          ? 'bg-[#FDF2F2] text-[#F5365C] border-[#F5365C]/30'
                          : item.is_expiring_soon
                          ? 'bg-amber-50 text-amber-700 border-amber-300'
                          : 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                      }`}>
                        {item.is_expired
                          ? `Expired (${Math.abs(item.days_until_expiry)}d ago)`
                          : item.days_until_expiry !== null
                          ? `${item.days_until_expiry}d left`
                          : item.effective_status}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-semibold">
                      <span className="px-2 py-0.5 rounded bg-[#EAF3FB] text-[#0077B6]">
                        Domain: {item.domain_ownership === 'Client Owned' ? 'Client' : 'Hertzsoft'} ({formatDate(item.domain_expiry_date)})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#E8F8FA] text-[#39AFC0]">
                        Host: {item.hosting_ownership === 'Client Owned' ? 'Client' : 'Hertzsoft'} ({formatDate(item.hosting_expiry_date)})
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#DFEAF2]">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleNotifyClient(item, 'WhatsApp')}
                          disabled={actionBusyId === item.id}
                          className="p-1.5 rounded-lg bg-[#EAF8F1] text-[#20A36B] border border-[#20A36B]/30 cursor-pointer"
                          title="Send Maintenance Alert via WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNotifyClient(item, 'Email')}
                          disabled={actionBusyId === item.id}
                          className="p-1.5 rounded-lg bg-[#EAF3FB] text-[#0077B6] border border-[#0077B6]/30 cursor-pointer"
                          title="Send Maintenance Alert via Email"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRenewYear(item)}
                          disabled={actionBusyId === item.id}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#0077B6] text-white cursor-pointer"
                          title="Mark Renewed +1 Year"
                        >
                          +1 Yr
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => openDetails(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-[#0077B6] bg-[#EAF3FB] border border-[#78A9D7]/40 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (>= lg) */}
            <div className="hidden lg:block w-full overflow-x-auto border border-[#DFEAF2] rounded-xl shadow-xs bg-white">
              <table className="w-full min-w-[1100px] text-xs text-left border-collapse">
                <thead className="bg-[#EAF3FB] text-[#19324D] text-[11px] font-bold uppercase tracking-wider border-b border-[#DFEAF2]">
                  <tr>
                    <th className="py-3.5 px-4 border-r border-[#DFEAF2] min-w-[230px] whitespace-nowrap">Domain &amp; Client</th>
                    <th className="py-3.5 px-4 border-r border-[#DFEAF2] min-w-[260px] whitespace-nowrap">Ownership (Domain / Host)</th>
                    <th className="py-3.5 px-4 border-r border-[#DFEAF2] min-w-[210px] whitespace-nowrap">Yearly Expiry Schedule</th>
                    <th className="py-3.5 px-4 border-r border-[#DFEAF2] min-w-[165px] text-center whitespace-nowrap">Alert Status</th>
                    <th className="py-3.5 px-4 border-r border-[#DFEAF2] min-w-[160px] whitespace-nowrap">Annual Maintenance Fee</th>
                    <th className="py-3.5 px-4 text-center w-20 whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFEAF2]">
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="py-12 text-center text-[#71869B]">
                        <Loader2 className="w-6 h-6 animate-spin text-[#0077B6] mx-auto mb-2" />
                        <span className="text-xs font-semibold">Loading domains &amp; hosting registry...</span>
                      </td>
                    </tr>
                  ) : filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="py-12 text-center text-[#71869B]">
                        <Globe className="w-8 h-8 mx-auto opacity-40 mb-2" />
                        <p className="text-xs font-semibold text-[#19324D]">No domain or hosting records match the filter</p>
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((item, idx) => (
                      <tr key={item.id} className={`${idx % 2 === 1 ? 'bg-[#F8FAFD]' : 'bg-white'} hover:bg-[#EAF3FB]/70 transition-colors`}>
                        <td className="py-3.5 px-4 border-r border-[#DFEAF2]">
                          <div className="font-bold text-[#19324D] text-xs flex items-center gap-1.5 whitespace-nowrap">
                            <Globe className="w-3.5 h-3.5 text-[#0077B6] shrink-0" />
                            <span>{item.domain_name}</span>
                          </div>
                          <Link
                            href={`/clients/view?id=${item.client_id}`}
                            className="text-[11px] font-semibold text-[#4689C8] hover:underline mt-0.5 inline-block whitespace-nowrap"
                          >
                            {item.client_company || item.client_name}
                          </Link>
                          {item.project_title && (
                            <div className="text-[10px] text-[#71869B] mt-0.5 truncate max-w-[230px]" title={item.project_title}>
                              Project: {item.project_title}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 border-r border-[#DFEAF2] whitespace-nowrap">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                                item.domain_ownership === 'Hertzsoft Managed'
                                  ? 'bg-[#EAF3FB] text-[#0077B6] border-[#0077B6]/30'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}>
                                Domain: {item.domain_ownership}
                              </span>
                              {item.domain_provider && <span className="text-[10px] text-[#71869B] whitespace-nowrap">{item.domain_provider}</span>}
                            </div>
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                                item.hosting_ownership === 'Hertzsoft Managed'
                                  ? 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}>
                                Hosting: {item.hosting_ownership}
                              </span>
                              {item.hosting_provider && <span className="text-[10px] text-[#71869B] whitespace-nowrap">{item.hosting_provider}</span>}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 border-r border-[#DFEAF2] whitespace-nowrap">
                          <div className="space-y-1 text-[11px]">
                            <div className="flex items-center gap-1.5 text-[#19324D] whitespace-nowrap">
                              <Calendar className="w-3 h-3 text-[#0077B6] shrink-0" />
                              <span className="font-semibold">Domain Exp:</span>
                              <span className="tabular-nums">{formatDate(item.domain_expiry_date)}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[#19324D] whitespace-nowrap">
                              <Server className="w-3 h-3 text-[#20A36B] shrink-0" />
                              <span className="font-semibold">Hosting Exp:</span>
                              <span className="tabular-nums">{formatDate(item.hosting_expiry_date)}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 border-r border-[#DFEAF2] text-center whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                            item.is_expired
                              ? 'bg-[#FDF2F2] text-[#F5365C] border-[#F5365C]/30'
                              : item.is_expiring_soon
                              ? 'bg-amber-50 text-amber-700 border-amber-300'
                              : 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                          }`}>
                            {item.is_expired ? (
                              <>
                                <AlertTriangle className="w-3 h-3" />
                                <span>Expired {Math.abs(item.days_until_expiry)}d ago</span>
                              </>
                            ) : item.is_expiring_soon ? (
                              <>
                                <Clock className="w-3 h-3" />
                                <span>Due in {item.days_until_expiry}d</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Active ({item.days_until_expiry ?? '—'}d)</span>
                              </>
                            )}
                          </span>
                          {item.last_client_notified_at && (
                            <div className="text-[10px] text-[#71869B] mt-1 whitespace-nowrap">
                              Notified: {formatDate(item.last_client_notified_at)} ({item.client_notify_channel || 'Sent'})
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 border-r border-[#DFEAF2] whitespace-nowrap">
                          <div className="font-bold text-[#19324D] tabular-nums whitespace-nowrap">
                            {formatCurrency(item.total_yearly_cost)} / yr
                          </div>
                          <div className="text-[10px] text-[#71869B] whitespace-nowrap">
                            Alert window: {item.reminder_days_before || 30} days prior
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <TableActionMenu
                            label={`Actions for ${item.domain_name}`}
                            items={[
                              {
                                label: 'Notify on WhatsApp',
                                icon: MessageCircle,
                                variant: 'success',
                                disabled: actionBusyId === item.id,
                                onClick: () => handleNotifyClient(item, 'WhatsApp')
                              },
                              {
                                label: 'Send Email Reminder',
                                icon: Mail,
                                variant: 'primary',
                                disabled: actionBusyId === item.id,
                                onClick: () => handleNotifyClient(item, 'Email')
                              },
                              {
                                label: 'Draft in Gmail',
                                icon: Mail,
                                variant: 'primary',
                                disabled: actionBusyId === item.id,
                                onClick: () => handleNotifyClient(item, 'Gmail')
                              },
                              {
                                label: 'Renew (+1 Year)',
                                icon: RotateCw,
                                disabled: actionBusyId === item.id,
                                onClick: () => handleRenewYear(item)
                              },
                              {
                                label: 'Generate Invoice',
                                icon: FileText,
                                onClick: () => setInvoiceRecord(item)
                              },
                              {
                                label: 'View Record & Logs',
                                icon: Eye,
                                dividerBefore: true,
                                onClick: () => openDetails(item)
                              },
                              {
                                label: 'Edit Record',
                                icon: Edit,
                                onClick: () => {
                                  setEditingRecord(item);
                                  setIsModalOpen(true);
                                }
                              },
                              {
                                label: 'Delete Record',
                                icon: Trash2,
                                variant: 'danger',
                                dividerBefore: true,
                                hidden: !isAdmin,
                                onClick: () => {
                                  setRecordToDelete(item);
                                  setIsDeleteModalOpen(true);
                                }
                              }
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <DomainHostingModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingRecord(null);
        }}
        record={editingRecord}
        onSuccess={() => fetchRecords(false)}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setRecordToDelete(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Domain / Hosting Record?"
        itemName={recordToDelete?.domain_name}
        message="This removes the yearly renewal & maintenance alert tracking for this domain/hosting asset."
        loading={deleting}
      />

      <DomainHostingInvoiceModal
        isOpen={!!invoiceRecord}
        record={invoiceRecord}
        onClose={() => setInvoiceRecord(null)}
        onIssued={(invoice) => {
          setInvoiceRecord(null);
          setDetailRecord(null);
          if (invoice) setPreviewInvoice(invoice);
          fetchRecords(false);
        }}
      />
      <TaxInvoiceModal
        isOpen={!!previewInvoice}
        quotation={previewInvoice}
        onClose={() => setPreviewInvoice(null)}
      />

      {/* Detail & Client Notification Modal Sheet */}
      <BottomSheetModal
        isOpen={!!detailRecord}
        onClose={() => setDetailRecord(null)}
        title={detailRecord?.domain_name || 'Domain & Hosting'}
        subtitle={detailRecord?.client_company || detailRecord?.client_name}
        icon={Globe}
        accentColor={detailRecord?.is_expired ? 'amber' : 'blue'}
        footer={
          detailRecord && (
            <div className="flex items-center justify-between gap-2 w-full flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNotifyClient(detailRecord, 'WhatsApp')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#20A36B] hover:bg-[#178553] text-white cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Client</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNotifyClient(detailRecord, 'Email')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#0077B6] hover:bg-[#005f92] text-white cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email Client</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNotifyClient(detailRecord, 'Gmail')}
                  disabled={actionBusyId === detailRecord.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#EAF3FB] hover:bg-[#D9EAF7] text-[#0077B6] cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Gmail Draft</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceRecord(detailRecord)}
                disabled={Number(detailRecord.total_yearly_cost || 0) <= 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#0077B6] text-white hover:bg-[#005f92] cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Generate Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => handleRenewYear(detailRecord)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-white border border-[#DFEAF2] text-[#0077B6] hover:bg-[#EAF3FB] cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Renew +1 Year</span>
              </button>
            </div>
          )
        }
      >
        {detailRecord && (
          <>
            <SheetSection title="Ownership & Yearly Expiry">
              <SheetField label="Domain Ownership" value={`${detailRecord.domain_ownership} (${detailRecord.domain_provider || 'N/A'})`} />
              <SheetField label="Domain Expiry" value={formatDate(detailRecord.domain_expiry_date)} />
              <SheetField label="Hosting Ownership" value={`${detailRecord.hosting_ownership} (${detailRecord.hosting_provider || 'N/A'})`} />
              <SheetField label="Hosting Expiry" value={formatDate(detailRecord.hosting_expiry_date)} />
              <SheetField label="Plan / Specs" value={detailRecord.hosting_plan || 'Standard'} />
              <SheetField label="Annual Renewal / AMC" value={`${formatCurrency(detailRecord.total_yearly_cost)} / year`} />
            </SheetSection>

            {detailRecord.recommended_message && (
              <div className="erp-modal-section p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#71869B]">
                    Pre-Filled Client Maintenance Reminder
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(detailRecord.recommended_message);
                      toast.success('Maintenance reminder message copied!');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0077B6] hover:underline cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Message</span>
                  </button>
                </div>
                <pre className="whitespace-pre-wrap text-[11px] text-[#19324D] bg-white p-3 rounded-lg border border-[#DFEAF2] font-sans leading-relaxed m-0">
                  {detailRecord.recommended_message}
                </pre>
              </div>
            )}

            <div className="erp-modal-section p-3.5 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#71869B] block">
                Alert &amp; Renewal Audit Log
              </span>
              {detailLoading ? (
                <div className="text-xs text-[#71869B] py-2">Loading logs...</div>
              ) : (detailRecord.logs || []).length === 0 ? (
                <p className="text-xs text-[#71869B] m-0">No alerts or renewals logged yet for this record.</p>
              ) : (
                <div className="space-y-2">
                  {detailRecord.logs.map((lg) => (
                    <div key={lg.id} className="p-2.5 bg-white border border-[#DFEAF2] rounded-lg text-[11px]">
                      <div className="flex items-center justify-between font-bold text-[#19324D]">
                        <span>{lg.alert_target} • {lg.channel}</span>
                        <span className="text-[10px] text-[#71869B]">{formatDate(lg.created_at)}</span>
                      </div>
                      <p className="text-[#71869B] mt-1 mb-0 line-clamp-2">{lg.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </BottomSheetModal>
    </AppLayout>
  );
}

export default function DomainsHostingPage() {
  return (
    <Suspense
      fallback={
        <AppLayout title="Domains & Hosting">
          <div className="flex items-center justify-center min-h-[60vh]">
            <Loader2 className="w-8 h-8 animate-spin text-[#0077B6]" />
          </div>
        </AppLayout>
      }
    >
      <DomainsHostingContent />
    </Suspense>
  );
}
