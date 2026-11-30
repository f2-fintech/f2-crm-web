"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "../../hooks/useAuth";
import { hasPermission } from "../../config/roles";

interface RoleGuardProps {
  children: React.ReactNode;
}

export default function RoleGuard({ children }: RoleGuardProps) {
  const { role, isLoading, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted || isLoading) return;

    // If not logged in, wait for middleware or handle redirect here
    if (!user) {
      router.push("/login");
      return;
    }

    if (!hasPermission(pathname, role)) {
      // Redirect unauthorized users to dashboard
      router.replace("/");
    }
  }, [isMounted, isLoading, role, pathname, user, router]);

  // Before client mount (during SSR and initial hydration), render children
  // so server-rendered HTML and client initial DOM match 100% without hydration mismatch.
  if (!isMounted) {
    return <>{children}</>;
  }

  if (isLoading || !user || !hasPermission(pathname, role)) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  return <>{children}</>;
}
