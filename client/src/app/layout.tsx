import { Outlet, useNavigate, useLocation } from "react-router-dom";
import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { t } from "../shared/utils/themeClasses";
import { useTheme } from "../shared/themes/ThemeContext";
import { MobileSidebar, Sidebar, Topbar } from "../shared/components/Navbar";
import { useNotifications } from "../shared/hooks/useNotifications";
import {  useAuth } from "../modules/auth/context/AuthContext";



/* ══════════════════════════════════════════
   MAIN LAYOUT
══════════════════════════════════════════ */
export default function MainLayout(): React.ReactElement {
  const location = useLocation();
  const currentPath = location.pathname;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  
  
  const { accessToken, user, loading } = useAuth();
  const wasSignedIn = useRef(false);
  // Held here because the top bar is rendered twice, for desktop and mobile.
  const notifications = useNotifications(!!accessToken);

  // check if user is logged in, if not redirect to login page
  const useRequireAuth = () => {
    const navigate = useNavigate();
    
    useEffect(() => {
      if (loading) return;
      
      if (accessToken) {
        wasSignedIn.current = true;
        return;
      }
      // Come back to this page after logging in, unless they just signed out:
      // the next person to log in here may be someone else.
      const state = wasSignedIn.current ? null : { from: currentPath };
      navigate("/auth/login", { replace: true, state });
    }, [accessToken, navigate, loading]);
  };

  useRequireAuth();

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [currentPath]);

  const sidebarWidth = sidebarCollapsed ? 72 : 240;
  const {dark, toggleTheme} = useTheme();
  return (
    // <AuthProvider>
      <div
        className={`min-h-screen ${t.bg(dark)} transition-colors duration-300`}
      >
        

        {/* Desktop Sidebar */}
        <div className="hidden md:block">
          <Sidebar
            dark={dark}
            collapsed={sidebarCollapsed}
            onCollapse={setSidebarCollapsed}
            currentPath={currentPath}
          />
        </div>

        {/* Mobile Sidebar */}
        <MobileSidebar
          dark={dark}
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          currentPath={currentPath}
        />

        {/* Topbar — full width, shifts right on desktop */}
        <motion.div
          animate={{ paddingLeft: sidebarWidth }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="hidden md:block"
        >
          <Topbar
            dark={dark}
            toggleTheme={toggleTheme}
            sidebarCollapsed={sidebarCollapsed}
            name ={user?.name || null}
            notifications={notifications}
            onMobileMenuToggle={() => setMobileMenuOpen(true)}
          />
        </motion.div>

        {/* Mobile topbar (no left padding) */}
        <div className="md:hidden">
          <Topbar
            dark={dark}
            toggleTheme={toggleTheme}
            sidebarCollapsed={false}
            name={user?.name || null}
            notifications={notifications}
            onMobileMenuToggle={() => setMobileMenuOpen(true)}
          />
        </div>

        {/* Page content. One <Outlet />: rendering a desktop and a mobile copy
            mounted every page twice and doubled every API call. */}
        <main
          style={{ "--sidebar-width": `${sidebarWidth}px` } as React.CSSProperties}
          className="pt-16 min-h-screen transition-[padding] duration-300 md:pl-[var(--sidebar-width)]"
        >
          <div className="p-4 md:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
    // </AuthProvider>
  );
}