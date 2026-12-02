'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import projectService from '@/services/projectService';
import { 
  X, 
  FolderKanban,
  IndianRupee, 
  Loader2, 
  Plus, 
  Trash2,
  Layers,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

const STATUS_OPTIONS = [
  'Planning',
  'In Progress',
  'Testing & Review',
  'Completed',
  'On Hold',
  'Cancelled'
];

export const PROJECT_CATEGORIES = [
  'Website',
  'Mobile Application',
  'Brochure Design',
  'Visiting Card & Print',
  'Logo & Branding',
  'E-Commerce Store',
  'Custom ERP / CRM / SaaS',
  'Full Digital Brand Suite',
  'SEO & Digital Marketing',
  'Other'
];

const QUICK_SUBPROJECT_PRESETS = [
  { title: 'Business Website', category: 'Website' },
  { title: 'Enterprise ERP System', category: 'Custom ERP / CRM / SaaS' },
  { title: 'Mobile Application (Android/iOS)', category: 'Mobile Application' },
  { title: 'Company Brochure', category: 'Brochure Design' },
  { title: 'Visiting Card Design', category: 'Visiting Card & Print' },
  { title: 'Logo & Brand Identity', category: 'Logo & Branding' }
];

export default function ProjectModal({
  isOpen,
  onClose,
  project = null,
  defaultClientId = '',
  onSuccess
}) {
  const [mounted, setMounted] = useState(false);
  const isEdit = !!project;

  const [clients, setClients] = useState([]);
  const [loadingClients, setLoadingClients] = useState(false);

  // Quick Client Creation toggle
  const [isCreatingNewClient, setIsCreatingNewClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientCompany, setNewClientCompany] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');

  // Project Fields
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Website');
  const [description, setDescription] = useState('');
  const [totalCost, setTotalCost] = useState('');
  const [status, setStatus] = useState('In Progress');
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');

  // Sub-Projects builder (Website, Enterprise ERP, Mobile App, Brochure grouped under 1 Project for single Estimate/Invoice)
  const [subProjectsList, setSubProjectsList] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const detectProjectCategory = (text = '') => {
    const t = String(text).toLowerCase();
    const hasWeb = t.includes('web') || t.includes('portal') || t.includes('site');
    const hasAppOrErp = t.includes('erp') || t.includes('crm') || t.includes('mobile') || t.includes('app');
    if (hasWeb && hasAppOrErp) return 'Full Digital Brand Suite';
    if (t.includes('mobile') || t.includes('android') || t.includes('ios') || t.includes('app')) return 'Mobile Application';
    if (t.includes('erp') || t.includes('crm') || t.includes('saas')) return 'Custom ERP / CRM / SaaS';
    if (t.includes('e-commerce') || t.includes('ecommerce') || t.includes('store') || t.includes('shop')) return 'E-Commerce Store';
    if (t.includes('brochure')) return 'Brochure Design';
    if (t.includes('visiting card') || t.includes('print')) return 'Visiting Card & Print';
    if (t.includes('logo') || t.includes('brand')) return 'Logo & Branding';
    if (t.includes('seo') || t.includes('marketing')) return 'SEO & Digital Marketing';
    return 'Website';
  };

  const applyClientDefaults = (cObj) => {
    if (!cObj || isEdit) return;
    const companyOrName = cObj.company_name || cObj.name || '';
    const interest = (cObj.service_interest || '').trim();
    const reqText = (cObj.lead_requirement || '').trim();

    if (interest) {
      setTitle(companyOrName ? `${companyOrName} — ${interest}` : interest);
    } else if (companyOrName) {
      setTitle(`${companyOrName} Project`);
    }

    const detectedCat = detectProjectCategory(`${interest} ${reqText}`);
    setCategory(detectedCat);

    if (Number(cObj.lead_estimated_budget || 0) > 0) {
      setTotalCost(String(cObj.lead_estimated_budget));
    } else {
      setTotalCost('');
    }

    const decDate = cObj.lead_expected_decision_date ? String(cObj.lead_expected_decision_date).slice(0, 10) : '';
    setDeadline(decDate);

    if (reqText) {
      setDescription(reqText);
    } else if (cObj.internal_notes) {
      setDescription(cObj.internal_notes);
    } else {
      setDescription('');
    }

    // Auto-build Sub-Projects if service_interest has multiple deliverables (e.g. "Website + ERP")
    const parts = interest
      .split(/[+,&/]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (parts.length >= 2) {
      setSubProjectsList(
        parts.map((part) => ({
          title: part,
          category: detectProjectCategory(part),
          status: 'Planning',
          deadline: decDate,
          cost: ''
        }))
      );
    }
  };

  // Fetch clients for dropdown
  const loadClients = async () => {
    try {
      setLoadingClients(true);
      const res = await projectService.getClients();
      const loaded = res.data || [];
      setClients(loaded);
      if (!project) {
        let initialClient = null;
        if (defaultClientId) {
          initialClient = loaded.find(
            (c) => String(c.id) === String(defaultClientId) || String(c.converted_from_lead_id) === String(defaultClientId)
          );
        } else if (loaded.length > 0) {
          initialClient = loaded[0];
        }
        if (initialClient) {
          setClientId(String(initialClient.id));
          applyClientDefaults(initialClient);
        }
      }
    } catch (err) {
      console.error('Failed to load clients:', err);
    } finally {
      setLoadingClients(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadClients();
      setIsCreatingNewClient(false);
      setNewClientName('');
      setNewClientCompany('');
      setNewClientPhone('');
      setNewClientEmail('');
      setError('');

      if (project) {
        setClientId(String(project.client_id || ''));
        setTitle(project.title || '');
        setCategory(project.category || 'Website');
        setDescription(project.description || '');
        setTotalCost(project.total_cost ? String(project.total_cost) : '');
        setStatus(project.status || 'In Progress');
        setStartDate(project.start_date ? project.start_date.slice(0, 10) : '');
        setDeadline(project.deadline ? project.deadline.slice(0, 10) : '');
        setSubProjectsList([]);
      } else {
        setClientId(defaultClientId ? String(defaultClientId) : '');
        setTitle('');
        setCategory('Website');
        setDescription('');
        setTotalCost('');
        setStatus('In Progress');
        setStartDate(new Date().toISOString().slice(0, 10));
        setDeadline('');
        setSubProjectsList([]);
      }
    }
  }, [project, defaultClientId, isOpen]);

  if (!isOpen || !mounted) return null;

  const addSubProjectRow = (preset = null) => {
    setSubProjectsList((prev) => [
      ...prev,
      {
        title: preset ? preset.title : '',
        category: preset ? preset.category : category || 'Website',
        status: 'Planning',
        deadline: deadline || '',
        cost: ''
      }
    ]);
  };

  const updateSubProjectRow = (idx, key, val) => {
    setSubProjectsList((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [key]: val } : row))
    );
  };

  const removeSubProjectRow = (idx) => {
    setSubProjectsList((prev) => prev.filter((_, i) => i !== idx));
  };

  const subProjectsCostSum = subProjectsList.reduce((sum, sp) => sum + Number(sp.cost || 0), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Please provide a project title.');
      return;
    }

    setLoading(true);

    try {
      let finalClientId = clientId || (clients.length > 0 ? String(clients[0].id) : '');

      // If user is adding a new client on the fly
      if (isCreatingNewClient) {
        if (!newClientName.trim()) {
          setError('Client contact name is required.');
          setLoading(false);
          return;
        }
        const createdClient = await projectService.createClient({
          name: newClientName.trim(),
          company_name: newClientCompany.trim() || null,
          phone: newClientPhone.trim() || null,
          email: newClientEmail.trim() || null
        });
        finalClientId = String(createdClient.data.id);
      }

      if (!finalClientId) {
        setError('Please select or create an enterprise client.');
        setLoading(false);
        return;
      }

      const validSubProjects = subProjectsList
        .filter((sp) => sp.title && sp.title.trim() !== '')
        .map((sp) => ({
          title: sp.title.trim(),
          category: sp.category || category,
          status: sp.status || 'Planning',
          deadline: sp.deadline || null,
          cost: sp.cost ? Number(sp.cost) : 0
        }));

      const payload = {
        client_id: String(finalClientId),
        title: title.trim(),
        category: category || 'Website',
        description: description.trim() || null,
        total_cost: totalCost ? Number(totalCost) : (project?.total_cost || subProjectsCostSum || 0),
        status,
        start_date: startDate || null,
        deadline: deadline || null,
        ...(!isEdit && validSubProjects.length > 0 ? { sub_projects: validSubProjects } : {})
      };

      if (isEdit) {
        await projectService.updateProject(project.id, payload);
        toast.success(`Project "${title}" updated successfully!`);
      } else {
        await projectService.createProject(payload);
        toast.success(`New project "${title}" registered!`);
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error('Error saving project:', err);
      const msg = err?.response?.data?.error?.message || err?.message || 'Failed to save project. Please check inputs.';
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
        {/* Modal Header */}
        <div className="erp-modal-header flex items-center justify-between px-6 py-4 border-b border-[#DFEAF2] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0077B6] to-[#5FC8D6] text-white flex items-center justify-center shadow-sm shadow-[#0077B6]/25 shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#19324D] tracking-tight m-0">
                {isEdit ? 'Edit Client Project' : 'Create Project'}
              </h3>
              <p className="text-xs text-[#71869B] mt-0.5">
                {isEdit ? `Modifying project contract #${project.id}` : 'Record a new contract with milestones & payment terms'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#71869B] hover:text-[#19324D] hover:bg-[#EAF3FB] transition cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1 bg-white">
          {error && (
            <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5365C]/30 text-xs text-[#F5365C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Client Selection or Inline Creation */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-[#71869B]">
                Client / Company <span className="text-[#F5365C] font-bold ml-0.5">*</span>
              </label>
              <button
                type="button"
                onClick={() => setIsCreatingNewClient((prev) => !prev)}
                className="text-xs font-bold text-[#0077B6] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isCreatingNewClient ? 'Choose Existing Client' : 'New Client'}</span>
              </button>
            </div>

            {isCreatingNewClient ? (
              <div className="p-3.5 erp-modal-section space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0077B6]">
                  Quick Client Registration
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Contact Name *"
                    className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none"
                  />
                  <input
                    type="text"
                    value={newClientCompany}
                    onChange={(e) => setNewClientCompany(e.target.value)}
                    placeholder="Company Name"
                    className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none"
                  />
                  <input
                    type="tel"
                    value={newClientPhone}
                    onChange={(e) => setNewClientPhone(e.target.value)}
                    placeholder="Phone Number"
                    className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none font-mono"
                  />
                  <input
                    type="email"
                    value={newClientEmail}
                    onChange={(e) => setNewClientEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-full px-3 py-2 bg-white text-xs text-[#19324D] rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] outline-none"
                  />
                </div>
              </div>
            ) : (
              <select
                value={clientId}
                onChange={(e) => {
                  const newCid = e.target.value;
                  setClientId(newCid);
                  const chosen = clients.find((c) => String(c.id) === String(newCid));
                  if (chosen && !isEdit) applyClientDefaults(chosen);
                }}
                disabled={loadingClients}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition cursor-pointer"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name ? `${c.company_name} (${c.name})` : c.name}
                  </option>
                ))}
              </select>
            )}
            {!isCreatingNewClient && (() => {
              const sc = clients.find((c) => String(c.id) === String(clientId));
              if (!sc) return null;
              return (
                <div className="mt-2 px-3 py-1.5 rounded-lg bg-[#F4F8FC] border border-[#DFEAF2] text-[11px] text-[#71869B] flex items-center justify-between gap-2 flex-wrap">
                  <span>
                    Contact: <strong className="text-[#19324D]">{sc.name}</strong>
                    {sc.phone ? ` • ${sc.phone}` : ''}
                    {sc.email ? ` • ${sc.email}` : ''}
                  </span>
                  {sc.lead_number && (
                    <span className="font-bold text-[#0077B6]">
                      Auto-filled from Lead #{sc.lead_number}
                    </span>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Project Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Project Title <span className="text-[#F5365C] font-bold ml-0.5">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Digital Presence Suite (Website + App + Branding)"
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] placeholder-[#adb5bd] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Primary Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition cursor-pointer"
              >
                {PROJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Cost & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Total Contract Value (INR) <span className="text-[10px] text-[#71869B] font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#71869B]">
                  <IndianRupee className="w-4 h-4" />
                </div>
                <input
                  type="number"
                  min="0"
                  value={totalCost}
                  onChange={(e) => setTotalCost(e.target.value)}
                  placeholder="Optional contract value"
                  className="w-full pl-9 pr-3.5 py-2.5 bg-white text-[#19324D] placeholder-[#adb5bd] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Execution Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition cursor-pointer"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
                Estimated Deadline
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-[#19324D] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#71869B] mb-1.5">
              Project Description &amp; Key Deliverables
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline deliverables, technical stack, or project milestones..."
              className="w-full px-3.5 py-2.5 bg-white text-[#19324D] placeholder-[#adb5bd] text-sm rounded-lg border border-[#DFEAF2] focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/15 outline-none transition resize-y"
            />
          </div>

          {/* Sub-Projects Builder (Create Mode) */}
          {!isEdit && (
            <div className="p-4 erp-modal-section space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-[#19324D] flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[#0077B6]" />
                    <span>Sub-Projects under this Contract (Optional)</span>
                  </span>
                  <p className="text-[11px] text-[#71869B] mt-0.5">
                    Add Website, ERP, Mobile App, Brochure etc. under one Project so you create only 1 Estimate &amp; 1 Invoice.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addSubProjectRow(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#0077B6] hover:bg-[#005f92] text-white transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Sub-Project</span>
                </button>
              </div>

              {/* 1-Click Quick Preset Chips */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {QUICK_SUBPROJECT_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => addSubProjectRow(preset)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white hover:bg-[#EAF3FB] text-[#0077B6] border border-[#0077B6]/25 transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{preset.title}</span>
                  </button>
                ))}
              </div>

              {subProjectsList.length > 0 && (
                <div className="space-y-2 pt-1">
                  {subProjectsList.map((sp, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 bg-white border border-[#DFEAF2] rounded-lg grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={sp.title}
                        onChange={(e) => updateSubProjectRow(idx, 'title', e.target.value)}
                        placeholder="Sub-Project (e.g. Corporate Website)"
                        className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white text-[#19324D] border border-[#DFEAF2] rounded-md outline-none focus:border-[#0077B6]"
                      />
                      <select
                        value={sp.category}
                        onChange={(e) => updateSubProjectRow(idx, 'category', e.target.value)}
                        className="sm:col-span-3 px-2 py-1.5 text-xs bg-white text-[#19324D] border border-[#DFEAF2] rounded-md outline-none cursor-pointer"
                      >
                        {PROJECT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0"
                        value={sp.cost}
                        onChange={(e) => updateSubProjectRow(idx, 'cost', e.target.value)}
                        placeholder="Cost (₹)"
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white text-[#19324D] border border-[#DFEAF2] rounded-md outline-none font-mono"
                        title="Sub-Project Allocation (INR)"
                      />
                      <input
                        type="date"
                        value={sp.deadline}
                        onChange={(e) => updateSubProjectRow(idx, 'deadline', e.target.value)}
                        className="sm:col-span-2 px-2 py-1.5 text-xs bg-white text-[#19324D] border border-[#DFEAF2] rounded-md outline-none"
                        title="Sub-Project Deadline"
                      />
                      <button
                        type="button"
                        onClick={() => removeSubProjectRow(idx)}
                        className="sm:col-span-1 p-1.5 rounded-md text-[#F5365C] hover:bg-[#FDF2F2] flex items-center justify-center cursor-pointer"
                        title="Remove sub-project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {subProjectsCostSum > 0 && (
                    <div className="flex items-center justify-between text-[11px] text-[#71869B] pt-1 px-1">
                      <span>Combined Sub-Project Value: <strong className="text-[#19324D] font-mono">₹{subProjectsCostSum.toLocaleString('en-IN')}</strong></span>
                      {!totalCost && (
                        <span className="text-[#20A36B] font-semibold">Auto-applied if Total Cost left blank</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Modal Footer Actions */}
          <div className="pt-4 border-t border-[#DFEAF2] flex items-center justify-end gap-2.5 mt-4">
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
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Saving Project...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isEdit ? 'Update Project' : 'Create Project'}</span>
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
