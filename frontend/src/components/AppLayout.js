'use client';

import ProtectedRoute from '@/components/ProtectedRoute';
import Sidebar from '@/components/Sidebar';
import Navbar from '@/components/Navbar';
import { useSidebar } from '@/context/SidebarContext';

export default function AppLayout({ children, title, allowedRoles, requiredRoles }) {
  const { isCollapsed, toggleCollapse, mobileOpen, setMobileOpen, toggleMobile } = useSidebar();
  const roles = allowedRoles || requiredRoles || [];

  return (
    <ProtectedRoute allowedRoles={roles}>
      <div className="min-h-screen bg-[#F4F8FC] flex font-sans antialiased text-[#19324D] transition-colors duration-150 app-layout-root">
        {/* Left Vertical Sidenav (template-hz collapsible style) */}
        <Sidebar 
          isOpen={mobileOpen} 
          onClose={() => setMobileOpen(false)}
          isCollapsed={isCollapsed}
          onToggleCollapse={toggleCollapse}
        />

        {/* Main Panel Content Area: dynamically shifts margin based on isCollapsed */}
        <div className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-150 ease-out ${
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}>
          {/* Top Sticky Header */}
          <Navbar 
            title={title}
            isCollapsed={isCollapsed}
            onToggleCollapse={toggleCollapse}
            onMenuToggle={toggleMobile}
            onMobileToggle={toggleMobile}
          />

          {/* Dynamic Page Content */}
          <main className="erp-workspace flex-1 p-4 sm:p-5 lg:p-6 flex flex-col justify-between">
            <div className="erp-page-content max-w-[1600px] mx-auto w-full">
              {children}
            </div>

            {/* OJT Standard Portal Footer */}
            <footer className="max-w-[1600px] mx-auto w-full mt-8 pt-4 pb-2 text-center text-xs text-[#71869B]">
              © 2026 | All rights reserved | Designed & Developed by{' '}
              <a
                href="https://www.hertzsoft.com"
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#4689C8] hover:text-[#3475B2] hover:underline"
              >
                Hertzsoft
              </a>
            </footer>
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}
