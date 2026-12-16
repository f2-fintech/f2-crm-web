"use client";

import React from "react";
import {
  FileSpreadsheet,
  Layers,
  Database,
  Phone,
  Copy,
  FolderTree,
  RefreshCw,
  FolderInput,
  Search,
  Clock,
} from "lucide-react";
import { DashboardStats, ActiveSource } from "@/types/driveDirectory";

interface Props {
  stats: DashboardStats | null;
  activeSource: ActiveSource | null;
  onNavigate: (tab: string) => void;
  onOpenConnect: () => void;
  onOpenPriorityConfig?: () => void;
  onSync?: (full: boolean) => void;
}

export const DashboardView: React.FC<Props> = ({
  stats,
  activeSource,
  onNavigate,
  onOpenConnect,
  onSync,
}) => {
  if (!activeSource) {
    return (
      <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center space-y-3 text-gray-700 shadow-2xs">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
          <FolderInput className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-gray-900">
          No Google Drive Folder Connected
        </h2>
        <p className="text-xs text-gray-500 max-w-md mx-auto">
          Connect your shared Google Drive MIS folder to index workbooks, worksheets, and phone records.
        </p>
        <button
          type="button"
          onClick={onOpenConnect}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors"
        >
          Connect Drive Folder
        </button>
      </div>
    );
  }

  const cards = [
    {
      label: "Total Workbooks (Files)",
      value: stats?.filesCount || 0,
      tab: "files",
      icon: FileSpreadsheet,
      iconBg: "bg-blue-50 text-blue-600",
    },
    {
      label: "Indexed Worksheets",
      value: stats?.sheetsCount || 0,
      tab: "sheets",
      icon: Layers,
      iconBg: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Indexed Rows",
      value: stats?.indexedRows || 0,
      tab: "search",
      icon: Database,
      iconBg: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Unique Phones",
      value: stats?.uniquePhones || 0,
      tab: "search",
      icon: Phone,
      iconBg: "bg-violet-50 text-violet-600",
    },
    {
      label: "Duplicate Groups",
      value: stats?.duplicateGroups || 0,
      tab: "duplicates",
      icon: Copy,
      iconBg: "bg-amber-50 text-amber-600",
    },
    {
      label: "Drive Folders",
      value: stats?.foldersCount || 0,
      tab: "directory",
      icon: FolderTree,
      iconBg: "bg-slate-100 text-slate-600",
    },
  ];

  const hasData = (stats?.indexedRows || 0) > 0;

  return (
    <div className="space-y-5">
      {!hasData && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-blue-900">
            <strong className="font-bold">Source Ready:</strong>{" "}
            <span>
              {activeSource.name} connected. Click <b>Quick Sync</b> to crawl &amp; index Excel sheets into CRM.
            </span>
          </div>
          {onSync && (
            <button
              type="button"
              onClick={() => onSync(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Start Sync Now</span>
            </button>
          )}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.tab)}
              className="bg-white border border-gray-200 rounded-2xl p-5 text-left hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between gap-4"
            >
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-gray-400">
                  {card.label}
                </div>
                <div className="text-2xl font-black text-gray-900 mt-1 font-mono">
                  {card.value.toLocaleString()}
                </div>
              </div>
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Actions & Sync Info Strip */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3 text-xs text-gray-600">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-gray-900">
              Repository: {activeSource.name}
            </div>
            <div className="text-[11px] text-gray-500">
              {stats?.lastSync?.completedAt
                ? `Last synced: ${new Date(stats.lastSync.completedAt).toLocaleString("en-IN")} (${Math.round((stats.lastSync.durationMs || 0) / 1000)}s)`
                : "Ready to sync workbooks from Google Drive"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("search")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Open Global Search</span>
          </button>
        </div>
      </div>
    </div>
  );
};
