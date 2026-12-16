"use client";

import React, { useSyncExternalStore } from "react";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import { useAuth } from "@/hooks/useAuth";
import { hasPermission } from "@/config/roles";
import { DriveDirectoryWorkspace } from "@/components/drive-directory/DriveDirectoryWorkspace";
import { ShieldAlert, Loader2, Lock } from "lucide-react";

const subscribe = () => () => {};

export default function MisSearchPage() {
  const { role, isLoading: isAuthLoading } = useAuth();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );

  if (!mounted || isAuthLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 size={30} className="animate-spin text-blue-600" />
      </div>
    );
  }

  if (!hasPermission("/mis-search", role)) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center p-6">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-500 mb-4 shadow-sm">
          <ShieldAlert size={32} />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">
          Access Restricted
        </h2>
        <p className="text-sm text-gray-500 max-w-md mb-6 leading-relaxed">
          You do not have permission to access the MIS Search Book. Only authorized
          administrators can access this dataset.
        </p>
        <div className="flex items-center gap-2 text-xs text-gray-400 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
          <Lock size={12} />
          <span>Current Role: {role || "Guest"}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageBreadcrumb pageTitle="MIS Search Book" />
      <DriveDirectoryWorkspace />
    </div>
  );
}
