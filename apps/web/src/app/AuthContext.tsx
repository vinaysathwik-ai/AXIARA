import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AuthResponseDTO,
  LoginInput,
  QuoteDTO,
  RegisterInput,
  UpdateProfileInput,
  UserDTO,
} from "@recallx/shared";
import { apiFetch, ApiClientError } from "../lib/api";
import { useTheme } from "./ThemeContext";

interface DashboardSessionGreeting {
  greeting: string;
  quote: QuoteDTO;
}

interface AuthContextValue {
  user: UserDTO | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<UserDTO>;
  register: (input: RegisterInput) => Promise<UserDTO>;
  logout: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<UserDTO>;
  dashboardGreetingRef: React.MutableRefObject<DashboardSessionGreeting | null>;
  clearDashboardGreeting: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { setPreference } = useTheme();
  const dashboardGreetingRef = useRef<DashboardSessionGreeting | null>(null);

  const meQuery = useQuery<UserDTO | null>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      try {
        const res = await apiFetch<AuthResponseDTO>("/auth/me");
        return res.user;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (meQuery.data?.themePreference) {
      setPreference(meQuery.data.themePreference);
    }
  }, [meQuery.data?.themePreference, setPreference]);

  const clearDashboardGreeting = useCallback(() => {
    dashboardGreetingRef.current = null;
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      const res = await apiFetch<AuthResponseDTO>("/auth/login", {
        method: "POST",
        body: JSON.stringify(input),
      });
      dashboardGreetingRef.current = null;
      queryClient.setQueryData(["auth", "me"], res.user);
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      return res.user;
    },
    [queryClient],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const res = await apiFetch<AuthResponseDTO>("/auth/register", {
        method: "POST",
        body: JSON.stringify(input),
      });
      dashboardGreetingRef.current = null;
      queryClient.setQueryData(["auth", "me"], res.user);
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      return res.user;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    await apiFetch<{ loggedOut: boolean }>("/auth/logout", {
      method: "POST",
    }).catch(() => {});
    dashboardGreetingRef.current = null;
    queryClient.clear();
    queryClient.setQueryData(["auth", "me"], null);
  }, [queryClient]);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput) => {
      const res = await apiFetch<AuthResponseDTO>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(input),
      });
      queryClient.setQueryData(["auth", "me"], res.user);
      if (input.themePreference) {
        setPreference(input.themePreference);
      }
      if (input.name && dashboardGreetingRef.current) {
        dashboardGreetingRef.current = null;
      }
      return res.user;
    },
    [queryClient, setPreference],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: meQuery.data ?? null,
      isLoading: meQuery.isLoading,
      login,
      register,
      logout,
      updateProfile,
      dashboardGreetingRef,
      clearDashboardGreeting,
    }),
    [
      meQuery.data,
      meQuery.isLoading,
      login,
      register,
      logout,
      updateProfile,
      clearDashboardGreeting,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
