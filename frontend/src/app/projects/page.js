'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'react-toastify';
import AppLayout from '@/components/AppLayout';
import TableActionMenu from '@/components/TableActionMenu';
import projectService from '@/services/projectService';
import { useAuth } from '@/context/AuthContext';
import {
  FolderKanban,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  TrendingUp,
  Edit,
  Trash2,
  Eye,
  X,
  UserCheck,
  Tag,
  Layers
} from 'lucide-react';
import { 
  ProjectModal, 
  ConfirmDeleteModal,
  BottomSheetModal,
  SheetSection,
  SheetField
} from '@/components/modals';

const STATUS_OPTIONS = [
  'All',
  'Planning',
  'In Progress',
  'Testing & Review',
  'Completed',
  'On Hold',
  'Cancelled'
];

function ProjectsContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get('search') || '';
  const initialClientId = searchParams.get('client_id') || '';

  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase().includes('admin');

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedClientId, setSelectedClientId] = useState(initialClientId);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals state
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Mobile/Tablet Bottom-Sheet Detail State
  const [detailProject, setDetailProject] = useState(null);

  // Fetch Projects from backend
  const fetchProjects = async (isManual = false) => {
    try {
      setLoading(true);
      setError('');
      const res = await projectService.getProjects();
      setProjects(res.data || []);
      if (isManual) {
        toast.success('Projects ledger refreshed!');
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
      const msg = err.message || 'Could not fetch projects list. Check server connectivity.';
      setError(msg);
      if (isManual) toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects(false);
  }, []);

  // Delete Action
  const confirmDeleteProject = async () => {
    if (!projectToDelete) return;
    try {
      setDeleting(true);
      await projectService.deleteProject(projectToDelete.id);
      toast.success(`Project "${projectToDelete.title}" deleted.`);
      setIsDeleteModalOpen(false);
      setProjectToDelete(null);
      fetchProjects(false);
    } catch (err) {
      console.error('Error deleting project:', err);
      toast.error(err.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const clientOptions = useMemo(() => {
    const map = new Map();
    for (const p of projects) {
      if (p.client_id) {
        map.set(String(p.client_id), p.client_company ? `${p.client_company} (${p.client_name})` : p.client_name);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [projects]);

  const categoryOptions = useMemo(() => {
    const cats = new Set(projects.map((p) => p.category).filter(Boolean));
    return ['All', ...Array.from(cats)];
  }, [projects]);

  // Filtered Projects
  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      if (selectedStatus !== 'All') {
        if (selectedStatus === 'Planning') {
          if (project.status !== 'Planning' && project.status !== 'Not Started') return false;
        } else if (project.status !== selectedStatus) {
          return false;
        }
      }

      if (selectedCategory !== 'All' && project.category !== selectedCategory) {
        return false;
      }

      if (selectedClientId && String(project.client_id) !== String(selectedClientId)) {
        return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const titleMatch = project.title?.toLowerCase().includes(query);
        const catMatch = project.category?.toLowerCase().includes(query);
        const clientMatch = project.client_name?.toLowerCase().includes(query);
        const companyMatch = project.client_company?.toLowerCase().includes(query);
        const leadMatch = project.lead_name?.toLowerCase().includes(query);
        const leadNumMatch = String(project.lead_number || '').includes(query);
        const clientNumMatch = String(project.client_number || '').includes(query);
        const moduleMatch = (project.modules || []).some(
          (m) => m.module_name?.toLowerCase().includes(query) || m.category?.toLowerCase().includes(query)
        );

        if (!titleMatch && !catMatch && !clientMatch && !companyMatch && !leadMatch && !leadNumMatch && !clientNumMatch && !moduleMatch) {
          return false;
        }
      }

      return true;
    });
  }, [projects, selectedStatus, selectedCategory, selectedClientId, searchQuery]);

  // Pagination calculation
  const totalEntries = filteredProjects.length;
  const totalPages = Math.ceil(totalEntries / pageSize) || 1;
  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProjects.slice(start, start + pageSize);
  }, [filteredProjects, currentPage, pageSize]);

  const formatCurrency = (amt) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amt || 0);
  };

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  // Aggregate metrics
  const activeCount = projects.filter(p => p.status === 'In Progress').length;
  const testingCount = projects.filter(p => p.status === 'Testing & Review').length;
  const completedCount = projects.filter(p => p.status === 'Completed').length;
  const deliveryRate = projects.length > 0 ? Math.round((completedCount / projects.length) * 100) : 0;

  return (
    <AppLayout title="Projects & Client Contracts">
      <div className="container-fluid px-0 sm:px-2">
        {/* MASTER CONTAINER CARD */}
        <div className="card shadow-sm mb-4 mainCard bg-white border border-[#DFEAF2] rounded-xl overflow-hidden">
          {/* Card Header */}
          <div className="card-header px-4 sm:px-6 py-4 bg-white border-b border-[#DFEAF2] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#19324D] tracking-tight m-0 flex items-center gap-2">
                <FolderKanban className="w-6 h-6 text-[#4689C8]" />
                <span>Projects & Client Contracts</span>
              </h2>
              <p className="text-xs text-[#71869B] mt-0.5">
                Manage client project deliverables, milestone contracts, execution timeline, and technical completion.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setEditingProject(null);
                  setIsProjectModalOpen(true);
                }}
                className="btn btn-sm inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0077B6] hover:bg-[#005f92] rounded shadow-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create New Project</span>
              </button>

              <button
                onClick={() => fetchProjects(true)}
                disabled={loading}
                className="btn btn-sm inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#19324D] bg-white hover:bg-[#EAF3FB] border border-[#DFEAF2] rounded shadow-xs transition cursor-pointer disabled:opacity-50"
                title="Refresh projects"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#0077B6]' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>

          {/* Card Body */}
          <div className="card-body p-4 sm:p-6 space-y-6">
            {/* KPI Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {/* 1. Active In Progress */}
              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      Active Projects
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#0077B6] tracking-tight tabular-nums mt-1">
                      {activeCount}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#EAF3FB] border border-[#0077B6]/20 text-[#0077B6] flex items-center justify-center shadow-xs shrink-0">
                    <Clock className="w-5 h-5 text-[#0077B6]" />
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center justify-between text-xs text-[#71869B]">
                  <span>Status:</span>
                  <span className="font-bold text-[#0077B6]">In Progress</span>
                </div>
              </div>

              {/* 2. Completed Contracts */}
              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      Completed Deals
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#20A36B] tracking-tight tabular-nums mt-1">
                      {completedCount}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#EAF8F1] border border-[#20A36B]/20 text-[#20A36B] flex items-center justify-center shadow-xs shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-[#20A36B]" />
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center justify-between text-xs text-[#71869B]">
                  <span>Lifecycle:</span>
                  <span className="font-bold text-[#20A36B]">Delivered &amp; Closed</span>
                </div>
              </div>

              {/* 3. Testing & Review */}
              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      Testing &amp; Review
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#19324D] tracking-tight tabular-nums mt-1">
                      {testingCount}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#F4F8FC] border border-[#DFEAF2] text-[#19324D] flex items-center justify-center shadow-xs shrink-0">
                    <Search className="w-5 h-5 text-[#19324D]" />
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center justify-between text-xs text-[#71869B]">
                  <span>Lifecycle:</span>
                  <span className="font-bold text-[#19324D]">QA &amp; Client Review</span>
                </div>
              </div>

              {/* 4. Delivery Success Rate */}
              <div className="bg-white border border-[#DFEAF2] rounded-xl p-5 erp-stat-card flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#71869B]">
                      Delivery Success Rate
                    </span>
                    <div className="text-2xl sm:text-3xl font-extrabold text-[#20A36B] tracking-tight tabular-nums mt-1">
                      {deliveryRate}%
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#EAF8F1] border border-[#20A36B]/20 text-[#20A36B] flex items-center justify-center shadow-xs shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-[#20A36B]" />
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[#DFEAF2] flex items-center justify-between text-xs text-[#71869B]">
                  <span>Performance:</span>
                  <span className="font-bold text-[#20A36B]">
                    {completedCount} of {projects.length} Completed
                  </span>
                </div>
              </div>
            </div>

            {/* Error Notice */}
            {error && (
              <div className="p-4 rounded-lg bg-[#FDF2F2] border border-[#F5365C]/30 flex items-center justify-between text-[#F5365C] text-xs">
                <span>{error}</span>
                <button onClick={() => fetchProjects(false)} className="font-bold underline cursor-pointer">
                  Retry
                </button>
              </div>
            )}

            {/* DataTables Controls & Status Filter */}
            <div className="space-y-3 pt-2">
              {/* Status Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <span className="text-[#71869B] font-bold uppercase tracking-wider text-[10px] mr-1 shrink-0">
                  Status:
                </span>
                {STATUS_OPTIONS.map((st) => (
                  <button
                    key={st}
                    onClick={() => {
                      setSelectedStatus(st);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0 ${
                      selectedStatus === st
                        ? 'bg-[#4689C8] text-white shadow-2xs'
                        : 'bg-white text-[#71869B] border border-[#DFEAF2] hover:bg-[#EAF3FB] hover:text-[#19324D]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {/* DataTables Toolbar: Show Entries & Search */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-t border-b border-[#DFEAF2] py-3">
                {/* Show Entries */}
                <div className="flex items-center gap-2 text-xs text-[#19324D] font-semibold shrink-0 whitespace-nowrap">
                  <span>Show</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1 bg-white border border-[#DFEAF2] rounded-md text-xs font-bold text-[#19324D] focus:outline-none focus:border-[#4689C8] focus:ring-2 focus:ring-[#5FC8D6]/20 cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                  <span>entries</span>
                </div>

                {/* Search Box + Client & Category Filters */}
                <div className="flex items-center gap-2 w-full lg:w-auto flex-wrap sm:flex-nowrap shrink-0">
                  <select
                    value={selectedClientId}
                    onChange={(e) => {
                      setSelectedClientId(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs bg-white border border-[#DFEAF2] rounded-lg text-[#19324D] font-semibold outline-none cursor-pointer max-w-[180px] shrink-0 whitespace-nowrap"
                    title="Filter by Client"
                  >
                    <option value="">All Clients</option>
                    {clientOptions.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>

                  <select
                    value={selectedCategory}
                    onChange={(e) => {
                      setSelectedCategory(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs bg-white border border-[#DFEAF2] rounded-lg text-[#19324D] font-semibold outline-none cursor-pointer shrink-0 whitespace-nowrap"
                    title="Filter by Category"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>{cat === 'All' ? 'All Categories' : cat}</option>
                    ))}
                  </select>

                  <div className="relative flex-1 sm:flex-initial shrink-0">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Search project, module, client..."
                      className="w-full sm:w-52 lg:w-56 px-3 pr-7 py-1.5 text-xs bg-white border border-[#DFEAF2] rounded-lg text-[#19324D] placeholder-[#71869B] focus:outline-none focus:border-[#4689C8] focus:ring-2 focus:ring-[#5FC8D6]/20 transition"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => {
                          setSearchQuery('');
                          setCurrentPage(1);
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#71869B] hover:text-[#19324D]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* MOBILE / TABLET CARD VIEW (< lg) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 lg:hidden">
                {loading && projects.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-[#71869B]">
                    <Loader2 className="w-6 h-6 animate-spin text-[#4689C8] mx-auto mb-2" />
                    <span className="text-xs font-semibold">Loading projects ledger...</span>
                  </div>
                ) : paginatedProjects.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-[#71869B] border border-dashed border-[#DFEAF2] rounded-xl">
                    <FolderKanban className="w-8 h-8 mx-auto text-[#71869B]/40 mb-2" />
                    <p className="text-xs font-semibold text-[#19324D]">No projects found</p>
                  </div>
                ) : (
                  paginatedProjects.map((project) => (
                    <div
                      key={project.id}
                      className="bg-white border border-[#DFEAF2] rounded-xl p-4 shadow-sm flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#19324D] truncate">
                            {project.title}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {project.category && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#EAF3FB] text-[#0077B6] border border-[#0077B6]/20">
                                {project.category}
                              </span>
                            )}
                            {(project.sub_project_count || 0) > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#E8F8FA] text-[#0077B6] border border-[#91DCE5]">
                                <Layers className="w-2.5 h-2.5" />
                                <span>{project.sub_project_count} Sub-Projects · {project.module_count || 0} Modules</span>
                              </span>
                            ) : (project.module_count || 0) > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#E8F8FA] text-[#39AFC0] border border-[#91DCE5]">
                                <Layers className="w-2.5 h-2.5" />
                                <span>{project.completed_module_count || 0}/{project.module_count} Modules</span>
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-[#71869B] flex items-center gap-1 mt-1 truncate">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {project.client_company ? `${project.client_company} (${project.client_name})` : project.client_name}
                            </span>
                          </div>
                        </div>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                          project.status === 'Completed'
                            ? 'bg-[#EAF8F1] text-[#20A36B] border border-[#20A36B]/30'
                            : project.status === 'In Progress'
                            ? 'bg-[#E8F8FA] text-[#39AFC0] border border-[#91DCE5]'
                            : project.status === 'On Hold'
                            ? 'bg-amber-50 text-amber-700 border border-amber-300'
                            : project.status === 'Cancelled'
                            ? 'bg-[#FDF2F2] text-[#F5365C] border border-[#F5365C]/30'
                            : 'bg-[#F4F8FC] text-[#71869B] border border-[#DFEAF2]'
                        }`}>
                          {project.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#DFEAF2]">
                        <div className="flex items-center gap-1 text-[11px] text-[#71869B]">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatDate(project.deadline || project.start_date)}</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProject(project);
                              setIsProjectModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-[#4689C8] bg-[#F4F8FC] border border-[#DFEAF2] cursor-pointer"
                            title="Edit Project"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailProject(project)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-[#4689C8] bg-[#EAF3FB] border border-[#78A9D7]/40 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Projects Table (Desktop >= lg) */}
              <div className="hidden lg:block w-full overflow-x-auto border border-[#DFEAF2] rounded-lg shadow-xs bg-white">
                <table className="table table-hover table-striped table-bordered w-full min-w-[880px] text-xs text-left">
                  <thead className="thead-light bg-[#EAF3FB] text-[#19324D] text-[11px] font-bold uppercase tracking-wider border-b border-[#DFEAF2]">
                    <tr>
                      <th className="py-3 px-3.5 border-r border-[#DFEAF2] min-w-[220px]">Project &amp; Client</th>
                      <th className="py-3 px-3.5 border-r border-[#DFEAF2] min-w-[130px] text-center whitespace-nowrap">Lifecycle Status</th>
                      <th className="py-3 px-3.5 border-r border-[#DFEAF2] min-w-[200px]">Deliverables &amp; Scope</th>
                      <th className="py-3 px-3.5 border-r border-[#DFEAF2] min-w-[150px] whitespace-nowrap">Timeline</th>
                      <th className="py-3 px-3.5 w-20 text-center whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFEAF2]">
                    {loading && projects.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="py-12 text-center text-[#71869B]">
                          <Loader2 className="w-6 h-6 animate-spin text-[#4689C8] mx-auto mb-2" />
                          <span className="text-xs font-semibold">Loading projects ledger...</span>
                        </td>
                      </tr>
                    ) : paginatedProjects.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="py-12 text-center text-[#71869B]">
                          <FolderKanban className="w-8 h-8 mx-auto text-[#71869B]/40 mb-2" />
                          <p className="text-xs font-semibold text-[#19324D]">No projects found matching criteria</p>
                          <p className="text-[11px] text-[#71869B] mt-0.5">
                            {searchQuery || selectedStatus !== 'All'
                              ? 'Try resetting the search or status filter.'
                              : 'Click "+ Create New Project" to initiate a client contract.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      paginatedProjects.map((project, idx) => {
                        return (
                          <tr
                            key={project.id}
                            className={`transition-colors duration-150 ${
                              idx % 2 === 1 ? 'bg-[#F8FAFD]' : 'bg-white'
                            } hover:bg-[#EAF3FB]`}
                          >
                            {/* 1. Project & Client (with Category, Modules, Origin Lead & Client badges) */}
                            <td className="py-3 px-3.5 border-r border-[#DFEAF2]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Link
                                  href={`/projects/view?id=${project.id}`}
                                  className="font-bold text-[#19324D] hover:text-[#4689C8] hover:underline text-xs"
                                  title="View Project Details & Reports"
                                >
                                  {project.title}
                                </Link>
                                {project.category && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#EAF3FB] text-[#0077B6] border border-[#0077B6]/20">
                                    {project.category}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                <Link
                                  href={`/clients/view?id=${project.client_id}`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#EAF8F1] text-[#20A36B] hover:bg-[#d5f2df] border border-[#20A36B]/30 transition"
                                  title="Open Client 360° Portfolio"
                                >
                                  <UserCheck className="w-2.5 h-2.5" />
                                  <span>Client {project.client_number || 'Linked'}</span>
                                </Link>

                                {project.converted_from_lead_id && (
                                  <Link
                                    href={`/leads/view?id=${project.converted_from_lead_id}`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#EAF3FB] text-[#4689C8] hover:bg-[#4689C8] hover:text-white border border-[#78A9D7]/40 transition"
                                    title="View Original Lead Pipeline"
                                  >
                                    <Tag className="w-2.5 h-2.5" />
                                    <span>Lead {project.lead_number}</span>
                                  </Link>
                                )}
                              </div>

                              <div className="text-[11px] text-[#71869B] flex items-center gap-1 mt-1">
                                <Building2 className="w-3.5 h-3.5 text-[#71869B] shrink-0" />
                                <span className="truncate">
                                  {project.client_company ? `${project.client_company} (${project.client_name})` : project.client_name}
                                </span>
                              </div>
                            </td>

                            {/* 2. Status Badge */}
                            <td className="py-3 px-3.5 border-r border-[#DFEAF2] text-center">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                project.status === 'Completed'
                                  ? 'bg-[#EAF8F1] text-[#20A36B] border border-[#20A36B]/30'
                                  : project.status === 'In Progress'
                                  ? 'bg-[#E8F8FA] text-[#39AFC0] border border-[#91DCE5]'
                                  : project.status === 'On Hold'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-300'
                                  : project.status === 'Cancelled'
                                  ? 'bg-[#FDF2F2] text-[#F5365C] border border-[#F5365C]/30'
                                  : 'bg-[#F4F8FC] text-[#71869B] border border-[#DFEAF2]'
                              }`}>
                                {project.status}
                              </span>
                            </td>

                            {/* 3. Deliverables, Sub-Projects & Individual Modules */}
                            <td className="py-3 px-3.5 border-r border-[#DFEAF2]">
                              {(project.sub_projects || []).length > 0 ? (
                                <div className="space-y-1">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#0077B6]">
                                    {project.completed_sub_project_count || 0}/{project.sub_project_count} Sub-Projects · {project.module_count || 0} Modules
                                  </div>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {project.sub_projects.slice(0, 4).map((sp) => (
                                      <span
                                        key={sp.id}
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                          sp.status === 'Completed'
                                            ? 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                                            : 'bg-white text-[#19324D] border-[#DFEAF2]'
                                        }`}
                                      >
                                        {sp.title}
                                      </span>
                                    ))}
                                    {project.sub_projects.length > 4 && (
                                      <span className="text-[10px] font-bold text-[#71869B]">
                                        +{project.sub_projects.length - 4} more
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (project.modules || []).length > 0 ? (
                                <div className="space-y-1">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#0077B6]">
                                    {project.completed_module_count || 0}/{project.module_count} Modules Delivered
                                  </div>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {project.modules.slice(0, 4).map((m) => (
                                      <span
                                        key={m.id}
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                          m.status === 'Completed'
                                            ? 'bg-[#EAF8F1] text-[#20A36B] border-[#20A36B]/30'
                                            : 'bg-white text-[#19324D] border-[#DFEAF2]'
                                        }`}
                                      >
                                        {m.module_name}
                                      </span>
                                    ))}
                                    {project.modules.length > 4 && (
                                      <span className="text-[10px] font-bold text-[#71869B]">
                                        +{project.modules.length - 4} more
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <p className="text-xs text-[#19324D] font-medium line-clamp-2 max-w-xs m-0" title={project.description}>
                                  {project.description || 'Milestones and technical deliverables outlined in project scope.'}
                                </p>
                              )}
                            </td>

                            {/* 5. Timeline */}
                            <td className="py-3 px-3.5 border-r border-[#DFEAF2] text-xs text-[#71869B]">
                              <div className="flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5 text-[#71869B]" />
                                <span>{formatDate(project.start_date)}</span>
                              </div>
                              {project.deadline && (
                                <div className="text-[10px] text-[#71869B] mt-0.5">
                                  Target: {formatDate(project.deadline)}
                                </div>
                              )}
                            </td>

                            {/* 6. Actions (Three-Dots Menu) */}
                            <td className="py-3 px-3.5 text-center">
                              <TableActionMenu
                                label={`Actions for ${project.title}`}
                                items={[
                                  {
                                    label: 'View Project & Modules',
                                    icon: Eye,
                                    href: `/projects/view?id=${project.id}`,
                                    variant: 'primary'
                                  },
                                  {
                                    label: 'Client 360° Portfolio',
                                    icon: Layers,
                                    href: `/clients/view?id=${project.client_id}`
                                  },
                                  {
                                    label: 'Edit Project Contract',
                                    icon: Edit,
                                    onClick: () => {
                                      setEditingProject(project);
                                      setIsProjectModalOpen(true);
                                    }
                                  },
                                  {
                                    label: 'Delete Project',
                                    icon: Trash2,
                                    variant: 'danger',
                                    dividerBefore: true,
                                    hidden: !isAdmin,
                                    onClick: () => {
                                      setProjectToDelete(project);
                                      setIsDeleteModalOpen(true);
                                    }
                                  }
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 text-xs text-[#71869B]">
                <div>
                  Showing{' '}
                  <span className="font-bold text-[#19324D]">
                    {totalEntries === 0 ? 0 : (currentPage - 1) * pageSize + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-bold text-[#19324D]">
                    {Math.min(currentPage * pageSize, totalEntries)}
                  </span>{' '}
                  of <span className="font-bold text-[#19324D]">{totalEntries}</span> projects
                </div>

                <div className="flex items-center border border-[#DFEAF2] rounded-lg overflow-hidden bg-white shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 bg-white hover:bg-[#EAF3FB] hover:text-[#4689C8] disabled:bg-[#F4F8FC] disabled:text-[#71869B]/40 border-r border-[#DFEAF2] font-semibold transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      className={`px-3 py-1.5 border-r border-[#DFEAF2] font-bold transition cursor-pointer ${
                        currentPage === page
                          ? 'bg-[#4689C8] text-white'
                          : 'bg-white text-[#71869B] hover:bg-[#EAF3FB] hover:text-[#19324D]'
                      }`}
                    >
                      {page}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1.5 bg-white hover:bg-[#EAF3FB] hover:text-[#4689C8] disabled:bg-[#F4F8FC] disabled:text-[#71869B]/40 font-semibold transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Project Modal (Create / Edit) */}
      <ProjectModal
        isOpen={isProjectModalOpen}
        onClose={() => {
          setIsProjectModalOpen(false);
          setEditingProject(null);
        }}
        project={editingProject}
        onSuccess={() => fetchProjects(false)}
      />

      {/* Confirm Delete Modal */}
      <ConfirmDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setProjectToDelete(null);
        }}
        onConfirm={confirmDeleteProject}
        loading={deleting}
        title="Delete Project Contract"
        message={`Are you sure you want to delete project "${projectToDelete?.title}"? All linked milestone and payment records will be permanently deleted.`}
      />

      {/* Bottom-Sheet Project Details Modal (Mobile & Tablet) */}
      <BottomSheetModal
        isOpen={!!detailProject}
        onClose={() => setDetailProject(null)}
        title={detailProject?.title || 'Project Contract'}
        subtitle={detailProject?.client_company ? `${detailProject.client_company} (${detailProject.client_name})` : detailProject?.client_name}
        badge={detailProject?.status && (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-white/20 text-white">
            {detailProject.status}
          </span>
        )}
        icon={FolderKanban}
        footer={detailProject && (
          <>
            <button
              type="button"
              onClick={() => {
                const target = detailProject;
                setDetailProject(null);
                setEditingProject(target);
                setIsProjectModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-[#19324D] bg-white border border-[#DFEAF2] cursor-pointer"
            >
              <Edit className="w-3.5 h-3.5 text-[#4689C8]" />
              <span>Edit</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  const target = detailProject;
                  setDetailProject(null);
                  setProjectToDelete(target);
                  setIsDeleteModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-[#F5365C] bg-[#FDF2F2] border border-[#F5365C]/30 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
            <Link
              href={`/projects/view?id=${detailProject.id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#0077B6] shadow-xs"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Full Project Report</span>
            </Link>
          </>
        )}
      >
        {detailProject && (
          <>
            <SheetSection title="Client & Identifiers">
              <SheetField label="Client" value={detailProject.client_company ? `${detailProject.client_company} (${detailProject.client_name})` : detailProject.client_name} />
              <SheetField label="Client Code" value={detailProject.client_number ? `Client ${detailProject.client_number}` : 'Linked'} />
              {detailProject.lead_number && <SheetField label="Origin Lead" value={`Lead ${detailProject.lead_number}`} />}
              <SheetField label="Lifecycle Status" value={detailProject.status} />
            </SheetSection>
            <SheetSection title="Timeline & Scope">
              <SheetField label="Start Date" value={formatDate(detailProject.start_date)} />
              <SheetField label="Target Deadline" value={formatDate(detailProject.deadline)} />
              <SheetField label="Category" value={detailProject.category || 'Project'} />
              {(detailProject.modules || []).length > 0 && (
                <SheetField
                  label={`Individual Modules (${detailProject.completed_module_count || 0}/${detailProject.module_count})`}
                  value={detailProject.modules.map((m) => `${m.module_name} (${m.status})`).join(', ')}
                  fullWidth
                />
              )}
              <SheetField label="Deliverables & Key Scope" value={detailProject.description || 'Milestones and technical deliverables outlined in project scope.'} fullWidth />
            </SheetSection>
          </>
        )}
      </BottomSheetModal>
    </AppLayout>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <AppLayout title="Projects & Client Contracts">
          <div className="flex items-center justify-center min-h-[60vh]">
            <Loader2 className="w-8 h-8 animate-spin text-[#0077B6]" />
          </div>
        </AppLayout>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}
