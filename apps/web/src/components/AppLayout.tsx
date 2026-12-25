import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BookOpen,
  CalendarDays,
  FileStack,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { useAuth } from "../app/AuthContext";
import { useTheme } from "../app/ThemeContext";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/library", label: "My Library", icon: FileStack },
  { to: "/revisions", label: "Revision Center", icon: BookOpen },
  { to: "/calendar", label: "Study Calendar", icon: CalendarDays },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function AppLayout() {
  const { user, logout, updateProfile } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleThemeToggle = async () => {
    const next = resolvedTheme === "dark" ? "LIGHT" : "DARK";
    toggleTheme();
    if (user) {
      await updateProfile({ themePreference: next }).catch(() => {});
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-14 flex items-center justify-between border-b">
        <NavLink
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5"
        >
          <span
            className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-semibold tracking-tight"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            R
          </span>
          <span className="font-semibold tracking-tight text-[15px]">
            RecallX
          </span>
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-md"
          style={{ color: "var(--text-secondary)" }}
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5" aria-label="Primary">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2 rounded-md text-[13.5px] font-medium transition-colors ${
                isActive ? "" : "hover:bg-[var(--bg-subtle)]"
              }`
            }
            style={({ isActive }) => ({
              backgroundColor: isActive ? "var(--bg-subtle)" : "transparent",
              color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
            })}
          >
            <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-3 border-t space-y-2">
        <div
          className="px-3 py-2 rounded-md"
          style={{ backgroundColor: "var(--bg-subtle)" }}
        >
          <div className="text-[13px] font-medium truncate">{user?.name}</div>
          <div
            className="text-[12px] truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {user?.email}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleThemeToggle}
            className="btn-secondary flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12.5px] font-medium"
            aria-label="Toggle color theme"
          >
            {resolvedTheme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="btn-secondary flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12.5px] font-medium"
            aria-label="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Desktop sidebar */}
      <aside
        className="hidden lg:block w-60 shrink-0 border-r sticky top-0 h-screen"
        style={{ backgroundColor: "var(--bg-surface)" }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            className="relative z-50 w-64 max-w-[80vw] border-r h-full"
            style={{ backgroundColor: "var(--bg-surface)" }}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header
          className="lg:hidden h-14 px-4 border-b flex items-center justify-between sticky top-0 z-30"
          style={{ backgroundColor: "var(--bg-surface)" }}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-md"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-semibold tracking-tight text-[15px]">
            RecallX
          </span>
          <button
            type="button"
            onClick={handleThemeToggle}
            className="p-1.5 rounded-md"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Toggle color theme"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-8 fade-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
