'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import quotationService from '@/services/quotationService';
import projectService from '@/services/projectService';
import {
  X,
  Plus,
  Trash2,
  Building2,
  FolderKanban,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Layers,
  DollarSign,
  Server,
  Clock,
  Calendar,
  Percent,
  FileText,
  Save,
  RotateCcw
} from 'lucide-react';

const CREATE_DRAFT_STORAGE_KEY = 'hertzsoft_create_estimate_draft_v1';

const DEFAULT_TERMS = `Estimate valid for 15 days. Third party fees (hosting, domain, app store accounts, SMS / WhatsApp / email credits, paid APIs and gateway transaction fees) are extra. Client to provide content, branding and access credentials. Additional features / scope changes will be quoted separately. Includes 30 day defect fix warranty after handover; ongoing maintenance is excluded. GST invoicing will follow applicable law. This estimate is not a tax invoice or receipt.`;

const DEFAULT_THIRD_PARTY_COSTS = [];

const DEFAULT_PAYMENT_MILESTONES = [
  { percent: 40, condition: 'on confirmation & kick off' },
  { percent: 40, condition: 'on UAT build / core completion' },
  { percent: 20, condition: 'before final handover' }
];

const DEFAULT_EMPTY_ITEM = {
  description: '',
  quantity: 1,
  rate: '',
  discount_percent: 0,
  tax_percent: 0
};

export default function QuotationModal({
  isOpen,
  onClose,
  quotation = null,
  mode = 'create', // 'create' | 'edit' | 'revise'
  documentType = 'estimate', // 'estimate' | 'invoice'
  defaultClientId = '',
  onSuccess
}) {
  const isInvoice = mode === 'edit' && documentType === 'invoice';
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState('details'); // 'details' | 'scope' | 'pricing' | 'thirdparty' | 'terms'

  // Reference data
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loadingRefs, setLoadingRefs] = useState(false);

  // Tab 1: General Info
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [projectType, setProjectType] = useState('');
  const [timeline, setTimeline] = useState('');
  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState('');

  // Tab 2: Scope Modules
  const [scopeModules, setScopeModules] = useState([]);

  // Tab 3: Cost & Discount
  const [items, setItems] = useState([DEFAULT_EMPTY_ITEM]);
  const [discountType, setDiscountType] = useState('flat'); // 'flat' | 'percent'
  const [flatDiscount, setFlatDiscount] = useState('0');
  const [discountRate, setDiscountRate] = useState(0);
  const [taxRate, setTaxRate] = useState(0);

  // Tab 4: Third Party Costs
  const [thirdPartyCosts, setThirdPartyCosts] = useState(DEFAULT_THIRD_PARTY_COSTS);

  // Tab 5: Milestones & Terms
  const [paymentMilestones, setPaymentMilestones] = useState(DEFAULT_PAYMENT_MILESTONES);
  const [terms, setTerms] = useState(DEFAULT_TERMS);
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [savingContinue, setSavingContinue] = useState(false);
  const [error, setError] = useState('');
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const draftReadyRef = useRef(false);

  const resetCreateForm = useCallback((overrideClientId = '') => {
    const today = new Date();
    const fifteenDays = new Date();
    fifteenDays.setDate(today.getDate() + 15);

    setActiveTab('details');
    setClientId(overrideClientId || '');
    setProjectId('');
    setTitle('');
    setProjectType('');
    setTimeline('');
    setQuotationDate(today.toISOString().slice(0, 10));
    setInvoiceDate(today.toISOString().slice(0, 10));
    setValidUntil(fifteenDays.toISOString().slice(0, 10));
    setDiscountType('flat');
    setFlatDiscount('0');
    setDiscountRate(0);
    setTaxRate(0);
    setTerms(DEFAULT_TERMS);
    setNotes('');
    setScopeModules([]);
    setThirdPartyCosts([]);
    setPaymentMilestones(DEFAULT_PAYMENT_MILESTONES);
    setItems([DEFAULT_EMPTY_ITEM]);
  }, []);

  const buildDraftSnapshot = useCallback(() => ({
    activeTab,
    clientId,
    projectId,
    title,
    projectType,
    timeline,
    quotationDate,
    validUntil,
    scopeModules,
    items,
    discountType,
    flatDiscount,
    discountRate,
    taxRate,
    thirdPartyCosts,
    paymentMilestones,
    terms,
    notes,
    savedAt: new Date().toISOString()
  }), [
    activeTab,
    clientId,
    projectId,
    title,
    projectType,
    timeline,
    quotationDate,
    validUntil,
    scopeModules,
    items,
    discountType,
    flatDiscount,
    discountRate,
    taxRate,
    thirdPartyCosts,
    paymentMilestones,
    terms,
    notes
  ]);

  const hasEnteredCreateData = useMemo(() => {
    if (mode !== 'create') return false;
    return Boolean(
      clientId ||
      projectId ||
      title.trim() ||
      projectType.trim() ||
      timeline.trim() ||
      notes.trim() ||
      scopeModules.length > 0 ||
      thirdPartyCosts.length > 0 ||
      items.some((it) => String(it.description || '').trim() || String(it.rate || '').trim())
    );
  }, [mode, clientId, projectId, title, projectType, timeline, notes, scopeModules, thirdPartyCosts, items]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Fetch clients and projects
  useEffect(() => {
    if (isOpen) {
      setLoadingRefs(true);
      Promise.all([
        projectService.getClients().catch(() => ({ data: [] })),
        projectService.getProjects().catch(() => ({ data: [] }))
      ])
        .then(([clientsRes, projectsRes]) => {
          setClients(clientsRes.data || []);
          setProjects(projectsRes.data || []);
        })
        .finally(() => {
          setLoadingRefs(false);
        });
    }
  }, [isOpen]);

  // Initialize or reset form values
  useEffect(() => {
    if (!isOpen) {
      draftReadyRef.current = false;
      return;
    }

    setError('');
    setActiveTab('details');
    setHasRestoredDraft(false);
    setLastSavedAt(null);

    if (quotation && (mode === 'edit' || mode === 'revise')) {
      setClientId(quotation.client_id || '');
      setProjectId(quotation.project_id || '');
      setTitle(quotation.title || '');
      setProjectType(quotation.project_type || 'Mobile Application');
      setTimeline(quotation.timeline || '45 Days');
      setQuotationDate(
        quotation.quotation_date
          ? quotation.quotation_date.slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setInvoiceDate(
        quotation.invoice_date
          ? quotation.invoice_date.slice(0, 10)
          : (quotation.quotation_date
            ? quotation.quotation_date.slice(0, 10)
            : new Date().toISOString().slice(0, 10))
      );

      if (mode === 'revise') {
        const d = new Date();
        d.setDate(d.getDate() + 15);
        setValidUntil(d.toISOString().slice(0, 10));
      } else {
        setValidUntil(quotation.valid_until ? quotation.valid_until.slice(0, 10) : '');
      }

      // Discount
      if (Number(quotation.discount_amount) > 0) {
        setDiscountType('flat');
        setFlatDiscount(String(quotation.discount_amount));
        setDiscountRate(0);
      } else {
        setDiscountType('percent');
        setDiscountRate(Number(quotation.discount_rate) || 0);
        setFlatDiscount('0');
      }

      setTaxRate(Number(quotation.tax_rate) || 0);
      setTerms(quotation.terms_and_conditions || DEFAULT_TERMS);
      setNotes(quotation.notes || '');

      // Scope
      if (quotation.scope_modules && Array.isArray(quotation.scope_modules) && quotation.scope_modules.length > 0) {
        setScopeModules(quotation.scope_modules);
      } else {
        setScopeModules([]);
      }

      // Third party
      if (quotation.third_party_costs && Array.isArray(quotation.third_party_costs) && quotation.third_party_costs.length > 0) {
        setThirdPartyCosts(quotation.third_party_costs);
      } else {
        setThirdPartyCosts(DEFAULT_THIRD_PARTY_COSTS);
      }

      // Milestones
      if (quotation.payment_milestones && Array.isArray(quotation.payment_milestones) && quotation.payment_milestones.length > 0) {
        setPaymentMilestones(quotation.payment_milestones);
      } else {
        setPaymentMilestones(DEFAULT_PAYMENT_MILESTONES);
      }

      // Line items
      if (quotation.items && quotation.items.length > 0) {
        setItems(
          quotation.items.map((it) => ({
            description: it.description || '',
            quantity: Number(it.quantity) || 1,
            rate: it.rate !== undefined ? String(it.rate) : '',
            discount_percent: Number(it.discount_percent) || 0,
            tax_percent: Number(it.tax_percent) || 0
          }))
        );
      } else {
        setItems([DEFAULT_EMPTY_ITEM]);
      }
    } else {
      // Create mode: restore saved local draft if present, otherwise initialize clean defaults
      let restored = false;
      try {
        const rawDraft = localStorage.getItem(CREATE_DRAFT_STORAGE_KEY);
        if (rawDraft) {
          const draft = JSON.parse(rawDraft);
          const clientMatches =
            !defaultClientId || !draft.clientId || String(draft.clientId) === String(defaultClientId);
          if (draft && clientMatches) {
            setActiveTab(draft.activeTab || 'details');
            setClientId(draft.clientId || defaultClientId || '');
            setProjectId(draft.projectId || '');
            setTitle(draft.title || '');
            setProjectType(draft.projectType || '');
            setTimeline(draft.timeline || '');
            setQuotationDate(draft.quotationDate || new Date().toISOString().slice(0, 10));
            setInvoiceDate(draft.quotationDate || new Date().toISOString().slice(0, 10));
            setValidUntil(draft.validUntil || '');
            setDiscountType(draft.discountType || 'flat');
            setFlatDiscount(draft.flatDiscount !== undefined ? String(draft.flatDiscount) : '0');
            setDiscountRate(draft.discountRate !== undefined ? Number(draft.discountRate) : 0);
            setTaxRate(draft.taxRate !== undefined ? Number(draft.taxRate) : 0);
            setTerms(draft.terms !== undefined ? draft.terms : DEFAULT_TERMS);
            setNotes(draft.notes || '');
            setScopeModules(Array.isArray(draft.scopeModules) ? draft.scopeModules : []);
            setThirdPartyCosts(Array.isArray(draft.thirdPartyCosts) ? draft.thirdPartyCosts : []);
            setPaymentMilestones(
              Array.isArray(draft.paymentMilestones) && draft.paymentMilestones.length > 0
                ? draft.paymentMilestones
                : DEFAULT_PAYMENT_MILESTONES
            );
            setItems(
              Array.isArray(draft.items) && draft.items.length > 0 ? draft.items : [DEFAULT_EMPTY_ITEM]
            );
            setHasRestoredDraft(true);
            setLastSavedAt(draft.savedAt || null);
            restored = true;
          }
        }
      } catch (e) {
        console.error('Failed to restore estimate draft:', e);
      }

      if (!restored) {
        resetCreateForm(defaultClientId);
      }
      draftReadyRef.current = true;
    }
  }, [isOpen, quotation, mode, defaultClientId, resetCreateForm]);

  // Auto-save create draft while user is typing so accidental closes never lose entered fields
  useEffect(() => {
    if (!isOpen || mode !== 'create' || !draftReadyRef.current) return;
    if (!hasEnteredCreateData) return;

    try {
      const snapshot = buildDraftSnapshot();
      localStorage.setItem(CREATE_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
      setLastSavedAt(snapshot.savedAt);
    } catch (e) {
      console.error('Failed to auto-save estimate draft:', e);
    }
  }, [isOpen, mode, hasEnteredCreateData, buildDraftSnapshot]);

  // Project & Client selection handlers
  const handleClientChange = (selectedClientId) => {
    setClientId(selectedClientId);
    if (!selectedClientId) {
      setProjectId('');
      return;
    }

    const clientObj = clients.find((c) => String(c.id) === String(selectedClientId));
    const clientProjects = projects.filter((p) => String(p.client_id) === String(selectedClientId));

    // If client has projects, automatically link the latest project and populate scope + sub-project pricing!
    if (clientProjects.length > 0) {
      handleProjectChange(clientProjects[0].id, clientProjects[0]);
      return;
    }

    setProjectId('');

    // Otherwise auto-populate directly from Client & Origin Lead profile
    if (clientObj) {
      const autoTitle = clientObj.service_interest
        ? (clientObj.company_name ? `${clientObj.company_name} — ${clientObj.service_interest}` : clientObj.service_interest)
        : (clientObj.company_name ? `${clientObj.company_name} Software & Web Portal` : `${clientObj.name} Project Proposal`);
      setTitle(autoTitle);

      if (clientObj.service_interest) {
        setProjectType(clientObj.service_interest);
      }

      if (!timeline || timeline.trim() === '') {
        setTimeline('45 Days');
      }

      const leadNotes = clientObj.lead_requirement || clientObj.internal_notes || '';
      if (leadNotes && (!notes || notes.trim() === '')) {
        setNotes(leadNotes);
      }

      if (Number(clientObj.lead_estimated_budget || 0) > 0) {
        setItems([
          {
            description: clientObj.service_interest || autoTitle,
            quantity: 1,
            rate: String(clientObj.lead_estimated_budget),
            discount_percent: 0,
            tax_percent: 0
          }
        ]);
      }
    }
  };

  const selectedProjectObj = useMemo(
    () => projects.find((p) => String(p.id) === String(projectId)) || null,
    [projects, projectId]
  );

  const loadFromSubProjects = (projObj = selectedProjectObj, force = false) => {
    const subs = projObj?.sub_projects || [];
    if (subs.length === 0) return;

    // 1. Populate line items cleanly (each Sub-Project becomes a row in one unified Estimate/Invoice)
    const generatedItems = subs.map((sp) => ({
      description: `${sp.title}${sp.category ? ` (${sp.category})` : ''}`,
      quantity: 1,
      rate: Number(sp.cost || 0) > 0 ? String(sp.cost) : '',
      discount_percent: 0,
      tax_percent: 0
    }));

    if (force || (items.length <= 1 && (!items[0]?.description || !items[0]?.rate))) {
      setItems(generatedItems);
    }

    // 2. Populate scope modules cleanly (each Sub-Project + its modules)
    const generatedScope = subs.map((sp) => ({
      module: sp.title,
      deliverables:
        sp.modules && sp.modules.length > 0
          ? sp.modules.map((m) => m.module_name).join(', ')
          : sp.description || `${sp.category || 'Deliverable'} design, development & deployment.`
    }));

    if (force || scopeModules.length === 0) {
      setScopeModules(generatedScope);
    }

    if (force) {
      toast.success(`Loaded ${subs.length} sub-project(s) into Estimate scope & pricing!`);
    }
  };

  const handleProjectChange = (selectedProjId, explicitProj = null) => {
    setProjectId(selectedProjId);
    if (!selectedProjId) return;

    const proj = explicitProj || projects.find((p) => String(p.id) === String(selectedProjId));
    if (proj) {
      // 1. Auto-set Title
      setTitle(proj.title || '');

      // 2. Auto-set Client
      if (proj.client_id) {
        setClientId(String(proj.client_id));
      }

      // 3. Auto-populate Project Type
      if (proj.project_type) {
        setProjectType(proj.project_type);
      } else if (proj.category) {
        setProjectType(proj.category);
      } else if (proj.title) {
        const t = proj.title.toLowerCase();
        if (t.includes('mobile') || t.includes('app')) {
          setProjectType('Mobile Application');
        } else if (t.includes('erp')) {
          setProjectType('Enterprise ERP');
        } else if (t.includes('web') || t.includes('portal') || t.includes('site')) {
          setProjectType('Web Application & Portal');
        } else {
          setProjectType('Software Application');
        }
      }

      // 4. Auto-calculate Timeline
      if (proj.start_date && proj.deadline) {
        const dStart = new Date(proj.start_date);
        const dEnd = new Date(proj.deadline);
        const diffTime = Math.abs(dEnd - dStart);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays > 0) {
          setTimeline(`${diffDays} Days`);
        }
      } else if (!timeline || timeline.trim() === '') {
        setTimeline('45 Days');
      }

      // 5. Auto-populate Cost Breakdown & Scope from Sub-Projects if available, else fallback to total_cost
      if (Array.isArray(proj.sub_projects) && proj.sub_projects.length > 0) {
        loadFromSubProjects(proj, false);
      } else if (Number(proj.total_cost) > 0) {
        if (items.length <= 1 && (!items[0]?.description || !items[0]?.rate)) {
          setItems([
            {
              description: `${proj.title} - Scope & Development`,
              quantity: 1,
              rate: String(proj.total_cost),
              discount_percent: 0,
              tax_percent: 0
            }
          ]);
        }
      }

      // 6. Auto-fill Notes from project description if available
      if (proj.description && (!notes || notes.trim() === '')) {
        setNotes(proj.description);
      }
    }
  };

  const availableProjects = useMemo(() => {
    if (!clientId) return projects;
    return projects.filter((p) => String(p.client_id) === String(clientId));
  }, [projects, clientId]);

  // Line item handlers
  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { description: '', quantity: 1, rate: '', discount_percent: 0, tax_percent: 0 }
    ]);
  };

  const handleRemoveItem = (index) => {
    if (items.length <= 1) {
      toast.warning('An estimate must contain at least one line item.');
      return;
    }
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleItemChange = (index, field, value) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  // Scope handlers
  const handleAddScope = () => {
    setScopeModules((prev) => [...prev, { module: '', deliverables: '' }]);
  };
  const handleRemoveScope = (idx) => {
    setScopeModules((prev) => prev.filter((_, i) => i !== idx));
  };
  const handleScopeChange = (idx, field, value) => {
    setScopeModules((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  };

  // Third party handlers
  const handleAddThirdParty = () => {
    setThirdPartyCosts((prev) => [...prev, { service: '', billing_basis: 'Yearly', amount: '' }]);
  };
  const handleRemoveThirdParty = (idx) => {
    setThirdPartyCosts((prev) => prev.filter((_, i) => i !== idx));
  };
  const handleThirdPartyChange = (idx, field, value) => {
    setThirdPartyCosts((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  };

  // Milestone handlers
  const handleAddMilestone = () => {
    setPaymentMilestones((prev) => [...prev, { percent: 20, condition: '' }]);
  };
  const handleRemoveMilestone = (idx) => {
    setPaymentMilestones((prev) => prev.filter((_, i) => i !== idx));
  };
  const handleMilestoneChange = (idx, field, value) => {
    setPaymentMilestones((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  };

  // Live Calculations
  const calculations = useMemo(() => {
    let subtotal = 0;

    const rowDetails = items.map((item) => {
      const qty = Number(item.quantity) || 0;
      const rate = Number(item.rate) || 0;
      const disc = Number(item.discount_percent) || 0;
      const tax = Number(item.tax_percent) || 0;

      const base = qty * rate;
      const discAmt = base * (disc / 100);
      const net = base - discAmt;
      const taxAmt = net * (tax / 100);
      const rowTotal = net + taxAmt;

      subtotal += net;

      return { rowTotal: Math.round(rowTotal * 100) / 100 };
    });

    let discountAmount = 0;
    if (discountType === 'flat') {
      discountAmount = Math.round(Number(flatDiscount) * 100) / 100 || 0;
    } else {
      const discRateNum = Number(discountRate) || 0;
      discountAmount = Math.round(subtotal * (discRateNum / 100) * 100) / 100;
    }

    const taxableAmount = Math.max(0, subtotal - discountAmount);
    const taxRateNum = Number(taxRate) || 0;
    const taxAmount = Math.round(taxableAmount * (taxRateNum / 100) * 100) / 100;
    const grandTotal = Math.round((taxableAmount + taxAmount) * 100) / 100;

    return {
      rowDetails,
      subtotal: Math.round(subtotal * 100) / 100,
      discountAmount,
      taxAmount,
      grandTotal
    };
  }, [items, discountType, flatDiscount, discountRate, taxRate]);

  const formatCurrency = (amt) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(amt || 0);
  };

  const buildValidatedPayload = () => {
    setError('');

    if (!clientId) {
      setError('Please select a client for this estimate.');
      setActiveTab('details');
      return null;
    }

    if (!title.trim()) {
      setError('Please provide a project/estimate title.');
      setActiveTab('details');
      return null;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.description.trim()) {
        setError(`Please enter a description for item #${i + 1}.`);
        setActiveTab('pricing');
        return null;
      }
      if (Number(it.rate) <= 0) {
        setError(`Please enter a valid rate greater than zero for item #${i + 1}.`);
        setActiveTab('pricing');
        return null;
      }
    }

    return {
      client_id: clientId,
      project_id: projectId || null,
      title: title.trim(),
      timeline: timeline.trim(),
      project_type: projectType.trim(),
      quotation_date: quotationDate,
      ...(isInvoice ? { invoice_date: invoiceDate || null } : {}),
      valid_until: validUntil || null,
      discount_rate: discountType === 'percent' ? Number(discountRate) || 0 : 0,
      discount_amount: discountType === 'flat' ? Number(flatDiscount) || 0 : calculations.discountAmount,
      tax_rate: Number(taxRate) || 0,
      terms_and_conditions: terms.trim() || null,
      notes: notes.trim() || null,
      scope_modules: scopeModules.filter(s => s.module.trim()),
      third_party_costs: thirdPartyCosts.filter(t => t.service.trim()),
      payment_milestones: paymentMilestones.filter(m => Number(m.percent) > 0),
      items: items.map((it, idx) => ({
        description: it.description.trim(),
        quantity: Number(it.quantity) || 1,
        rate: Number(it.rate) || 0,
        discount_percent: Number(it.discount_percent) || 0,
        tax_percent: Number(it.tax_percent) || 0,
        sort_order: idx
      }))
    };
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(CREATE_DRAFT_STORAGE_KEY);
    } catch (e) {
      console.error('Failed to clear draft:', e);
    }
    setHasRestoredDraft(false);
    setLastSavedAt(null);
    setError('');
    resetCreateForm(defaultClientId);
    toast.info('Saved draft cleared. Started a fresh estimate.');
  };

  const handleSaveAndContinue = async () => {
    if (mode === 'create') {
      try {
        const snapshot = buildDraftSnapshot();
        localStorage.setItem(CREATE_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
        setLastSavedAt(snapshot.savedAt);
        setError('');
        toast.success('Progress saved! You can continue filling the estimate safely.');
      } catch (err) {
        console.error('Error saving local draft:', err);
        toast.error('Could not save draft in browser storage.');
      }
      return;
    }

    if (mode === 'edit' && quotation?.id) {
      const payload = buildValidatedPayload();
      if (!payload) return;

      setSavingContinue(true);
      try {
        await quotationService.updateQuotation(quotation.id, payload);
        setLastSavedAt(new Date().toISOString());
        if (onSuccess) onSuccess();
        toast.success(
          isInvoice
            ? `Invoice ${quotation.invoice_number || quotation.quotation_number} saved! Continue editing.`
            : `Estimate ${quotation.quotation_number} saved! Continue editing.`
        );
      } catch (err) {
        console.error('Error saving document:', err);
        const msg = err.message || 'Failed to save progress.';
        setError(msg);
        toast.error(msg);
      } finally {
        setSavingContinue(false);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = buildValidatedPayload();
    if (!payload) return;

    setLoading(true);

    try {
      if (mode === 'revise') {
        await quotationService.reviseQuotation(quotation.id, payload);
        toast.success(`Revised Estimate (v${Number(quotation.version || 1) + 1}) created successfully!`);
      } else if (mode === 'edit') {
        await quotationService.updateQuotation(quotation.id, payload);
        toast.success(
          isInvoice
            ? `Invoice ${quotation.invoice_number || quotation.quotation_number} updated successfully!`
            : `Estimate ${quotation.quotation_number} updated successfully!`
        );
      } else {
        const created = await quotationService.createQuotation(payload);
        try {
          localStorage.removeItem(CREATE_DRAFT_STORAGE_KEY);
        } catch (err) {
          console.error('Failed to remove saved draft:', err);
        }
        setHasRestoredDraft(false);
        setLastSavedAt(null);
        toast.success(`Estimate ${created.data?.quotation_number || ''} generated successfully!`);
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error('Error saving quotation:', err);
      const msg = err.message || 'Failed to save estimate.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={() => {
        if (mode === 'create' && hasEnteredCreateData) return;
        onClose();
      }}
    >
      <div 
        className="relative w-full max-w-5xl bg-white rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden my-auto max-h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="erp-modal-header flex items-center justify-between px-6 py-4 border-b border-[#DFEAF2] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0077B6] to-[#5FC8D6] text-white flex items-center justify-center shadow-sm shadow-[#0077B6]/25 flex-shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#19324D] tracking-tight m-0">
                {mode === 'revise'
                  ? `Revise Estimate #${quotation?.quotation_number} (Create v${Number(quotation?.version || 1) + 1})`
                  : isInvoice
                  ? `Edit Invoice #${quotation?.invoice_number || quotation?.quotation_number}`
                  : mode === 'edit'
                  ? `Edit Estimate #${quotation?.quotation_number} (v${quotation?.version || 1})`
                  : 'New Commercial Estimate (HE26001)'}
              </h3>
              <p className="text-xs text-[#71869B] mt-0.5">
                {mode === 'revise'
                  ? 'Revisions allow updating rates and scope while archiving prior proposals in the audit ledger.'
                  : isInvoice
                  ? 'Update invoice date, due date, line items, discounts, GST/tax, and billing details.'
                  : 'Customize deliverables, line items, third-party costs, discounts, and payment terms.'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#71869B] hover:text-[#19324D] hover:bg-[#EAF3FB] transition cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 border-b border-slate-200 bg-slate-50/70 overflow-x-auto text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`py-3 px-3.5 font-bold border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'details'
                ? 'border-[#0077B6] text-[#0077B6] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>1. General & Timeline</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scope')}
            className={`py-3 px-3.5 font-bold border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'scope'
                ? 'border-[#0077B6] text-[#0077B6] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>2. Scope of Work ({scopeModules.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className={`py-3 px-3.5 font-bold border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'pricing'
                ? 'border-[#0077B6] text-[#0077B6] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>3. Cost Breakdown ({items.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('thirdparty')}
            className={`py-3 px-3.5 font-bold border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'thirdparty'
                ? 'border-[#0077B6] text-[#0077B6] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Server className="w-4 h-4" />
            <span>4. Third Party Costs</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`py-3 px-3.5 font-bold border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'terms'
                ? 'border-[#0077B6] text-[#0077B6] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>5. Milestones & Terms</span>
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1 bg-white">
          {mode === 'create' && hasRestoredDraft && (
            <div className="p-3 rounded-lg bg-[#EAF3FB] border border-[#0077B6]/25 text-xs text-[#19324D] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Save className="w-4 h-4 text-[#0077B6] shrink-0" />
                <span>
                  Unsaved estimate draft restored
                  {lastSavedAt ? ` (${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}.
                  You can continue right where you left off.
                </span>
              </div>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-red-50 text-[#0077B6] hover:text-red-600 border border-[#DFEAF2] font-semibold text-[11px] transition cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Start Fresh</span>
              </button>
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600 font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* TAB 1: GENERAL & TIMELINE */}
          {activeTab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Client */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#0077B6]" />
                    <span>Client / Account <span className="text-red-500 font-bold">*</span></span>
                  </label>
                  {loadingRefs ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0077B6]" />
                      <span>Loading clients...</span>
                    </div>
                  ) : (
                    <>
                      <select
                        required
                        disabled={isInvoice}
                        value={clientId}
                        onChange={(e) => handleClientChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white text-slate-900 text-sm rounded-lg border border-slate-300 focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/20 outline-none cursor-pointer disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                      >
                        <option value="">-- Select Client --</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.company_name ? `(${c.company_name})` : ''} - {c.phone}
                          </option>
                        ))}
                      </select>
                      {isInvoice && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Client account is locked on issued tax invoices.
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Linked Project */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
                    <span>Link to Project (Optional)</span>
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => handleProjectChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white text-slate-900 text-sm rounded-lg border border-slate-300 focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/20 outline-none cursor-pointer"
                  >
                    <option value="">-- No linked project / New Proposal --</option>
                    {availableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.client_company || p.client_name})
                      </option>
                    ))}
                  </select>
                  {(selectedProjectObj?.sub_projects || []).length > 0 && (
                    <p className="text-[11px] font-semibold text-[#0077B6] mt-1">
                      Includes {selectedProjectObj.sub_projects.length} Sub-Project(s) — auto-loaded into Scope &amp; single unified Pricing.
                    </p>
                  )}
                </div>
              </div>

              {clientId && (() => {
                const cObj = clients.find((c) => String(c.id) === String(clientId));
                if (!cObj) return null;
                return (
                  <div className="px-3.5 py-2 rounded-lg bg-[#F4F8FC] border border-[#DFEAF2] text-[11px] text-[#71869B] flex items-center justify-between gap-2 flex-wrap">
                    <span>
                      Billing Profile: <strong className="text-[#19324D]">{cObj.company_name || cObj.name}</strong>
                      {cObj.phone ? ` • ${cObj.phone}` : ''}
                      {cObj.email ? ` • ${cObj.email}` : ''}
                    </span>
                    {cObj.billing_address && (
                      <span className="truncate max-w-xs">{cObj.billing_address}</span>
                    )}
                  </div>
                );
              })()}

              {/* Title & Project Type */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Project / Proposal Title <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white text-slate-900 text-sm rounded-lg border border-slate-300 focus:border-[#0077B6] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Project Type
                  </label>
                  <input
                    type="text"
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white text-slate-900 text-sm rounded-lg border border-slate-300 focus:border-[#0077B6] outline-none"
                  />
                </div>
              </div>

              {/* Timeline, Date, Validity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Timeline (Duration) <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={timeline}
                    onChange={(e) => setTimeline(e.target.value)}
                    className="w-full px-3 py-2 bg-white text-slate-900 text-xs rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isInvoice ? 'Invoice Date' : 'Estimate Date'} <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={isInvoice ? invoiceDate : quotationDate}
                    onChange={(e) => (isInvoice ? setInvoiceDate(e.target.value) : setQuotationDate(e.target.value))}
                    className="w-full px-3 py-2 bg-white text-slate-900 text-xs rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isInvoice ? 'Due Date' : 'Valid Until'} <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full px-3 py-2 bg-white text-slate-900 text-xs rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SCOPE OF WORK */}
          {activeTab === 'scope' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Scope Deliverables & Included Modules</h4>
                  <p className="text-xs text-slate-500">Defines the functional modules included in the official Estimate scope.</p>
                </div>
                <div className="flex items-center gap-2">
                  {(selectedProjectObj?.sub_projects || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => loadFromSubProjects(selectedProjectObj, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0077B6] bg-[#EAF3FB] hover:bg-[#dcebfa] border border-[#0077B6]/30 rounded shadow-xs cursor-pointer whitespace-nowrap"
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>Load {selectedProjectObj.sub_projects.length} Sub-Project(s)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAddScope}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#0077B6] hover:bg-[#005f92] rounded shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Module</span>
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-xs">
                  <thead className="bg-[#0077B6] text-white text-[11px] font-bold uppercase tracking-wide">
                    <tr>
                      <th className="py-2.5 px-3 w-1/3">Included Module</th>
                      <th className="py-2.5 px-3">Key Deliverables</th>
                      <th className="py-2.5 px-2 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {scopeModules.map((sm, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2.5 align-top">
                          <input
                            type="text"
                            required
                            value={sm.module}
                            onChange={(e) => handleScopeChange(idx, 'module', e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                          />
                        </td>
                        <td className="p-2.5 align-top">
                          <textarea
                            rows={2}
                            required
                            value={sm.deliverables}
                            onChange={(e) => handleScopeChange(idx, 'deliverables', e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs text-slate-700 rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                          />
                        </td>
                        <td className="p-2.5 text-center align-middle">
                          <button
                            type="button"
                            onClick={() => handleRemoveScope(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            title="Remove Module"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: COST BREAKDOWN */}
          {activeTab === 'pricing' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Cost Breakdown & Negotiation Pricing</h4>
                  <p className="text-xs text-slate-500">Edit line items, rates, and one-time discount to reach client agreed price.</p>
                </div>
                <div className="flex items-center gap-2">
                  {(selectedProjectObj?.sub_projects || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => loadFromSubProjects(selectedProjectObj, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0077B6] bg-[#EAF3FB] hover:bg-[#dcebfa] border border-[#0077B6]/30 rounded shadow-xs cursor-pointer whitespace-nowrap"
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>Import Sub-Projects ({selectedProjectObj.sub_projects.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#0077B6] hover:bg-[#005f92] rounded shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Line Item</span>
                  </button>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0077B6] text-white text-[11px] font-bold uppercase tracking-wide">
                    <tr>
                      <th className="py-2.5 px-3 w-8 text-center">Sr.</th>
                      <th className="py-2.5 px-3 min-w-[240px]">Description *</th>
                      <th className="py-2.5 px-3 w-16 text-center">Qty</th>
                      <th className="py-2.5 px-3 w-28 text-right">Base Amount (₹) *</th>
                      <th className="py-2.5 px-3 w-28 text-right">Total (₹)</th>
                      <th className="py-2.5 px-2 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {items.map((item, index) => {
                      const qty = Number(item.quantity) || 1;
                      const rate = Number(item.rate) || 0;
                      const rowTotal = qty * rate;

                      return (
                        <tr key={index} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                            {index + 1}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              required
                              value={item.description}
                              onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs bg-white text-slate-900 rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min="1"
                              required
                              value={item.quantity}
                              onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs text-center bg-white text-slate-900 rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              value={item.rate}
                              onChange={(e) => handleItemChange(index, 'rate', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs text-right bg-white text-slate-900 rounded border border-slate-300 focus:border-[#0077B6] outline-none font-mono font-semibold"
                            />
                          </td>
                          <td className="py-2 px-3 text-right font-bold font-mono text-slate-900">
                            {formatCurrency(rowTotal)}
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(index)}
                              disabled={items.length <= 1}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Discount Controls & Calculation Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* Left: Discount Selection */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Negotiation / One-Time Discount
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="discountType"
                        checked={discountType === 'flat'}
                        onChange={() => setDiscountType('flat')}
                        className="text-[#0077B6] focus:ring-[#0077B6]"
                      />
                      <span className="font-semibold text-slate-800">Flat Amount (₹)</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="discountType"
                        checked={discountType === 'percent'}
                        onChange={() => setDiscountType('percent')}
                        className="text-[#0077B6] focus:ring-[#0077B6]"
                      />
                      <span className="font-semibold text-slate-800">Percentage (%)</span>
                    </label>
                  </div>

                  {discountType === 'flat' ? (
                    <div>
                      <label className="block text-[11px] text-slate-600 font-medium mb-1">
                        Enter Discount Amount in ₹ (e.g. 30000 or 20000)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={flatDiscount}
                        onChange={(e) => setFlatDiscount(e.target.value)}
                        className="w-full px-3 py-2 bg-white text-slate-900 text-sm rounded border border-slate-300 font-mono font-bold focus:border-[#0077B6] outline-none"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] text-slate-600 font-medium mb-1">
                        Enter Discount Percentage % (e.g. 10)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={discountRate}
                        onChange={(e) => setDiscountRate(e.target.value)}
                        className="w-full px-3 py-2 bg-white text-slate-900 text-sm rounded border border-slate-300 font-mono font-bold focus:border-[#0077B6] outline-none"
                      />
                    </div>
                  )}

                  <div className="pt-1">
                    <label className="block text-[11px] text-slate-600 font-medium mb-1">
                      GST / Tax Rate % (0% if exempt / not included in initial estimate)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                      className="w-full px-3 py-2 bg-white text-slate-900 text-sm rounded border border-slate-300 font-mono focus:border-[#0077B6] outline-none"
                    />
                  </div>
                </div>

                {/* Right: Summary Card */}
                <div className="bg-[#F8FAFD] border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
                  <div className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b border-slate-200 pb-2">
                    Commercial Proposal Summary
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-semibold text-slate-900 font-mono text-sm">
                      {formatCurrency(calculations.subtotal)}
                    </span>
                  </div>

                  {calculations.discountAmount > 0 && (
                    <div className="flex items-center justify-between text-emerald-600 font-medium">
                      <span>One-Time Discount:</span>
                      <span className="font-mono font-bold">
                        - {formatCurrency(calculations.discountAmount)}
                      </span>
                    </div>
                  )}

                  {calculations.taxAmount > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>GST / Tax ({taxRate}%):</span>
                      <span className="font-mono font-semibold text-slate-900">
                        + {formatCurrency(calculations.taxAmount)}
                      </span>
                    </div>
                  )}

                  <div className="pt-3 border-t-2 border-[#0077B6] bg-[#E0F2FE] p-3 rounded flex items-center justify-between font-extrabold text-[#0077B6]">
                    <span className="text-xs uppercase tracking-wider">GRAND TOTAL:</span>
                    <span className="text-lg font-mono">{formatCurrency(calculations.grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: THIRD PARTY COSTS */}
          {activeTab === 'thirdparty' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Third Party Services & Costs</h4>
                  <p className="text-xs text-slate-500">Domain, Hosting, SMS gateway, Google Maps, and maintenance subscriptions.</p>
                </div>
                <button
                  type="button"
                  onClick={handleAddThirdParty}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#0077B6] hover:bg-[#005f92] rounded shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Service</span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-xs">
                  <thead className="bg-[#0077B6] text-white text-[11px] font-bold uppercase tracking-wide">
                    <tr>
                      <th className="py-2.5 px-3">Service</th>
                      <th className="py-2.5 px-3 w-40">Billing Basis</th>
                      <th className="py-2.5 px-3 w-40 text-right">Amount (₹ or Basis)</th>
                      <th className="py-2.5 px-2 w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {thirdPartyCosts.map((tp, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2.5">
                          <input
                            type="text"
                            required
                            value={tp.service}
                            onChange={(e) => handleThirdPartyChange(idx, 'service', e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs text-slate-900 font-semibold rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            required
                            value={tp.billing_basis}
                            onChange={(e) => handleThirdPartyChange(idx, 'billing_basis', e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs text-slate-700 rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            required
                            value={tp.amount}
                            onChange={(e) => handleThirdPartyChange(idx, 'amount', e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs text-right font-mono text-slate-900 font-semibold rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                          />
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveThirdParty(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: MILESTONES & TERMS */}
          {activeTab === 'terms' && (
            <div className="space-y-4">
              {/* Payment Milestones */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Payment Milestones Schedule</h4>
                    <p className="text-xs text-slate-500">e.g. 40% Kick-off, 40% UAT Build, 20% Handover.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddMilestone}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#0077B6] hover:bg-[#005f92] rounded shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Milestone</span>
                  </button>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full min-w-[480px] text-left text-xs">
                    <thead className="bg-[#0077B6] text-white text-[11px] font-bold uppercase tracking-wide">
                      <tr>
                        <th className="py-2.5 px-3 w-28 text-center">Percent (%)</th>
                        <th className="py-2.5 px-3">Condition / Milestone Stage</th>
                        <th className="py-2.5 px-2 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {paymentMilestones.map((m, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="p-2.5">
                            <input
                              type="number"
                              min="1"
                              max="100"
                              required
                              value={m.percent}
                              onChange={(e) => handleMilestoneChange(idx, 'percent', e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs text-center font-bold text-slate-900 rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              required
                              value={m.condition}
                              onChange={(e) => handleMilestoneChange(idx, 'condition', e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs text-slate-800 rounded border border-slate-300 focus:border-[#0077B6] outline-none"
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveMilestone(idx)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Key Terms Textarea */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Official Terms & Warranty Conditions
                </label>
                <textarea
                  rows={4}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white text-slate-800 text-xs rounded-lg border border-slate-300 focus:border-[#0077B6] outline-none leading-relaxed"
                />
              </div>

              {/* Internal Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Internal Negotiation Remarks / History Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 bg-white text-slate-800 text-xs rounded-lg border border-slate-300 focus:border-[#0077B6] outline-none"
                />
              </div>
            </div>
          )}

          {/* Modal Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4 shrink-0">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="text-xs text-slate-500 font-medium">
                Grand Total: <strong className="text-[#0077B6] font-mono text-sm">{formatCurrency(calculations.grandTotal)}</strong>
              </div>
              {lastSavedAt && (
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                  Saved at {new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={loading || savingContinue}
                className="px-4 py-2.5 bg-white hover:bg-[#F4F8FC] border border-[#DFEAF2] text-[#71869B] hover:text-[#19324D] font-semibold text-xs sm:text-sm rounded-lg shadow-xs transition cursor-pointer"
              >
                Cancel
              </button>
              {(mode === 'create' || mode === 'edit') && (
                <button
                  type="button"
                  onClick={handleSaveAndContinue}
                  disabled={loading || savingContinue}
                  className="px-4 py-2.5 bg-[#EAF3FB] hover:bg-[#d8ebfa] border border-[#0077B6]/30 text-[#0077B6] font-bold text-xs sm:text-sm rounded-lg shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {savingContinue ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save &amp; Continue</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="submit"
                disabled={loading || savingContinue}
                className="px-6 py-2.5 bg-gradient-to-r from-[#0077B6] to-[#4689C8] hover:from-[#005f92] hover:to-[#3475B2] text-white font-bold text-xs sm:text-sm rounded-lg shadow-md shadow-[#0077B6]/25 transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>{isInvoice ? 'Saving Invoice...' : 'Saving Estimate...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {mode === 'revise'
                        ? `Save Revised Estimate (v${Number(quotation?.version || 1) + 1})`
                        : isInvoice
                        ? 'Update Invoice'
                        : mode === 'edit'
                        ? 'Update Estimate'
                        : 'Save & Issue Estimate'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
