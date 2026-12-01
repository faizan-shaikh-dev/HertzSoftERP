'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  Users, 
  UserCheck,
  FolderKanban, 
  Award, 
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CreditCard,
  FileSpreadsheet,
  Sun,
  Moon,
  UserCog,
  GraduationCap,
  FileText,
  Wallet,
  Receipt
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

const NAV_ITEMS = [
  {
    label: 'Dashboard',
    href: '/',
    icon: LayoutDashboard
  },
  {
    label: 'Leads Management',
    href: '/leads',
    icon: Users
  },
  {
    label: 'Clients',
    href: '/clients',
    icon: UserCheck
  },
  {
    label: 'Projects',
    href: '/projects',
    icon: FolderKanban
  }
];

const FINANCE_ITEMS = [
  {
    label: 'Estimates',
    href: '/quotations',
    icon: FileSpreadsheet,
    description: 'Commercial estimates & proposals'
  },
  {
    label: 'Invoices',
    href: '/invoices',
    icon: Receipt,
    description: 'GST tax invoices & billing'
  },
  {
    label: 'Payments',
    href: '/payments',
    icon: CreditCard,
    description: 'Receipts, vouchers & transactions'
  }
];

const HR_ITEMS = [
  {
    label: 'Staff & Core Team',
    href: '/hr/employees',
    icon: UserCheck,
    description: 'Full-time employment & staff'
  },
  {
    label: 'Trainees & Interns',
    href: '/hr/interns',
    icon: GraduationCap,
    description: 'Internships & OJT scholars'
  },
  {
    label: 'Document Issuance',
    href: '/hr/documents',
    icon: FileText,
    description: 'Offer letters, certificates & releases'
  }
];

export default function Sidebar({ isOpen, onClose, isCollapsed = false, onToggleCollapse }) {
  const pathname = usePathname();
  const { theme, toggleTheme, isDark, mounted } = useTheme();
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Close mobile drawer on Escape key or when switching to desktop viewport
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isMobileViewport && isOpen) {
      onClose?.();
    }
  }, [isMobileViewport, isOpen, onClose]);

  // Collapse only applies to desktop (>= 1024px); mobile/tablet drawer is always expanded with labels
  const effectiveCollapsed = isCollapsed && !isMobileViewport && !isOpen;
  
  const isFinanceActive = pathname.startsWith('/quotations') || pathname.startsWith('/invoices') || pathname.startsWith('/payments');
  const [isFinanceOpen, setIsFinanceOpen] = useState(isFinanceActive);

  const isHrActive = pathname.startsWith('/hr') || pathname === '/certificates';
  const [isHrOpen, setIsHrOpen] = useState(isHrActive);

  useEffect(() => {
    if (pathname.startsWith('/quotations') || pathname.startsWith('/invoices') || pathname.startsWith('/payments')) {
      setIsFinanceOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    if (pathname.startsWith('/hr')) {
      setIsHrOpen(true);
    }
  }, [pathname]);

  return (
    <>
      {/* Mobile Drawer Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container: w-64 when expanded, w-20 when collapsed on desktop */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 bg-white dark:bg-[#0F172A] border-r border-[#DFEAF2] dark:border-[#1E293B] flex flex-col transition-all duration-300 ease-in-out ${
          effectiveCollapsed ? 'lg:w-20' : 'lg:w-64'
        } w-64 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className={`h-16 sm:h-20 border-b border-[#DFEAF2] dark:border-[#1E293B] flex items-center bg-white dark:bg-[#0F172A] ${
          effectiveCollapsed ? 'justify-center px-2' : 'justify-between px-5 sm:px-6'
        }`}>
          <Link 
            href="/" 
            onClick={onClose}
            className="flex items-center gap-2"
            title="Hertzsoft ERP Portal"
          >
            {effectiveCollapsed ? (
              <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-[#DFEAF2] dark:border-[#334155] bg-[#F4F8FC] dark:bg-[#1E293B] p-1.5 flex-shrink-0 flex items-center justify-center shadow-2xs">
                <Image
                  src="/logo-icon.svg"
                  alt="Hertzsoft Logo"
                  width={32}
                  height={32}
                  className="object-contain"
                  priority
                />
              </div>
            ) : (
              <div className="flex flex-col items-start py-1">
                <div className="dark:bg-white/10 dark:px-2.5 dark:py-1 dark:rounded-md transition-colors">
                  <Image
                    src="/logo.svg"
                    alt="Hertzsoft Technologies"
                    width={155}
                    height={40}
                    className="h-8.5 w-auto object-contain"
                    priority
                  />
                </div>
              </div>
            )}
          </Link>

          {/* Action buttons in header (mobile close button) */}
          <div className="flex items-center gap-1">
            {/* Close button on mobile */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-md text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#EAF3FB] dark:hover:bg-[#1E293B] lg:hidden cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Menu Links */}
        <div className={`flex-1 py-5 space-y-2 overflow-y-auto no-scrollbar scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
          effectiveCollapsed ? 'px-2' : 'px-3.5'
        }`}>
          {!effectiveCollapsed ? (
            <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-[#71869B] dark:text-[#64748B]">
              Navigation
            </div>
          ) : (
            <div className="w-8 h-[1px] bg-[#DFEAF2] dark:bg-[#1E293B] mx-auto my-2" />
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.href === '/'
              ? pathname === '/'
              : item.href === '/leads'
              ? pathname === '/leads' || pathname.startsWith('/leads/view')
              : item.href === '/clients'
              ? pathname === '/clients' || pathname.startsWith('/clients/') || pathname.startsWith('/leads/converted')
              : pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href + '/'));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                title={effectiveCollapsed ? item.label : undefined}
                className={`flex items-center text-xs sm:text-sm group relative rounded-lg transition-colors ${
                  effectiveCollapsed
                    ? 'justify-center p-2.5 w-11 h-11 mx-auto'
                    : 'gap-3 px-3.5 py-2.5 mx-0.5'
                } ${
                  isActive
                    ? 'bg-[#EAF3FB] dark:bg-[#1E293B] text-[#0077B6] dark:text-[#5FC8D6] font-bold shadow-2xs border border-[#0077B6]/20 dark:border-[#5FC8D6]/30'
                    : 'text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#1E293B] font-medium'
                }`}
              >
                <Icon className={`w-5 h-5 flex-shrink-0 ${
                  isActive ? 'text-[#0077B6] dark:text-[#5FC8D6]' : 'text-[#71869B] dark:text-[#94A3B8] group-hover:text-[#19324D] dark:group-hover:text-[#F8FAFC]'
                }`} />

                {!effectiveCollapsed && (
                  <span className="truncate">
                    {item.label}
                  </span>
                )}

                {/* Floating Tooltip when sidebar is collapsed */}
                {effectiveCollapsed && (
                  <span className="pointer-events-none absolute left-full ml-3 hidden group-hover:flex items-center px-2.5 py-1 text-xs font-semibold text-white bg-[#19324D] dark:bg-[#1E293B] dark:border dark:border-[#334155] rounded-md shadow-lg whitespace-nowrap z-50">
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}

          {/* Finance Dropdown Section */}
          <div className="pt-1">
            {!effectiveCollapsed ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsFinanceOpen(!isFinanceOpen)}
                  className={`w-full flex items-center justify-between text-xs sm:text-sm rounded-lg transition-colors px-3.5 py-2.5 mx-0.5 cursor-pointer ${
                    isFinanceActive
                      ? 'bg-[#EAF3FB]/70 dark:bg-[#1E293B]/70 text-[#0077B6] dark:text-[#5FC8D6] font-bold'
                      : 'text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#1E293B] font-medium'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Wallet className={`w-5 h-5 flex-shrink-0 ${
                      isFinanceActive ? 'text-[#0077B6] dark:text-[#5FC8D6]' : 'text-[#71869B] dark:text-[#94A3B8]'
                    }`} />
                    <span className="truncate">Finance</span>
                  </div>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${
                    isFinanceOpen ? 'rotate-180 text-[#0077B6] dark:text-[#5FC8D6]' : 'text-[#71869B] dark:text-[#64748B]'
                  }`} />
                </button>

                {/* Sub-items */}
                {isFinanceOpen && (
                  <div className="pl-3.5 pr-1 py-1 space-y-1 border-l-2 border-[#0077B6]/25 dark:border-[#5FC8D6]/25 ml-5 my-1 animate-in fade-in slide-in-from-top-1 duration-150">
                    {FINANCE_ITEMS.map((subItem) => {
                      const SubIcon = subItem.icon;
                      const isSubActive = pathname === subItem.href || (subItem.href !== '/' && pathname.startsWith(subItem.href + '/'));

                      return (
                        <Link
                          key={subItem.href}
                          href={subItem.href}
                          onClick={onClose}
                          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                            isSubActive
                              ? 'bg-[#0077B6] text-white font-bold shadow-xs'
                              : 'text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#1E293B] font-medium'
                          }`}
                        >
                          <SubIcon className={`w-4 h-4 flex-shrink-0 ${
                            isSubActive ? 'text-white' : 'text-[#71869B] dark:text-[#94A3B8]'
                          }`} />
                          <span className="truncate">{subItem.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              /* Collapsed Flyout / Icon */
              <div className="relative group">
                <Link
                  href="/quotations"
                  onClick={onClose}
                  title="Finance"
                  className={`flex items-center justify-center p-2.5 w-11 h-11 mx-auto rounded-lg transition-colors ${
                    isFinanceActive
                      ? 'bg-[#EAF3FB] dark:bg-[#1E293B] text-[#0077B6] dark:text-[#5FC8D6] font-bold shadow-2xs border border-[#0077B6]/20 dark:border-[#5FC8D6]/30'
                      : 'text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <Wallet className={`w-5 h-5 flex-shrink-0 ${
                    isFinanceActive ? 'text-[#0077B6] dark:text-[#5FC8D6]' : 'text-[#71869B] dark:text-[#94A3B8]'
                  }`} />
                </Link>

                {/* Collapsed Hover Flyout */}
                <div className="pointer-events-none group-hover:pointer-events-auto opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 top-0 w-52 bg-white dark:bg-[#1E293B] border border-[#DFEAF2] dark:border-[#334155] rounded-xl shadow-xl p-2 z-50 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#71869B] dark:text-[#64748B] border-b border-[#DFEAF2] dark:border-[#334155]/60 mb-1">
                    Finance
                  </div>
                  {FINANCE_ITEMS.map((subItem) => {
                    const SubIcon = subItem.icon;
                    const isSubActive = pathname === subItem.href || (subItem.href !== '/' && pathname.startsWith(subItem.href + '/'));

                    return (
                      <Link
                        key={subItem.href}
                        href={subItem.href}
                        onClick={onClose}
                        className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          isSubActive
                            ? 'bg-[#0077B6] text-white font-bold'
                            : 'text-[#19324D] dark:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#334155]/50 font-medium'
                        }`}
                      >
                        <SubIcon className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{subItem.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* HR Module Dropdown Section */}
          <div className="pt-1">
            {!effectiveCollapsed ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsHrOpen(!isHrOpen)}
                  className={`w-full flex items-center justify-between text-xs sm:text-sm rounded-lg transition-colors px-3.5 py-2.5 mx-0.5 cursor-pointer ${
                    isHrActive
                      ? 'bg-[#EAF3FB]/70 dark:bg-[#1E293B]/70 text-[#0077B6] dark:text-[#5FC8D6] font-bold'
                      : 'text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#1E293B] font-medium'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <UserCog className={`w-5 h-5 flex-shrink-0 ${
                      isHrActive ? 'text-[#0077B6] dark:text-[#5FC8D6]' : 'text-[#71869B] dark:text-[#94A3B8]'
                    }`} />
                    <span className="truncate">Human Resources</span>
                  </div>
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${
                    isHrOpen ? 'rotate-180 text-[#0077B6] dark:text-[#5FC8D6]' : 'text-[#71869B] dark:text-[#64748B]'
                  }`} />
                </button>

                {/* Sub-items */}
                {isHrOpen && (
                  <div className="pl-3.5 pr-1 py-1 space-y-1 border-l-2 border-[#0077B6]/25 dark:border-[#5FC8D6]/25 ml-5 my-1 animate-in fade-in slide-in-from-top-1 duration-150">
                    {HR_ITEMS.map((subItem) => {
                      const SubIcon = subItem.icon;
                      const isSubActive = pathname === subItem.href || (subItem.href === '/hr/documents' && pathname === '/certificates');

                      return (
                        <Link
                          key={subItem.href}
                          href={subItem.href}
                          onClick={onClose}
                          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                            isSubActive
                              ? 'bg-[#0077B6] text-white font-bold shadow-xs'
                              : 'text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#1E293B] font-medium'
                          }`}
                        >
                          <SubIcon className={`w-4 h-4 flex-shrink-0 ${
                            isSubActive ? 'text-white' : 'text-[#71869B] dark:text-[#94A3B8]'
                          }`} />
                          <span className="truncate">{subItem.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              /* Collapsed Flyout / Icon */
              <div className="relative group">
                <Link
                  href="/hr/employees"
                  onClick={onClose}
                  title="Human Resources"
                  className={`flex items-center justify-center p-2.5 w-11 h-11 mx-auto rounded-lg transition-colors ${
                    isHrActive
                      ? 'bg-[#EAF3FB] dark:bg-[#1E293B] text-[#0077B6] dark:text-[#5FC8D6] font-bold shadow-2xs border border-[#0077B6]/20 dark:border-[#5FC8D6]/30'
                      : 'text-[#71869B] dark:text-[#94A3B8] hover:text-[#19324D] dark:hover:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <UserCog className={`w-5 h-5 flex-shrink-0 ${
                    isHrActive ? 'text-[#0077B6] dark:text-[#5FC8D6]' : 'text-[#71869B] dark:text-[#94A3B8]'
                  }`} />
                </Link>

                {/* Collapsed Hover Flyout */}
                <div className="pointer-events-none group-hover:pointer-events-auto opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 top-0 w-52 bg-white dark:bg-[#1E293B] border border-[#DFEAF2] dark:border-[#334155] rounded-xl shadow-xl p-2 z-50 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#71869B] dark:text-[#64748B] border-b border-[#DFEAF2] dark:border-[#334155]/60 mb-1">
                    Human Resources
                  </div>
                  {HR_ITEMS.map((subItem) => {
                    const SubIcon = subItem.icon;
                    const isSubActive = pathname === subItem.href || (subItem.href === '/hr/documents' && pathname === '/certificates');

                    return (
                      <Link
                        key={subItem.href}
                        href={subItem.href}
                        onClick={onClose}
                        className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          isSubActive
                            ? 'bg-[#0077B6] text-white font-bold'
                            : 'text-[#19324D] dark:text-[#F8FAFC] hover:bg-[#F4F8FC] dark:hover:bg-[#334155]/50 font-medium'
                        }`}
                      >
                        <SubIcon className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{subItem.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Clean Footer with Theme Switcher & Version */}
        <div className="py-3 px-3 border-t border-[#DFEAF2] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B132B] text-center space-y-2">
          {/* Quick theme toggle */}
          <button
            onClick={toggleTheme}
            type="button"
            className={`w-full flex items-center justify-center gap-2 py-1.5 rounded-lg border border-[#DFEAF2] dark:border-[#334155] bg-white dark:bg-[#1E293B] text-xs font-semibold text-[#19324D] dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#253349] transition-colors cursor-pointer ${
              effectiveCollapsed ? 'px-1' : 'px-3'
            }`}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {mounted && isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                {!effectiveCollapsed && <span>Light Mode</span>}
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#0077B6]" />
                {!effectiveCollapsed && <span>Dark Mode</span>}
              </>
            )}
          </button>

          <p className="text-[10px] font-semibold text-[#71869B] dark:text-[#64748B] uppercase tracking-wider truncate">
            {!effectiveCollapsed ? 'Hertzsoft ERP • v2.0' : 'v2.0'}
          </p>
        </div>

        {/* Desktop Centered Sidebar Arrow Toggle Button */}
        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            type="button"
            className="hidden lg:flex items-center justify-center absolute -right-3.5 top-1/2 -translate-y-1/2 z-50 w-7 h-7 rounded-full bg-white dark:bg-[#1E293B] border border-[#DFEAF2] dark:border-[#334155] text-[#71869B] dark:text-[#94A3B8] hover:text-[#0077B6] dark:hover:text-[#5FC8D6] hover:border-[#0077B6] dark:hover:border-[#5FC8D6] shadow-xs hover:shadow-sm cursor-pointer group"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4 text-[#0077B6] dark:text-[#5FC8D6]" />
            ) : (
              <ChevronLeft className="w-4 h-4 text-[#71869B] dark:text-[#94A3B8] group-hover:text-[#0077B6] dark:group-hover:text-[#5FC8D6]" />
            )}
          </button>
        )}
      </aside>
    </>
  );
}
