'use client';

import { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Menu, LogOut, Shield, UserCheck, ChevronDown, User, Bell, Globe, AlertTriangle, ExternalLink, MessageCircle } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import domainHostingService from '@/services/domainHostingService';
import { EditProfileModal } from '@/components/modals';

const alertSummaryCache = new Map();
const ALERT_SUMMARY_CACHE_MS = 30_000;

export default function Navbar({ 
  onMenuToggle, 
  onMobileToggle, 
  onToggleCollapse, 
  isCollapsed = false, 
  title = 'Operations Dashboard' 
}) {
  const { user, logout } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertSummary, setAlertSummary] = useState({ total_alerts: 0, alerts: [] });
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const dropdownRef = useRef(null);
  const alertsRef = useRef(null);

  useEffect(() => {
    let active = true;
    const cacheKey = user?.id || user?.email;
    const loadAlerts = async (forceRefresh = false) => {
      const cached = alertSummaryCache.get(cacheKey);
      if (!forceRefresh && cached && Date.now() - cached.loadedAt < ALERT_SUMMARY_CACHE_MS) {
        Promise.resolve().then(() => {
          if (active) setAlertSummary(cached.data);
        });
        return;
      }

      try {
        const res = await domainHostingService.getAlerts();
        if (res?.success && res?.data) {
          alertSummaryCache.set(cacheKey, { data: res.data, loadedAt: Date.now() });
          if (active) setAlertSummary(res.data);
        }
      } catch {
        // Ignore unauthenticated or transient background fetch errors
      }
    };
    if (user) {
      loadAlerts();
    }
    const handleRefreshAlerts = () => {
      if (user) loadAlerts(true);
    };
    window.addEventListener('hertzsoft:refresh-alerts', handleRefreshAlerts);
    return () => {
      active = false;
      window.removeEventListener('hertzsoft:refresh-alerts', handleRefreshAlerts);
    };
  }, [user]);

  // Close dropdowns on click outside or Escape key
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(event.target)) {
        setAlertsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
        setAlertsOpen(false);
      }
    }

    if (dropdownOpen || alertsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen, alertsOpen]);

  const handleToggleClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      if (onMobileToggle) onMobileToggle();
      else if (onMenuToggle) onMenuToggle();
    } else {
      if (onToggleCollapse) onToggleCollapse();
      else if (onMenuToggle) onMenuToggle();
    }
  };

  const displayName = user?.full_name || user?.name || 'Staff User';
  const displayEmail = user?.email || 'admin@hertzsoft.com';
  const isAdmin = user?.role?.toLowerCase().includes('admin');

  return (
    <header className="erp-topbar sticky top-0 z-30 h-16 sm:h-20 bg-gradient-to-r from-[#0077B6] to-[#005f92] border-b border-[#005f92] px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 shadow-md shadow-[#005f92]/15 transition-colors duration-150">
      {/* Left: Mobile Drawer Toggler (Hidden on Desktop) & White Typography Title */}
      <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
        <button
          onClick={handleToggleClick}
          type="button"
          className="lg:hidden p-2 rounded-lg text-white/90 hover:text-white hover:bg-white/15 transition-colors focus:outline-none focus:ring-2 focus:ring-white/30 cursor-pointer shrink-0"
          title="Toggle Navigation Menu"
          aria-label="Toggle navigation"
        >
          {/* Sidenav 3-line Toggler Icon */}
          <div className="w-5 h-3.5 flex flex-col justify-between">
            <span className="block h-0.5 w-full bg-white rounded-full"></span>
            <span className="block h-0.5 w-3/4 bg-white rounded-full"></span>
            <span className="block h-0.5 w-full bg-white rounded-full"></span>
          </div>
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-xl font-bold tracking-tight text-white leading-tight truncate">
            {title}
          </h1>
          <p className="hidden sm:block text-[11px] text-blue-100 font-medium leading-none mt-1 truncate">
            Hertzsoft Technologies Centralized Operations
          </p>
        </div>
      </div>

      {/* Right: Maintenance Alerts Bell + User Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Maintenance & Renewal Alert Bell */}
        <div className="relative" ref={alertsRef}>
          <button
            type="button"
            onClick={() => {
              setAlertsOpen((prev) => !prev);
              setDropdownOpen(false);
            }}
            className="relative w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
            title="Domain & Hosting Maintenance Reminders (<= 30 Days)"
            aria-label="Maintenance Alerts"
          >
            <Bell className="w-4.5 h-4.5" />
            {alertSummary.total_alerts > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F5365C] text-white text-[10px] font-bold flex items-center justify-center shadow-sm border border-[#005f92]">
                {alertSummary.total_alerts > 99 ? '99+' : alertSummary.total_alerts}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-1.5rem)] sm:w-96 sm:max-w-none bg-white rounded-2xl erp-modal-panel border border-[#DFEAF2] overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="erp-modal-header px-4 py-3 border-b border-[#DFEAF2] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[#19324D] m-0">
                      Maintenance &amp; Renewal Alerts
                    </h4>
                    <p className="text-[10px] text-[#71869B] m-0">
                      Expiring within 30 days (1 month) or overdue
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FDF2F2] text-[#F5365C] border border-[#F5365C]/30">
                  {alertSummary.total_alerts} Due
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#DFEAF2]">
                {(alertSummary.alerts || []).length === 0 ? (
                  <div className="p-6 text-center text-[#71869B]">
                    <Globe className="w-7 h-7 mx-auto mb-1.5 text-[#5FC8D6]" />
                    <p className="text-xs font-semibold text-[#19324D] m-0">All domains &amp; hostings healthy</p>
                    <p className="text-[11px] text-[#71869B] mt-0.5">No expiries in the next 30 days.</p>
                  </div>
                ) : (
                  alertSummary.alerts.slice(0, 6).map((item) => (
                    <div key={item.id} className="p-3.5 hover:bg-[#F8FAFD] transition flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#19324D] truncate">
                            {item.domain_name}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            item.is_expired
                              ? 'bg-[#FDF2F2] text-[#F5365C] border border-[#F5365C]/30'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {item.is_expired
                              ? `Expired ${Math.abs(item.days_until_expiry)}d ago`
                              : `${item.days_until_expiry}d left`}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#71869B] mt-0.5 truncate">
                          {item.client_company || item.client_name} • {item.nearest_expiry_type}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EAF3FB] text-[#0077B6]">
                            Domain: {item.domain_ownership === 'Client Owned' ? 'Client' : 'Hertzsoft'}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E8F8FA] text-[#39AFC0]">
                            Host: {item.hosting_ownership === 'Client Owned' ? 'Client' : 'Hertzsoft'}
                          </span>
                        </div>
                      </div>
                      <Link
                        href="/domains-hosting?filter=attention"
                        onClick={() => setAlertsOpen(false)}
                        className="p-1.5 rounded-lg bg-[#EAF3FB] hover:bg-[#0077B6] text-[#0077B6] hover:text-white transition shrink-0"
                        title="Open Maintenance & Notify Client"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ))
                )}
              </div>

              <div className="erp-modal-footer px-4 py-2.5 border-t border-[#DFEAF2] flex items-center justify-between">
                <Link
                  href="/domains-hosting"
                  onClick={() => setAlertsOpen(false)}
                  className="text-xs font-bold text-[#0077B6] hover:underline flex items-center gap-1"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Manage All Domains &amp; Hosting</span>
                </Link>
                {alertSummary.total_alerts > 0 && (
                  <Link
                    href="/domains-hosting?filter=attention"
                    onClick={() => setAlertsOpen(false)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#20A36B] hover:underline"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>Notify Clients</span>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen((prev) => !prev)}
            type="button"
            className="flex items-center gap-2.5 p-1 sm:px-2.5 rounded-lg hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-white/20 cursor-pointer text-left"
            aria-expanded={dropdownOpen}
            aria-haspopup="true"
          >
            {/* User Details (Desktop) */}
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-xs font-bold text-white leading-tight">
                {displayName}
              </span>
              <span className="text-[10px] text-blue-100 font-medium leading-tight">
                {displayEmail}
              </span>
            </div>

            {/* Circular Avatar from OJT avatar.png */}
            <div className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden border-2 border-white/60 shadow-xs flex-shrink-0 bg-white">
              <Image
                src="/avatar.png"
                alt={displayName}
                width={36}
                height={36}
                className="object-cover w-full h-full"
                priority
              />
            </div>

            {/* Chevron Arrow */}
            <ChevronDown
              className={`w-3.5 h-3.5 text-white/85 transition-transform duration-200 ${
                dropdownOpen ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {/* Dropdown Menu Box */}
          {dropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-xl border border-[#DFEAF2] py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              {/* Dropdown Header Info */}
              <div className="px-4 py-3 border-b border-[#DFEAF2]">
                <p className="text-[10px] font-bold text-[#71869B] uppercase tracking-wider">
                  Welcome!
                </p>
                <p className="text-sm font-bold text-[#19324D] truncate mt-0.5">
                  {displayName}
                </p>
                <p className="text-xs text-[#71869B] truncate">
                  {displayEmail}
                </p>
                <div className="mt-2">
                  {isAdmin ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200/60">
                      <Shield className="w-3 h-3" />
                      Administrator
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#EAF3FB] text-[#4689C8] border border-[#78A9D7]/30">
                      <UserCheck className="w-3 h-3" />
                      {user?.role || 'Staff Member'}
                    </span>
                  )}
                </div>
              </div>

              {/* Menu Actions */}
              <div className="p-1.5 space-y-1">
                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    setProfileModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#19324D] hover:text-[#4689C8] hover:bg-[#EAF3FB] rounded-lg transition-colors text-left cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#4689C8]" />
                  <span>Edit Profile & Account</span>
                </button>

                <div className="border-t border-[#DFEAF2] my-1" />

                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    toast.info('Logged out successfully.');
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg transition-colors text-left cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-red-500" />
                  <span>Sign out / Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit Profile Modal */}
      <EditProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </header>
  );
}
