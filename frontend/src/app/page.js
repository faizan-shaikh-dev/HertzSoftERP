'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import AppLayout from '@/components/AppLayout';
import TableActionMenu from '@/components/TableActionMenu';
import dashboardService from '@/services/dashboardService';
import LeadModal from '@/components/modals/LeadModal';
import domainHostingService from '@/services/domainHostingService';
import { BottomSheetModal, SheetSection, SheetField } from '@/components/modals';
import { 
  Users, 
  FolderKanban, 
  TrendingUp, 
  AlertCircle, 
  AlertTriangle,
  ArrowUpRight, 
  CreditCard, 
  CheckCircle2, 
  Loader2, 
  RefreshCw,
  Plus,
  Search,
  Building2,
  Phone,
  Mail,
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe,
  MessageCircle
} from 'lucide-react';

function WhatsAppIcon({ className = "w-3.5 h-3.5" }) {
  return (
    <svg 
      className={className} 
      viewBox="0 0 24 24" 
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Active Table Tab: 'leads' | 'payments'
  const [activeTab, setActiveTab] = useState('leads');

  // Search filter inside active dashboard table
  const [tableSearch, setTableSearch] = useState('');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Quick Lead Modal on Dashboard
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);

  // Mobile/Tablet Bottom-Sheet Detail States
  const [detailLead, setDetailLead] = useState(null);
  const [detailPayment, setDetailPayment] = useState(null);

  const fetchStats = async (isManual = false) => {
    try {
      setLoading(true);
      setError('');
      const res = await dashboardService.getStats();
      setStats(res.data);
      if (isManual) {
        toast.success('Dashboard metrics & tables updated!');
      }
    } catch (err) {
      console.error('Error loading dashboard statistics:', err);
      const msg = err.message || 'Failed to load dashboard metrics. Check server connectivity.';
      setError(msg);
      if (isManual) {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleQuickNotifyClient = async (item, channel) => {
    try {
      const res = await domainHostingService.notifyClient(item.id, { channel });
      const data = res?.data;
      if (channel === 'WhatsApp' && data?.whatsapp_url) {
        window.open(data.whatsapp_url, '_blank', 'noopener,noreferrer');
        toast.success(`Opened WhatsApp reminder for ${item.client_name}!`);
      } else if (channel === 'Email' && data?.mailto_url && !data?.auto_dispatched) {
        window.location.href = data.mailto_url;
        toast.info('Opened Email reminder for client!');
      } else {
        toast.success('Maintenance reminder sent/logged!');
      }
      fetchStats(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to send maintenance alert.');
    }
  };

  useEffect(() => {
    fetchStats(false);
  }, []);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount || 0);
  };

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  // Filtered Leads
  const filteredLeads = useMemo(() => {
    const list = stats?.recent_activity?.recent_leads || [];
    if (!tableSearch.trim()) return list;
    const q = tableSearch.toLowerCase();
    return list.filter((lead) => 
      (lead.name && lead.name.toLowerCase().includes(q)) ||
      (lead.company_name && lead.company_name.toLowerCase().includes(q)) ||
      (lead.phone && lead.phone.toLowerCase().includes(q)) ||
      (lead.email && lead.email.toLowerCase().includes(q)) ||
      (lead.service_interest && lead.service_interest.toLowerCase().includes(q)) ||
      (lead.status && lead.status.toLowerCase().includes(q))
    );
  }, [stats, tableSearch]);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    const list = stats?.recent_activity?.recent_payments || [];
    if (!tableSearch.trim()) return list;
    const q = tableSearch.toLowerCase();
    return list.filter((pm) => 
      (pm.client_name && pm.client_name.toLowerCase().includes(q)) ||
      (pm.project_title && pm.project_title.toLowerCase().includes(q)) ||
      (pm.payment_method && pm.payment_method.toLowerCase().includes(q))
    );
  }, [stats, tableSearch]);

  const totalFilteredCount = activeTab === 'leads' ? filteredLeads.length : filteredPayments.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / itemsPerPage));
  const paginatedLeads = filteredLeads.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const paginatedPayments = filteredPayments.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Won':
        return 'bg-[#20A36B] text-white';
      case 'New':
        return 'bg-[#E8F8FA] text-[#39AFC0] border border-[#91DCE5]';
      case 'Contacted':
        return 'bg-[#5FC8D6] text-white';
      case 'Qualified':
        return 'bg-[#78A9D7] text-white';
      case 'Quotation Sent':
        return 'bg-[#4689C8] text-white';
      case 'Negotiation':
        return 'bg-[#8965E0] text-white';
      case 'Lost':
        return 'bg-[#F5365C] text-white';
      case 'On Hold':
        return 'bg-[#71869B] text-white';
      default:
        return 'bg-[#4689C8] text-white';
    }
  };

  return (
    <AppLayout title="Operations & Business Dashboard">
      {/* MASTER CONTAINER CARD */}
      <div className="card shadow-sm mb-4 mainCard bg-white border border-[#DFEAF2] rounded-xl overflow-hidden">
        {/* Card Header */}
        <div className="card-header px-6 py-4 bg-white border-b border-[#DFEAF2] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#19324D] tracking-tight m-0">
              Dashboard Overview
            </h2>
            <p className="text-xs text-[#71869B] mt-0.5">
              Centralized ERP & Operations Real-time Overview
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchStats(true)}
              disabled={loading}
              className="btn btn-sm inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#19324D] bg-white hover:bg-[#EAF3FB] hover:text-[#4689C8] border border-[#DFEAF2] rounded-lg shadow-xs transition cursor-pointer disabled:opacity-50"
              title="Refresh dashboard stats"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#4689C8]' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Card Body */}
        <div className="card-body p-4 sm:p-6 space-y-6">
          {/* Error Notice */}
          {error && (
            <div className="p-4 rounded-lg bg-[#FDF2F2] border border-[#F5365C]/30 flex items-center justify-between text-[#F5365C] text-sm">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <span>{error}</span>
              </div>
              <button
                onClick={() => fetchStats(false)}
                className="text-xs font-bold underline ml-4 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Top 4 KPI Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {/* 1. Inquiries */}
            <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                    Total Inquiries
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#19324D] tracking-tight tabular-nums mt-1">
                    {stats?.leads?.total || 0}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#EAF3FB] border border-[#4689C8]/20 text-[#0077B6] flex items-center justify-center shadow-xs shrink-0">
                  <Users className="w-5 h-5 text-[#0077B6]" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-[#20A36B]">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {stats?.leads?.won || 0} Won Deals
                </span>
                <span className="text-[#71869B]">
                  • {stats?.leads?.active_pipeline || 0} Active
                </span>
              </div>
            </div>

            {/* 2. Client Projects */}
            <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                    Client Projects
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#19324D] tracking-tight tabular-nums mt-1">
                    {stats?.projects?.active || 0}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#EAF3FB] border border-[#4689C8]/20 text-[#0077B6] flex items-center justify-center shadow-xs shrink-0">
                  <FolderKanban className="w-5 h-5 text-[#0077B6]" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-[#20A36B]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {stats?.projects?.completed || 0} Completed
                </span>
                <span className="text-[#71869B]">
                  • {stats?.projects?.total || 0} Total
                </span>
              </div>
            </div>

            {/* 3. Revenue Collected */}
            <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                    Revenue Collected
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#20A36B] tracking-tight tabular-nums mt-1">
                    {formatCurrency(stats?.financials?.total_collected)}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#EAF8F1] border border-[#20A36B]/20 text-[#20A36B] flex items-center justify-center shadow-xs shrink-0">
                  <TrendingUp className="w-5 h-5 text-[#20A36B]" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center justify-between text-xs text-[#71869B]">
                <span>Total Deal Value:</span>
                <span className="font-bold text-[#19324D] tabular-nums">
                  {formatCurrency(stats?.financials?.total_deal_value)}
                </span>
              </div>
            </div>

            {/* 4. Pending Dues */}
            <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                    Pending Dues
                  </span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#F5365C] tracking-tight tabular-nums mt-1">
                    {formatCurrency(stats?.financials?.total_pending_due)}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#FDF2F2] border border-[#F5365C]/20 text-[#F5365C] flex items-center justify-center shadow-xs shrink-0">
                  <CreditCard className="w-5 h-5 text-[#F5365C]" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center justify-between text-xs text-[#71869B]">
                <span>Issued Certs:</span>
                <span className="font-bold text-[#0077B6] bg-[#EAF3FB] px-2 py-0.5 rounded text-[11px] border border-[#0077B6]/20">
                  {stats?.documents?.total_certificates_issued || 0} Docs
                </span>
              </div>
            </div>
          </div>

          {/* 1-Month Pre-Expiry Domain & Hosting Maintenance Alerts */}
          {(stats?.maintenance_alerts?.total_alerts || 0) > 0 && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#19324D] m-0">
                      Domain &amp; Hosting 1-Month Maintenance Alerts ({stats.maintenance_alerts.total_alerts} Due)
                    </h3>
                    <p className="text-xs text-[#71869B] m-0">
                      Client &amp; Hertzsoft domains/servers expiring within 30 days or overdue — alert team &amp; notify client.
                    </p>
                  </div>
                </div>
                <Link
                  href="/domains-hosting?filter=attention"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#0077B6] hover:bg-[#005f92] text-white transition shrink-0"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Open Maintenance Center</span>
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(stats.maintenance_alerts.alerts || []).slice(0, 6).map((item) => (
                  <div key={item.id} className="bg-white border border-amber-200 rounded-xl p-3.5 shadow-xs flex flex-col justify-between gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#19324D] truncate">{item.domain_name}</div>
                        <div className="text-[11px] text-[#71869B] truncate">
                          {item.client_company || item.client_name}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        item.is_expired
                          ? 'bg-[#FDF2F2] text-[#F5365C] border border-[#F5365C]/30'
                          : 'bg-amber-50 text-amber-700 border border-amber-300'
                      }`}>
                        {item.is_expired ? `Expired ${Math.abs(item.days_until_expiry)}d ago` : `${item.days_until_expiry}d left`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DFEAF2]">
                      <span className="text-[10px] font-semibold text-[#71869B]">
                        {item.nearest_expiry_type} • {item.domain_ownership === 'Client Owned' ? 'Client Owned' : 'Hertzsoft'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleQuickNotifyClient(item, 'WhatsApp')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-[#EAF8F1] hover:bg-[#20A36B] text-[#20A36B] hover:text-white border border-[#20A36B]/30 transition cursor-pointer"
                          title="Notify Client on WhatsApp"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickNotifyClient(item, 'Email')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-[#EAF3FB] hover:bg-[#0077B6] text-[#0077B6] hover:text-white border border-[#0077B6]/30 transition cursor-pointer"
                          title="Notify Client via Email"
                        >
                          <Mail className="w-3 h-3" />
                          <span>Email</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TABLE SECTION */}
          <div className="space-y-3 pt-2">
            {/* Tab Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DFEAF2] pb-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('leads');
                    setCurrentPage(1);
                  }}
                  className={`px-4 py-2 text-xs font-bold rounded-t-lg transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'leads'
                      ? 'border-[#4689C8] text-[#4689C8] bg-[#EAF3FB]'
                      : 'border-transparent text-[#71869B] hover:text-[#19324D] hover:bg-[#F4F8FC]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Recent Inquiries Pipeline</span>
                  <span className="ml-1 px-1.5 py-0.5 bg-[#DFEAF2] text-[#19324D] rounded-full text-[10px] font-bold">
                    {stats?.recent_activity?.recent_leads?.length || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('payments');
                    setCurrentPage(1);
                  }}
                  className={`px-4 py-2 text-xs font-bold rounded-t-lg transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'payments'
                      ? 'border-[#4689C8] text-[#4689C8] bg-[#EAF3FB]'
                      : 'border-transparent text-[#71869B] hover:text-[#19324D] hover:bg-[#F4F8FC]'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Recent Collections & Payments</span>
                  <span className="ml-1 px-1.5 py-0.5 bg-[#DFEAF2] text-[#19324D] rounded-full text-[10px] font-bold">
                    {stats?.recent_activity?.recent_payments?.length || 0}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                {activeTab === 'leads' ? (
                  <Link
                    href="/leads"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#4689C8] hover:text-[#3475B2] hover:underline"
                  >
                    <span>View All Leads Pipeline</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <Link
                    href="/payments"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#4689C8] hover:text-[#3475B2] hover:underline"
                  >
                    <span>View All Payment Ledger</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>

            {/* DataTables Controls Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
              <div className="flex items-center gap-1.5 text-xs text-[#71869B]">
                <span>Show</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="text-xs px-2.5 py-1 bg-white border border-[#DFEAF2] rounded-md text-[#19324D] font-bold outline-none focus:border-[#4689C8] focus:ring-2 focus:ring-[#5FC8D6]/20 cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <span>entries</span>
              </div>

              <div className="relative w-full sm:w-64">
                <input
                  type="text"
                  placeholder={`Search ${activeTab === 'leads' ? 'inquiries' : 'collections'}...`}
                  value={tableSearch}
                  onChange={(e) => {
                    setTableSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-1.5 text-xs bg-white text-[#19324D] placeholder-[#71869B] rounded-lg border border-[#DFEAF2] focus:border-[#4689C8] focus:ring-2 focus:ring-[#5FC8D6]/20 outline-none"
                />
              </div>
            </div>

            {/* BORDERED & STRIPED DATATABLE (Desktop) + CARDS (Mobile/Tablet) */}
            {activeTab === 'leads' ? (
              <>
                {/* TAB 1 MOBILE/TABLET CARDS */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
                  {paginatedLeads.length > 0 ? (
                    paginatedLeads.map((lead) => {
                      const cleanDigits = lead.phone ? String(lead.phone).replace(/\D/g, '') : '';
                      const waPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
                      return (
                        <div
                          key={lead.id}
                          className="bg-white border border-[#DFEAF2] rounded-xl p-4 shadow-sm flex flex-col justify-between gap-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-[#19324D] truncate">
                                {lead.name}
                              </div>
                              <div className="text-[11px] text-[#71869B] flex items-center gap-1 mt-0.5 truncate">
                                <Building2 className="w-3 h-3 text-[#4689C8] shrink-0" />
                                <span className="truncate">{lead.company_name || 'Individual Client'}</span>
                              </div>
                            </div>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${getStatusBadge(lead.status)}`}>
                              {lead.status}
                            </span>
                          </div>

                          <div className="text-xs text-[#71869B] line-clamp-1 font-medium">
                            {lead.service_interest || 'Custom Web Application'}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DFEAF2]">
                            {lead.phone ? (
                              <a
                                href={`https://wa.me/${waPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#20A36B]"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                                <span>{lead.phone}</span>
                              </a>
                            ) : (
                              <span className="text-[11px] text-[#71869B]">{formatDate(lead.created_at)}</span>
                            )}

                            <button
                              type="button"
                              onClick={() => setDetailLead(lead)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#4689C8] bg-[#EAF3FB] border border-[#78A9D7]/40 rounded-lg cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="col-span-full py-10 text-center text-xs text-[#71869B] border border-dashed border-[#DFEAF2] rounded-xl">
                      {tableSearch ? 'No inquiries matching your search criteria.' : 'No recent inquiries recorded.'}
                    </div>
                  )}
                </div>

                {/* TAB 1: LEADS INQUIRIES DATATABLE (Desktop) */}
                <div className="hidden lg:block table-responsive border border-[#DFEAF2] rounded-lg overflow-x-auto shadow-2xs">
                <table className="w-full min-w-[850px] text-left table-striped table-bordered table-hover align-items-center table-sm">
                  <thead className="thead-light bg-[#EAF3FB] text-[11px] font-bold uppercase text-[#19324D] tracking-wider border-b border-[#DFEAF2]">
                    <tr>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] whitespace-nowrap min-w-[180px]">Client & Contact</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] whitespace-nowrap min-w-[160px]">Company / Business</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] whitespace-nowrap min-w-[180px]">Lead Inquiry</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] text-center whitespace-nowrap min-w-[120px]">Pipeline Status</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] text-center whitespace-nowrap min-w-[110px]">Created On</th>
                      <th className="py-3 px-4 text-center w-28 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFEAF2] text-xs">
                    {paginatedLeads.length > 0 ? (
                      paginatedLeads.map((lead) => (
                        <tr key={lead.id} className="transition-colors duration-150 odd:bg-white even:bg-[#F8FAFD] hover:bg-[#EAF3FB]">
                          <td className="py-3 px-4 border-r border-[#DFEAF2]">
                            <div className="font-bold text-[#19324D] text-xs">
                              {lead.name}
                            </div>
                            <div className="flex flex-col gap-1 mt-1 text-[11px] text-[#71869B]">
                              {lead.phone && (() => {
                                const cleanDigits = String(lead.phone).replace(/\D/g, '');
                                const waPhone = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
                                return (
                                  <a
                                    href={`https://wa.me/${waPhone}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 font-mono text-[#20A36B] hover:text-[#178553] font-semibold hover:underline whitespace-nowrap"
                                    title="Click to chat on WhatsApp"
                                  >
                                    <WhatsAppIcon className="w-3.5 h-3.5 text-[#20A36B] shrink-0" />
                                    <span className="whitespace-nowrap">{lead.phone}</span>
                                  </a>
                                );
                              })()}
                              {lead.email && (
                                <a
                                  href={`mailto:${lead.email}`}
                                  className="inline-flex items-center gap-1.5 text-[#71869B] hover:text-[#4689C8] hover:underline truncate max-w-[220px]"
                                  title={lead.email}
                                >
                                  <Mail className="w-3 h-3 text-[#71869B] shrink-0" />
                                  <span className="truncate">{lead.email}</span>
                                </a>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2]">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#19324D]">
                              <Building2 className="w-3.5 h-3.5 text-[#4689C8]" />
                              <span>{lead.company_name || 'Individual Client'}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] font-medium text-[#71869B]">
                            {lead.service_interest || 'Custom Web Application'}
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] text-center">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${getStatusBadge(lead.status)}`}>
                              {lead.status}
                            </span>
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] text-center text-[#71869B] text-[11px]">
                            {formatDate(lead.created_at)}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <TableActionMenu
                              label={`Actions for ${lead.name}`}
                              items={[
                                {
                                  label: 'View Pipeline & Details',
                                  icon: Eye,
                                  href: `/leads/view?id=${lead.id}`,
                                  variant: 'primary'
                                },
                                {
                                  label: 'Open All Leads',
                                  icon: ArrowUpRight,
                                  href: '/leads'
                                }
                              ]}
                            />
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="py-12 text-center text-xs text-[#71869B]">
                          {tableSearch ? 'No inquiries matching your search criteria.' : 'No recent inquiries recorded.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              </>
            ) : (
              <>
                {/* TAB 2 MOBILE/TABLET CARDS */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
                  {paginatedPayments.length > 0 ? (
                    paginatedPayments.map((pm) => (
                      <div
                        key={pm.id}
                        className="bg-white border border-[#DFEAF2] rounded-xl p-4 shadow-sm flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[#19324D] truncate">
                              {pm.client_name}
                            </div>
                            <div className="text-[11px] text-[#71869B] truncate">
                              {pm.project_title || pm.client_company || 'Commercial Collection'}
                            </div>
                          </div>
                          <span className="font-mono font-extrabold text-sm text-[#20A36B] shrink-0">
                            {formatCurrency(pm.amount_paid)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DFEAF2]">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F4F8FC] text-[#19324D] border border-[#DFEAF2]">
                              {pm.payment_method || 'Bank Transfer'}
                            </span>
                            <span className="text-[11px] text-[#71869B]">{formatDate(pm.payment_date)}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setDetailPayment(pm)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#4689C8] bg-[#EAF3FB] border border-[#78A9D7]/40 rounded-lg cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-10 text-center text-xs text-[#71869B] border border-dashed border-[#DFEAF2] rounded-xl">
                      {tableSearch ? 'No collections matching your search criteria.' : 'No recent payment installments recorded yet.'}
                    </div>
                  )}
                </div>

                {/* TAB 2: PAYMENTS COLLECTIONS DATATABLE (Desktop) */}
                <div className="hidden lg:block table-responsive border border-[#DFEAF2] rounded-lg overflow-x-auto shadow-2xs">
                <table className="w-full min-w-[920px] text-left table-striped table-bordered table-hover align-items-center table-sm">
                  <thead className="thead-light bg-[#EAF3FB] text-[11px] font-bold uppercase text-[#19324D] tracking-wider border-b border-[#DFEAF2]">
                    <tr>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] whitespace-nowrap min-w-[170px]">Client Name</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] whitespace-nowrap min-w-[160px]">Company / Enterprise</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] whitespace-nowrap min-w-[180px]">Project Contract</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] text-right whitespace-nowrap min-w-[140px]">Amount Credited</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] text-center whitespace-nowrap min-w-[120px]">Payment Mode</th>
                      <th className="py-3 px-4 border-r border-[#DFEAF2] text-center whitespace-nowrap min-w-[110px]">Payment Date</th>
                      <th className="py-3 px-4 text-center w-28 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFEAF2] text-xs">
                    {paginatedPayments.length > 0 ? (
                      paginatedPayments.map((pm) => (
                        <tr key={pm.id} className="transition-colors duration-150 odd:bg-white even:bg-[#F8FAFD] hover:bg-[#EAF3FB]">
                          <td className="py-3 px-4 border-r border-[#DFEAF2] font-bold text-[#19324D]">
                            {pm.client_name}
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] text-xs font-semibold text-[#71869B]">
                            {pm.client_company || '—'}
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] font-medium text-[#19324D]">
                            {pm.project_title}
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] text-right font-extrabold text-[#20A36B]">
                            {formatCurrency(pm.amount_paid)}
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] text-center">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F4F8FC] text-[#19324D] border border-[#DFEAF2]">
                              {pm.payment_method || 'Bank Transfer'}
                            </span>
                          </td>

                          <td className="py-3 px-4 border-r border-[#DFEAF2] text-center text-[#71869B] text-[11px]">
                            {formatDate(pm.payment_date)}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <TableActionMenu
                              label={`Actions for payment ${pm.client_name}`}
                              items={[
                                {
                                  label: 'View Receipt & Payments',
                                  icon: CreditCard,
                                  href: '/payments',
                                  variant: 'primary'
                                },
                                {
                                  label: 'View Project Details',
                                  icon: FolderKanban,
                                  href: '/projects'
                                }
                              ]}
                            />
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="7" className="py-12 text-center text-xs text-[#71869B]">
                          {tableSearch ? 'No collections matching your search criteria.' : 'No recent payment installments recorded yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              </>
            )}

            {/* DATATABLES BOTTOM FOOTER: ROW COUNT & PAGINATION */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-[#71869B]">
              <div>
                Showing {totalFilteredCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
                {Math.min(currentPage * itemsPerPage, totalFilteredCount)} of {totalFilteredCount} entries
              </div>

              <div className="flex items-center gap-1 self-end sm:self-center">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-md border border-[#DFEAF2] text-xs font-semibold text-[#19324D] hover:bg-[#EAF3FB] disabled:opacity-40 transition cursor-pointer flex items-center gap-1"
                >
                  <ChevronLeft className="w-3 h-3" />
                  <span>Previous</span>
                </button>

                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setCurrentPage(pg)}
                    className={`w-7 h-7 rounded-md text-xs font-bold transition cursor-pointer ${
                      currentPage === pg
                        ? 'bg-[#4689C8] text-white shadow-xs'
                        : 'border border-[#DFEAF2] text-[#71869B] hover:bg-[#EAF3FB] hover:text-[#19324D]'
                    }`}
                  >
                    {pg}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-md border border-[#DFEAF2] text-xs font-semibold text-[#19324D] hover:bg-[#EAF3FB] disabled:opacity-40 transition cursor-pointer flex items-center gap-1"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* QUICK CREATE LEAD MODAL */}
      <LeadModal
        isOpen={isLeadModalOpen}
        onClose={() => setIsLeadModalOpen(false)}
        lead={null}
        onSuccess={() => {
          fetchStats(true);
        }}
      />

      {/* BOTTOM-SHEET: LEAD INQUIRY FULL DETAILS */}
      <BottomSheetModal
        isOpen={!!detailLead}
        onClose={() => setDetailLead(null)}
        title={detailLead?.name || 'Lead Inquiry'}
        subtitle={detailLead?.company_name || 'Individual Client'}
        badge={detailLead?.status && (
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${getStatusBadge(detailLead.status)}`}>
            {detailLead.status}
          </span>
        )}
        icon={Users}
        footer={detailLead && (
          <>
            <button
              type="button"
              onClick={() => setDetailLead(null)}
              className="px-3.5 py-2 rounded-lg border border-[#DFEAF2] text-xs font-semibold text-[#71869B] cursor-pointer"
            >
              Close
            </button>
            <Link
              href={`/leads/view?id=${detailLead.id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0077B6] text-white text-xs font-bold shadow-xs"
            >
              <span>Open Full Lead Page</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </>
        )}
      >
        {detailLead && (
          <>
            <SheetSection title="Contact & Business">
              <SheetField label="Client Name" value={detailLead.name} />
              <SheetField label="Company" value={detailLead.company_name || 'Individual Client'} />
              <SheetField
                label="Phone"
                value={detailLead.phone ? (
                  <a
                    href={`https://wa.me/${String(detailLead.phone).replace(/\D/g, '').length === 10 ? '91' + String(detailLead.phone).replace(/\D/g, '') : String(detailLead.phone).replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#20A36B] font-mono"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    <span>{detailLead.phone}</span>
                  </a>
                ) : '—'}
              />
              <SheetField label="Email" value={detailLead.email || '—'} />
            </SheetSection>
            <SheetSection title="Inquiry Summary">
              <SheetField label="Service Interest" value={detailLead.service_interest || 'Custom Web Application'} fullWidth />
              <SheetField label="Created On" value={formatDate(detailLead.created_at)} />
              <SheetField label="Pipeline Status" value={detailLead.status} />
            </SheetSection>
          </>
        )}
      </BottomSheetModal>

      {/* BOTTOM-SHEET: PAYMENT COLLECTION FULL DETAILS */}
      <BottomSheetModal
        isOpen={!!detailPayment}
        onClose={() => setDetailPayment(null)}
        title={detailPayment?.client_name || 'Payment Collection'}
        subtitle={detailPayment?.project_title || 'Commercial Receipt'}
        accentColor="emerald"
        icon={CreditCard}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDetailPayment(null)}
              className="px-3.5 py-2 rounded-lg border border-[#DFEAF2] text-xs font-semibold text-[#71869B] cursor-pointer"
            >
              Close
            </button>
            <Link
              href="/payments"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#20A36B] text-white text-xs font-bold shadow-xs"
            >
              <span>Open Payments Ledger</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </>
        }
      >
        {detailPayment && (
          <SheetSection title="Collection Record">
            <SheetField label="Client Name" value={detailPayment.client_name} />
            <SheetField label="Company" value={detailPayment.client_company || '—'} />
            <SheetField label="Project Contract" value={detailPayment.project_title || '—'} fullWidth />
            <SheetField label="Amount Credited" value={<span className="font-mono text-sm font-extrabold text-[#20A36B]">{formatCurrency(detailPayment.amount_paid)}</span>} />
            <SheetField label="Payment Mode" value={detailPayment.payment_method || 'Bank Transfer'} />
            <SheetField label="Payment Date" value={formatDate(detailPayment.payment_date)} />
            <SheetField label="Receipt Number" value={detailPayment.receipt_number || '—'} />
          </SheetSection>
        )}
      </BottomSheetModal>
    </AppLayout>
  );
}
