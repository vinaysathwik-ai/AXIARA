import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../app/AuthContext";

export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        <div
          className="text-sm tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          Loading workspace…
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
