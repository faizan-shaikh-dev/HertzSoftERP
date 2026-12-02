'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'react-toastify';
import AppLayout from '@/components/AppLayout';
import projectService from '@/services/projectService';
import domainHostingService from '@/services/domainHostingService';
import { ProjectModal, DomainHostingModal } from '@/components/modals';
import {
  ArrowLeft,
  Building2,
  FolderKanban,
  Layers,
  Globe,
  CreditCard,
  Plus,
  RefreshCw,
  Loader2,
  Phone,
  Mail,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  MessageCircle,
  RotateCw,
  Trash2,
  ChevronRight
} from 'lucide-react';

const MODULE_CATEGORIES = [
  'Website',
  'Mobile Application',
  'Brochure Design',
  'Visiting Card & Print',
  'Logo & Branding',
  'E-Commerce Store',
  'Custom ERP / CRM / SaaS',
  'SEO & Digital Marketing',
  'Other'
];

const MODULE_STATUSES = [
  'Planning',
  'In Progress',
  'Testing & Review',
  'Completed',
  'On Hold',
  'Cancelled'
];

function ClientPortfolioContent() {
  const searchParams = useSearchParams();
  const clientIdParam = searchParams.get('id') || searchParams.get('client_id');

  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('projects');

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isHostingModalOpen, setIsHostingModalOpen] = useState(false);
  const [editingHosting, setEditingHosting] = useState(null);

  // Quick Inline Add Module form state per project
  const [addingModuleProjectId, setAddingModuleProjectId] = useState(null);
  const [newModName, setNewModName] = useState('');
  const [newModCategory, setNewModCategory] = useState('Website');
  const [newModDeadline, setNewModDeadline] = useState('');
  const [savingModule, setSavingModule] = useState(false);

  const loadClientPortfolio = useCallback(async () => {
    if (!clientIdParam) {
      setError('No Client ID provided in URL.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      const res = await projectService.getClientById(clientIdParam);
      setClient(res?.data || null);
    } catch (err) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to load client portfolio.');
    } finally {
      setLoading(false);
    }
  }, [clientIdParam]);

  useEffect(() => {
    loadClientPortfolio();
  }, [loadClientPortfolio]);

  const handleQuickAddModule = async (projectId, e) => {
    e.preventDefault();
    if (!newModName.trim()) {
      toast.error('Please enter module name (e.g. Website, Mobile App, Brochure).');
      return;
    }
    try {
      setSavingModule(true);
      await projectService.addProjectModule(projectId, {
        module_name: newModName.trim(),
        category: newModCategory,
        deadline: newModDeadline || null,
        status: 'Planning',
        progress_percent: 0
      });
      toast.success(`Module "${newModName}" added!`);
      setAddingModuleProjectId(null);
      setNewModName('');
      setNewModDeadline('');
      loadClientPortfolio();
    } catch (err) {
      toast.error(err?.message || 'Failed to add module.');
    } finally {
      setSavingModule(false);
    }
  };

  const handleUpdateModule = async (moduleId, updates) => {
    try {
      await projectService.updateProjectModule(moduleId, updates);
      toast.success('Module status updated!');
      loadClientPortfolio();
    } catch (err) {
      toast.error(err?.message || 'Failed to update module.');
    }
  };

  const handleNotifyHosting = async (item, channel) => {
    try {
      const res = await domainHostingService.notifyClient(item.id, { channel });
      const data = res?.data;
      if (channel === 'WhatsApp' && data?.whatsapp_url) {
        window.open(data.whatsapp_url, '_blank', 'noopener,noreferrer');
        toast.success('Opened WhatsApp maintenance reminder & logged!');
      } else if (channel === 'Email' && data?.mailto_url && !data?.auto_dispatched) {
        window.location.href = data.mailto_url;
        toast.info('Opened pre-filled Email maintenance reminder!');
      } else {
        toast.success('Maintenance reminder logged/dispatched!');
      }
      loadClientPortfolio();
    } catch (err) {
      toast.error(err?.message || 'Could not notify client.');
    }
  };

  const handleRenewHosting = async (item) => {
    try {
      await domainHostingService.renewRecord(item.id, { target: 'both', years: 1 });
      toast.success(`Renewed "${item.domain_name}" for +1 Year!`);
      loadClientPortfolio();
    } catch (err) {
      toast.error(err?.message || 'Failed to renew domain/hosting.');
    }
  };

  const formatDate = (d) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const formatCurrency = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

  return (
    <AppLayout title="Client 360° Portfolio & Modules">
      <div className="space-y-5">
        {loading ? (
          <div className="bg-white border border-[#DFEAF2] rounded-xl p-16 text-center erp-card">
            <Loader2 className="w-8 h-8 animate-spin text-[#0077B6] mx-auto mb-2" />
            <p className="text-xs font-semibold text-[#71869B]">Loading client projects, modules &amp; domains...</p>
          </div>
        ) : error || !client ? (
          <div className="bg-white border border-red-200 rounded-xl p-8 text-center erp-card">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto mb-2" />
            <h3 className="text-base font-bold text-[#19324D]">Client Portfolio Unavailable</h3>
            <p className="text-xs text-red-600 mt-1">{error || 'Client not found.'}</p>
            <Link
              href="/clients"
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#0077B6] text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Clients</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Top Client Header Card */}
            <div className="card mainCard bg-white border border-[#DFEAF2] rounded-xl overflow-hidden">
              <div className="px-4 sm:px-6 py-4 border-b border-[#DFEAF2] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Link
                    href="/clients"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#F4F8FC] hover:bg-[#EAF3FB] text-[#19324D] border border-[#DFEAF2] transition"
                    title="Back to Clients"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </Link>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl sm:text-2xl font-bold text-[#19324D] tracking-tight m-0">
                        {client.company_name || client.name}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-[#EAF8F1] text-[#20A36B] border border-[#20A36B]/30">
                        Client {client.client_number || 'Linked'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap text-xs text-[#71869B] mt-1">
                      <span className="font-semibold text-[#19324D]">{client.name}</span>
                      {client.phone && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3" /> {client.phone}
                        </span>
                      )}
                      {client.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {client.email}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsProjectModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0077B6] hover:bg-[#005f92] rounded-lg shadow-xs transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Project / Modules</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHosting(null);
                      setIsHostingModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0077B6] bg-[#EAF3FB] hover:bg-[#0077B6] hover:text-white border border-[#0077B6]/30 rounded-lg transition cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Add Domain / Hosting</span>
                  </button>
                  <button
                    type="button"
                    onClick={loadClientPortfolio}
                    className="p-2 rounded-lg border border-[#DFEAF2] bg-white hover:bg-[#EAF3FB] text-[#19324D] cursor-pointer"
                    title="Refresh Portfolio"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 4 KPI Summary Strip */}
              <div className="p-4 sm:p-6 grid grid-cols-2 lg:grid-cols-4 gap-4 bg-[#F8FAFD]/50">
                <div className="bg-white border border-[#DFEAF2] rounded-xl p-4 erp-stat-card">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#71869B]">Client Projects</span>
                  <div className="text-2xl font-extrabold text-[#19324D] mt-1 tabular-nums">
                    {client.analytics?.total_projects || 0}
                  </div>
                  <div className="text-[11px] text-[#20A36B] font-semibold mt-1">
                    {client.analytics?.completed_projects || 0} Completed
                  </div>
                </div>

                <div className="bg-white border border-[#DFEAF2] rounded-xl p-4 erp-stat-card">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#71869B]">Sub-Projects &amp; Modules</span>
                  <div className="text-2xl font-extrabold text-[#0077B6] mt-1 tabular-nums">
                    {client.analytics?.total_sub_projects || client.analytics?.total_modules || 0}
                  </div>
                  <div className="text-[11px] text-[#71869B] mt-1">
                    {client.analytics?.total_sub_projects || 0} Sub-Projects · {client.analytics?.completed_modules || 0}/{client.analytics?.total_modules || 0} Modules done
                  </div>
                </div>

                <div className="bg-white border border-[#DFEAF2] rounded-xl p-4 erp-stat-card">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#71869B]">Domains &amp; Hosting</span>
                  <div className="text-2xl font-extrabold text-[#39AFC0] mt-1 tabular-nums">
                    {client.analytics?.total_domains_hosting || 0}
                  </div>
                  <div className={`text-[11px] font-semibold mt-1 ${(client.analytics?.expiring_hosting_count || 0) > 0 ? 'text-[#F5365C]' : 'text-[#20A36B]'}`}>
                    {(client.analytics?.expiring_hosting_count || 0) > 0
                      ? `${client.analytics.expiring_hosting_count} Renewal Alert(s)`
                      : 'All renewals healthy'}
                  </div>
                </div>

                <div className="bg-white border border-[#DFEAF2] rounded-xl p-4 erp-stat-card">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#71869B]">Total Contract Value</span>
                  <div className="text-2xl font-extrabold text-[#19324D] mt-1 tabular-nums">
                    {formatCurrency(client.analytics?.total_contract_value)}
                  </div>
                  <div className="text-[11px] text-[#F5365C] font-semibold mt-1">
                    Due: {formatCurrency(client.analytics?.total_due)}
                  </div>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="flex border-t border-b border-[#DFEAF2] bg-[#F4F8FC] px-4 sm:px-6 overflow-x-auto">
                {[
                  { id: 'projects', label: `Projects & Individual Modules (${client.projects?.length || 0})`, icon: Layers },
                  { id: 'hosting', label: `Domains & Hosting (${client.hosting_domains?.length || 0})`, icon: Globe },
                  { id: 'payments', label: `Payments Ledger (${client.payments?.length || 0})`, icon: CreditCard }
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                        activeTab === t.id
                          ? 'border-[#0077B6] text-[#0077B6] bg-white'
                          : 'border-transparent text-[#71869B] hover:text-[#19324D]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab Content */}
              <div className="p-4 sm:p-6 bg-white space-y-5">
                {activeTab === 'projects' && (
                  <>
                    {(client.projects || []).length === 0 ? (
                      <div className="py-12 text-center border border-dashed border-[#DFEAF2] rounded-xl text-[#71869B]">
                        <FolderKanban className="w-9 h-9 mx-auto mb-2 opacity-40" />
                        <p className="text-sm font-bold text-[#19324D]">No projects added for this client yet</p>
                        <button
                          type="button"
                          onClick={() => setIsProjectModalOpen(true)}
                          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#0077B6] text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add First Project (Website / App / Brochure)</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {client.projects.map((proj) => (
                          <div key={proj.id} className="border border-[#DFEAF2] rounded-xl overflow-hidden shadow-xs bg-white">
                            <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFD] border-b border-[#DFEAF2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Link
                                    href={`/projects/view?id=${proj.id}`}
                                    className="text-sm sm:text-base font-bold text-[#19324D] hover:text-[#0077B6] hover:underline flex items-center gap-1.5"
                                  >
                                    <span>{proj.title}</span>
                                    <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                                  </Link>
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#EAF3FB] text-[#0077B6] border border-[#0077B6]/20">
                                    {proj.category || 'Project'}
                                  </span>
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white border border-[#DFEAF2] text-[#19324D]">
                                    {proj.status}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#71869B] mt-0.5 mb-0">
                                  Value: {formatCurrency(proj.total_cost)} • Deadline: {formatDate(proj.deadline)}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setAddingModuleProjectId(addingModuleProjectId === proj.id ? null : proj.id);
                                  setNewModName('');
                                  setNewModCategory(proj.category || 'Website');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0077B6] hover:bg-[#005f92] text-white cursor-pointer shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Deliverable Module</span>
                              </button>
                            </div>

                            {/* Inline Quick-Add Module Form */}
                            {addingModuleProjectId === proj.id && (
                              <form
                                onSubmit={(e) => handleQuickAddModule(proj.id, e)}
                                className="p-4 bg-[#EAF3FB]/50 border-b border-[#DFEAF2] space-y-3"
                              >
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-bold text-[#19324D] mr-1">Quick Presets:</span>
                                  {['Website', 'Mobile Application', 'Brochure', 'Visiting Card', 'Logo & Branding'].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => {
                                        setNewModName(preset);
                                        setNewModCategory(
                                          preset === 'Brochure'
                                            ? 'Brochure Design'
                                            : preset === 'Visiting Card'
                                            ? 'Visiting Card & Print'
                                            : preset
                                        );
                                      }}
                                      className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white text-[#0077B6] border border-[#0077B6]/30 hover:bg-[#0077B6] hover:text-white transition cursor-pointer"
                                    >
                                      + {preset}
                                    </button>
                                  ))}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                                  <input
                                    type="text"
                                    required
                                    value={newModName}
                                    onChange={(e) => setNewModName(e.target.value)}
                                    placeholder="Module Name (e.g. Corporate Website)"
                                    className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-[#DFEAF2] rounded-lg outline-none"
                                  />
                                  <select
                                    value={newModCategory}
                                    onChange={(e) => setNewModCategory(e.target.value)}
                                    className="px-3 py-2 text-xs bg-white border border-[#DFEAF2] rounded-lg outline-none cursor-pointer"
                                  >
                                    {MODULE_CATEGORIES.map((cat) => (
                                      <option key={cat} value={cat}>{cat}</option>
                                    ))}
                                  </select>
                                  <button
                                    type="submit"
                                    disabled={savingModule}
                                    className="px-4 py-2 rounded-lg text-xs font-bold bg-[#20A36B] hover:bg-[#178553] text-white cursor-pointer"
                                  >
                                    {savingModule ? 'Adding...' : 'Save Module'}
                                  </button>
                                </div>
                              </form>
                            )}

                            {/* Sub-Projects & Modules List */}
                            <div className="p-4 space-y-3">
                              {(proj.sub_projects || []).length > 0 && (
                                <div className="space-y-2">
                                  {proj.sub_projects.map((sub) => (
                                    <div key={sub.id} className="p-3 rounded-xl bg-[#F8FAFD] border border-[#DFEAF2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <Link href={`/projects/view?id=${proj.id}`} className="text-xs font-bold text-[#19324D] hover:text-[#0077B6] hover:underline">
                                            {sub.title}
                                          </Link>
                                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#EAF3FB] text-[#0077B6]">
                                            {sub.category}
                                          </span>
                                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white border border-[#DFEAF2] text-[#19324D]">
                                            {sub.status}
                                          </span>
                                        </div>
                                        {(sub.modules || []).length > 0 && (
                                          <div className="flex items-center gap-1 flex-wrap mt-1.5">
                                            {sub.modules.map((m) => (
                                              <span
                                                key={m.id}
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                                  m.status === 'Completed'
                                                    ? 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                                                    : 'bg-white text-[#19324D] border-[#DFEAF2]'
                                                }`}
                                              >
                                                {m.module_name} ({m.progress_percent || 0}%)
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        {Number(sub.cost || 0) > 0 && (
                                          <span className="text-xs font-bold font-mono text-[#19324D]">{formatCurrency(sub.cost)}</span>
                                        )}
                                        <span className="text-[11px] font-bold text-[#0077B6] tabular-nums">{sub.computed_progress ?? sub.progress_percent ?? 0}%</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {(proj.direct_modules || (proj.sub_projects?.length ? [] : proj.modules) || []).length === 0 && (proj.sub_projects || []).length === 0 ? (
                                <p className="text-xs text-[#71869B] m-0">
                                  No sub-projects or modules added yet. Open <Link href={`/projects/view?id=${proj.id}`} className="text-[#0077B6] font-semibold hover:underline">Project Workspace</Link> or click <strong>&ldquo;+ Add Deliverable Module&rdquo;</strong>.
                                </p>
                              ) : (proj.direct_modules || (proj.sub_projects?.length ? [] : proj.modules) || []).length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  {(proj.direct_modules || proj.modules || []).map((mod) => (
                                    <div key={mod.id} className="p-3.5 rounded-xl bg-[#F8FAFD] border border-[#DFEAF2] space-y-2">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-[#19324D] truncate">{mod.module_name}</div>
                                          <span className="text-[10px] font-semibold text-[#0077B6]">{mod.category}</span>
                                        </div>
                                        <select
                                          value={mod.status}
                                          onChange={(e) => handleUpdateModule(mod.id, { status: e.target.value })}
                                          className="px-2 py-1 text-[11px] font-bold rounded-md bg-white border border-[#DFEAF2] text-[#19324D] cursor-pointer"
                                        >
                                          {MODULE_STATUSES.map((st) => (
                                            <option key={st} value={st}>{st}</option>
                                          ))}
                                        </select>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        <div className="flex-1 bg-[#DFEAF2] rounded-full h-1.5 overflow-hidden">
                                          <div
                                            className={`h-1.5 rounded-full ${
                                              mod.status === 'Completed' ? 'bg-[#20A36B]' : 'bg-[#0077B6]'
                                            }`}
                                            style={{ width: `${mod.progress_percent || 0}%` }}
                                          />
                                        </div>
                                        <span className="text-[11px] font-bold text-[#19324D] tabular-nums">
                                          {mod.progress_percent || 0}%
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {activeTab === 'hosting' && (
                  <>
                    {(client.hosting_domains || []).length === 0 ? (
                      <div className="py-12 text-center border border-dashed border-[#DFEAF2] rounded-xl text-[#71869B]">
                        <Globe className="w-9 h-9 mx-auto mb-2 opacity-40" />
                        <p className="text-sm font-bold text-[#19324D]">No domain or hosting records tracked for this client</p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingHosting(null);
                            setIsHostingModalOpen(true);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#0077B6] text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Domain &amp; Hosting Record</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {client.hosting_domains.map((dh) => (
                          <div key={dh.id} className="p-4 rounded-xl border border-[#DFEAF2] bg-[#F8FAFD] space-y-3 shadow-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-[#19324D] flex items-center gap-1.5">
                                  <Globe className="w-4 h-4 text-[#0077B6]" />
                                  <span>{dh.domain_name}</span>
                                </div>
                                <div className="text-[11px] text-[#71869B] mt-0.5">
                                  Domain: <strong>{dh.domain_ownership}</strong> • Hosting: <strong>{dh.hosting_ownership}</strong>
                                </div>
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                dh.is_expired
                                  ? 'bg-[#FDF2F2] text-[#F5365C] border-[#F5365C]/30'
                                  : dh.is_expiring_soon
                                  ? 'bg-amber-50 text-amber-700 border-amber-300'
                                  : 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                              }`}>
                                {dh.is_expired
                                  ? `Expired (${Math.abs(dh.days_until_expiry)}d ago)`
                                  : dh.is_expiring_soon
                                  ? `Due in ${dh.days_until_expiry}d`
                                  : 'Healthy'}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs bg-white p-3 rounded-lg border border-[#DFEAF2]">
                              <div>
                                <span className="text-[10px] text-[#71869B] block">Domain Expiry</span>
                                <span className="font-bold text-[#19324D]">{formatDate(dh.domain_expiry_date)}</span>
                              </div>
                              <div>
                                <span className="text-[10px] text-[#71869B] block">Hosting Expiry</span>
                                <span className="font-bold text-[#19324D]">{formatDate(dh.hosting_expiry_date)}</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleNotifyHosting(dh, 'WhatsApp')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#20A36B] text-white cursor-pointer"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleNotifyHosting(dh, 'Email')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#0077B6] text-white cursor-pointer"
                                >
                                  <Mail className="w-3 h-3" />
                                  <span>Email</span>
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRenewHosting(dh)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white border border-[#DFEAF2] text-[#0077B6] cursor-pointer"
                              >
                                <RotateCw className="w-3 h-3" />
                                <span>Renew +1 Yr</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {activeTab === 'payments' && (
                  <>
                    {(client.payments || []).length === 0 ? (
                      <div className="py-12 text-center border border-dashed border-[#DFEAF2] rounded-xl text-[#71869B]">
                        <CreditCard className="w-8 h-8 mx-auto opacity-40 mb-2" />
                        <p className="text-xs font-semibold text-[#19324D]">No payments recorded yet for this client.</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {client.payments.map((pm) => (
                          <div key={pm.id} className="p-3.5 rounded-xl bg-[#F8FAFD] border border-[#DFEAF2] flex items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-bold text-[#19324D]">{pm.project_title || 'Project Payment'}</div>
                              <div className="text-[11px] text-[#71869B] mt-0.5">
                                {pm.payment_method} • {formatDate(pm.payment_date)}
                              </div>
                            </div>
                            <span className="text-sm font-extrabold text-[#20A36B] tabular-nums">
                              {formatCurrency(pm.amount_paid)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add Project Modal Pre-Linked to this Client */}
      <ProjectModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        defaultClientId={client?.id || ''}
        onSuccess={loadClientPortfolio}
      />

      {/* Add Domain & Hosting Modal Pre-Linked to this Client */}
      <DomainHostingModal
        isOpen={isHostingModalOpen}
        onClose={() => {
          setIsHostingModalOpen(false);
          setEditingHosting(null);
        }}
        record={editingHosting}
        defaultClientId={client?.id || ''}
        onSuccess={loadClientPortfolio}
      />
    </AppLayout>
  );
}

export default function ClientViewPage() {
  return (
    <Suspense
      fallback={
        <AppLayout title="Client Portfolio">
          <div className="flex items-center justify-center min-h-[60vh]">
            <Loader2 className="w-8 h-8 animate-spin text-[#0077B6]" />
          </div>
        </AppLayout>
      }
    >
      <ClientPortfolioContent />
    </Suspense>
  );
}
