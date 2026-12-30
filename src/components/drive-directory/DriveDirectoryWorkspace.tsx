"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  LayoutDashboard,
  FolderTree,
  FileSpreadsheet,
  Layers,
  Search,
  ListChecks,
  Compass,
  Copy,
  History,
  AlertTriangle,
  Settings,
  Sliders,
  RefreshCw,
  FolderInput,
  Loader2,
  ExternalLink,
  UserSearch,
  Sparkles,
  CalendarDays,
  BookOpen,
  Ticket,
  Database,
  Landmark,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { dirFetch } from "@/utils/driveDirectoryApi";
import {
  ActiveSource,
  AuthUser,
  SyncProgress,
  DashboardStats,
  DiscoveredFolderItem,
  DiscoveredFileItem,
} from "@/types/driveDirectory";
import { DashboardView } from "./DashboardView";
import { DirectoryView } from "./DirectoryView";
import { FilesView } from "./FilesView";
import { SheetsView } from "./SheetsView";
import { GlobalSearchView } from "./GlobalSearchView";
import { BatchExcelSearch } from "./BatchExcelSearch";
import { SourceFinderView } from "./SourceFinderView";
import { DuplicatesView } from "./DuplicatesView";
import { HistoryView } from "./HistoryView";
import { SettingsView } from "./SettingsView";
import { FullRowModal } from "./FullRowModal";
import { SheetPreviewModal } from "./SheetPreviewModal";
import { ConnectModal } from "./ConnectModal";
import { PriorityConfigModal } from "./PriorityConfigModal";
import { CustomerLookupView } from "./CustomerLookupView";
import { GoogleSheetsSyncView } from "./GoogleSheetsSyncView";
import { MisView } from "./MisView";
import { MisDashboardView } from "./MisDashboardView";
import { MisSearchBookView } from "./MisSearchBookView";
import { F2TicketsApiView } from "./F2TicketsApiView";
import DisbursementMappingView from "./DisbursementMappingView";

export type DirectoryTab =
  | "dashboard"
  | "directory"
  | "files"
  | "sheets"
  | "search"
  | "batch-search"
  | "source-finder"
  | "duplicates"
  | "history"
  | "errors"
  | "settings";

type WorkspaceDomain = "directory" | "customer-mis";

type TopSection =
  | "overview"
  | "search"
  | "batch"
  | "browse"
  | "source-finder"
  | "disbursement-mapping"
  | "duplicates"
  | "ops";

type MisSection =
  | "customer-lookup"
  | "google-sheets-sync"
  | "mis"
  | "mis-dashboard"
  | "mis-search-book"
  | "f2-tickets";

export function DriveDirectoryWorkspace() {
  const { user } = useAuth();
  const currentUser: AuthUser | null = useMemo(
    () =>
      user
        ? {
            id: user.id || "admin",
            username: user.email || "admin",
            name:
              `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
              user.email ||
              "Admin",
            role: "admin",
            status: "active",
          }
        : null,
    [user]
  );

  const [domain, setDomain] = useState<WorkspaceDomain>("directory");
  const [section, setSection] = useState<TopSection>("overview");
  const [misTab, setMisTab] = useState<MisSection>("customer-lookup");
  const [browseSubTab, setBrowseSubTab] = useState<"directory" | "files" | "sheets">("files");
  const [opsSubTab, setOpsSubTab] = useState<"history" | "errors" | "settings">("history");

  const [customerLookupQuery, setCustomerLookupQuery] = useState<string>("");
  const [initialTicketId, setInitialTicketId] = useState<string | number | null>(null);

  const [activeSource, setActiveSource] = useState<ActiveSource | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [progress, setProgress] = useState<SyncProgress>({
    stage: "completed",
    message: "System ready",
  });
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncSummary, setSyncSummary] = useState<{
    level: "ok" | "warn";
    title: string;
    lines: string[];
  } | null>(null);
  const lastSyncRunRef = useRef<number | null>(null);
  const lastSyncErrorRef = useRef<string | null>(null);
  const wasSyncingRef = useRef(false);
  const [dataVersion, setDataVersion] = useState(0);

  const [folders, setFolders] = useState<DiscoveredFolderItem[]>([]);
  const [files, setFiles] = useState<DiscoveredFileItem[]>([]);

  const [activeRecordId, setActiveRecordId] = useState<number | string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    fileId: string;
    sheetName: string;
  } | null>(null);
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isPriorityModalOpen, setIsPriorityModalOpen] = useState(false);
  const [initialSheetsFilter, setInitialSheetsFilter] = useState("");

  const navigateToLegacyTab = (tab: string) => {
    if (tab === "dashboard") setSection("overview");
    else if (tab === "search") setSection("search");
    else if (tab === "batch-search") setSection("batch");
    else if (tab === "source-finder") setSection("source-finder");
    else if (tab === "duplicates") setSection("duplicates");
    else if (tab === "directory" || tab === "files" || tab === "sheets") {
      setBrowseSubTab(tab);
      setSection("browse");
    } else if (tab === "history" || tab === "errors" || tab === "settings") {
      setOpsSubTab(tab);
      setSection("ops");
    }
  };

  const fetchStatus = useCallback(async () => {
    try {
      const res = await dirFetch("/api/status");
      if (!res.ok) return;
      const data = await res.json();
      if (data.activeSource) setActiveSource(data.activeSource);
      setIsSyncing(Boolean(data.isSyncing));

      if (typeof data.syncRunCounter === "number") {
        if (
          lastSyncRunRef.current !== null &&
          data.syncRunCounter > lastSyncRunRef.current &&
          data.syncSummary
        ) {
          setSyncSummary(data.syncSummary);
        }
        lastSyncRunRef.current = data.syncRunCounter;
      }

      if (data.progress) {
        if (data.progress.stage === "error") {
          if (lastSyncErrorRef.current !== data.progress.message) {
            lastSyncErrorRef.current = data.progress.message;
            setNotice(`Drive sync failed: ${data.progress.message}`);
          }
          setProgress({ stage: "completed", message: "System ready" });
        } else {
          setProgress(data.progress);
        }
      }
    } catch {}
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res = await dirFetch("/api/dashboard");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.hasConnectedSource && data?.stats) {
        setStats(data.stats);
        if (data.activeSource) setActiveSource(data.activeSource);
      }
    } catch {}
  }, []);

  const fetchDirectory = useCallback(async () => {
    try {
      const res = await dirFetch("/api/directory");
      if (!res.ok) return;
      const data = await res.json();
      setFolders(data.folders || []);
      setFiles(data.files || []);
    } catch {}
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchStatus();
      void fetchStats();
      void fetchDirectory();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchStatus, fetchStats, fetchDirectory]);

  useEffect(() => {
    const interval = setInterval(
      () => {
        void fetchStatus();
        if (isSyncing) {
          void fetchStats();
          void fetchDirectory();
        }
      },
      isSyncing ? 2000 : 12000
    );
    return () => clearInterval(interval);
  }, [isSyncing, fetchStatus, fetchStats, fetchDirectory]);

  useEffect(() => {
    if (wasSyncingRef.current && !isSyncing) {
      const t = setTimeout(() => {
        void fetchStats();
        void fetchDirectory();
        setDataVersion((v) => v + 1);
      }, 0);
      wasSyncingRef.current = isSyncing;
      return () => clearTimeout(t);
    }
    wasSyncingRef.current = isSyncing;
    return undefined;
  }, [isSyncing, fetchStats, fetchDirectory]);

  const handleSync = async (fullResync: boolean) => {
    try {
      setSyncSummary(null);
      setNotice(null);
      setIsSyncing(true);
      setProgress({
        stage: "discovering",
        message: fullResync
          ? "Full Structure: re-downloading every workbook..."
          : "Syncing Drive directory...",
      });
      const res = await dirFetch("/api/sync", {
        method: "POST",
        body: JSON.stringify({ fullResync }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setNotice((err && err.error) || `Sync failed (HTTP ${res.status})`);
        if (res.status !== 409) setIsSyncing(false);
      }
      await fetchStatus();
    } catch (err: unknown) {
      setIsSyncing(false);
      setNotice(err instanceof Error ? err.message : "Sync could not start");
    }
  };

  const handleConnect = async (rootUrl: string, name?: string) => {
    const res = await dirFetch("/api/connect", {
      method: "POST",
      body: JSON.stringify({ rootUrl, name }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error((err && err.error) || "Connection failed");
    }
    setIsSyncing(true);
    await fetchStatus();
    await fetchStats();
    await fetchDirectory();
  };

  const handleDisconnect = async () => {
    try {
      await dirFetch("/api/disconnect", { method: "POST" });
      setActiveSource(null);
      setStats(null);
      setFolders([]);
      setFiles([]);
    } catch {}
  };

  const handleManageSheets = (workbookName: string) => {
    setInitialSheetsFilter(workbookName);
    setBrowseSubTab("sheets");
    setSection("browse");
    setDomain("directory");
  };

  const handleLookupCustomer = useCallback((phoneOrQuery: string) => {
    setCustomerLookupQuery(phoneOrQuery);
    setMisTab("customer-lookup");
    setDomain("customer-mis");
  }, []);

  const handleNavigateToTicket = useCallback((ticketId: string | number) => {
    setInitialTicketId(ticketId);
    setMisTab("f2-tickets");
    setDomain("customer-mis");
  }, []);

  const handleNavigateToMisSheets = useCallback(() => {
    setMisTab("google-sheets-sync");
    setDomain("customer-mis");
  }, []);

  return (
    <div className="space-y-5">
      {/* MNC Enterprise Command Header */}
      <div className="bg-white border border-gray-200/90 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs transition-colors ${
                domain === "customer-mis"
                  ? "bg-gradient-to-br from-indigo-600 to-blue-700"
                  : "bg-gradient-to-br from-blue-600 to-indigo-700"
              }`}
            >
              {domain === "customer-mis" ? (
                <Database className="w-5 h-5" />
              ) : (
                <Search className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold tracking-tight text-gray-900">
                  MIS Search Book
                </h2>
                {activeSource ? (
                  <a
                    href={activeSource.rootUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold hover:bg-emerald-100 transition-colors"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="truncate max-w-[170px]">{activeSource.name}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold">
                    Drive Not Connected
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {domain === "directory"
                  ? "Google Drive indexing, global search, batch matching, duplicate detection & lead priorities"
                  : "Unified customer 360 lookup, live Google Sheets MIS sync, analyzer, daily dashboard & F2 OMS tickets"}
              </p>
            </div>
          </div>

          {/* Segmented 2-Domain Mode Switcher */}
          <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200/80 rounded-xl self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setDomain("directory")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                domain === "directory"
                  ? "bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>Drive Directory</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  domain === "directory"
                    ? "bg-blue-50 text-blue-700"
                    : "bg-slate-200/70 text-slate-600"
                }`}
              >
                7
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDomain("customer-mis")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                domain === "customer-mis"
                  ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200/70"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UserSearch className="w-3.5 h-3.5" />
              <span>Customer &amp; MIS</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                  domain === "customer-mis"
                    ? "bg-indigo-50 text-indigo-700"
                    : "bg-slate-200/70 text-slate-600"
                }`}
              >
                6
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isSyncing && (
            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl px-3 py-1.5 text-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              <span className="font-semibold text-blue-700 max-w-[180px] truncate">
                {progress.message || "Syncing..."}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsPriorityModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 transition-colors cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-500" />
            <span>Lead Priorities</span>
          </button>

          {domain === "directory" ? (
            <>
              <button
                type="button"
                onClick={() => setIsConnectOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 transition-colors cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5 text-blue-600" />
                <span>{activeSource ? "Change Drive" : "Connect Drive"}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSync(false)}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                <span>Quick Sync</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Full Structure refresh downloads every workbook again from Google Drive and rebuilds the index. Continue?"
                    )
                  ) {
                    handleSync(true);
                  }
                }}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Full Sync</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleLookupCustomer(customerLookupQuery || "")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                  misTab === "customer-lookup"
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                    : "bg-white hover:bg-gray-50 text-gray-700 border-gray-200"
                }`}
              >
                <UserSearch className="w-3.5 h-3.5 text-indigo-600" />
                <span>Lookup 360</span>
              </button>

              <button
                type="button"
                onClick={() => setMisTab("f2-tickets")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer shadow-2xs"
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>F2 Live Tickets</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Notices */}
      {syncSummary && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs ${
            syncSummary.level === "warn"
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          <div>
            <div className="font-bold">{syncSummary.title}</div>
            {syncSummary.lines.length > 0 && (
              <ul className="mt-1.5 list-disc pl-4 space-y-0.5 max-h-36 overflow-y-auto">
                {syncSummary.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSyncSummary(null)}
            className="font-bold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Clean MNC CRM Underline Tab Bar (No double sidebar!) */}
      <div className="bg-white border border-gray-200/90 rounded-2xl shadow-2xs overflow-hidden">
        {domain === "directory" ? (
          <>
            <div className="flex border-b border-gray-200 overflow-x-auto px-2 bg-white">
              <button
                type="button"
                onClick={() => setSection("overview")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "overview"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <LayoutDashboard size={15} />
                <span>Overview</span>
              </button>

              <button
                type="button"
                onClick={() => setSection("search")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "search"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <Search size={15} />
                <span>Global Search</span>
                {stats?.indexedRows ? (
                  <span className="rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 text-[10px] font-bold">
                    {stats.indexedRows.toLocaleString()}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setSection("batch")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "batch"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <ListChecks size={15} />
                <span>Batch Excel Search</span>
              </button>

              <button
                type="button"
                onClick={() => setSection("browse")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "browse"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <FolderTree size={15} />
                <span>Files &amp; Sheets</span>
                {stats?.filesCount ? (
                  <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-0.5 text-[10px] font-bold">
                    {stats.filesCount}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setSection("source-finder")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "source-finder"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <Compass size={15} />
                <span>Source Finder</span>
              </button>
              <button
                type="button"
                onClick={() => setSection("disbursement-mapping")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "disbursement-mapping"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <Landmark size={15} />
                <span>Disbursement Mapping</span>
              </button>

              <button
                type="button"
                onClick={() => setSection("duplicates")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "duplicates"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <Copy size={15} />
                <span>Duplicates</span>
                {stats?.duplicateGroups ? (
                  <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
                    {stats.duplicateGroups.toLocaleString()}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setSection("ops")}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  section === "ops"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                <History size={15} />
                <span>Sync &amp; Config</span>
              </button>
            </div>

            {/* Sub-switcher pill strip for Files & Sheets OR Sync & Config */}
            {section === "browse" && (
              <div className="flex flex-wrap items-center gap-2 px-5 py-3 bg-gray-50/70 border-b border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setInitialSheetsFilter("");
                    setBrowseSubTab("directory");
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    browseSubTab === "directory"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <FolderTree size={13} />
                  <span>Directory ({folders.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInitialSheetsFilter("");
                    setBrowseSubTab("files");
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    browseSubTab === "files"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <FileSpreadsheet size={13} />
                  <span>Workbooks ({files.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrowseSubTab("sheets")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    browseSubTab === "sheets"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <Layers size={13} />
                  <span>Worksheets ({stats?.sheetsCount || 0})</span>
                </button>
              </div>
            )}

            {section === "ops" && (
              <div className="flex flex-wrap items-center gap-2 px-5 py-3 bg-gray-50/70 border-b border-gray-200">
                <button
                  type="button"
                  onClick={() => setOpsSubTab("history")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    opsSubTab === "history"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <History size={13} />
                  <span>Sync History</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpsSubTab("errors")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    opsSubTab === "errors"
                      ? "bg-rose-600 text-white shadow-2xs"
                      : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <AlertTriangle size={13} />
                  <span>Sync Errors ({stats?.errorsCount || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpsSubTab("settings")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    opsSubTab === "settings"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  <Settings size={13} />
                  <span>Drive Settings</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex border-b border-gray-200 overflow-x-auto px-2 bg-white">
            <button
              type="button"
              onClick={() => setMisTab("customer-lookup")}
              className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                misTab === "customer-lookup"
                  ? "border-indigo-600 text-indigo-700 bg-indigo-50/30"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <UserSearch size={15} />
              <span>Customer Lookup</span>
            </button>

            <button
              type="button"
              onClick={() => setMisTab("google-sheets-sync")}
              className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                misTab === "google-sheets-sync"
                  ? "border-indigo-600 text-indigo-700 bg-indigo-50/30"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <FileSpreadsheet size={15} />
              <span>Google Sheets MIS</span>
            </button>

            <button
              type="button"
              onClick={() => setMisTab("mis")}
              className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                misTab === "mis"
                  ? "border-indigo-600 text-indigo-700 bg-indigo-50/30"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <Sparkles size={15} />
              <span>MIS Analyzer</span>
            </button>

            <button
              type="button"
              onClick={() => setMisTab("mis-dashboard")}
              className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                misTab === "mis-dashboard"
                  ? "border-indigo-600 text-indigo-700 bg-indigo-50/30"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <CalendarDays size={15} />
              <span>MIS Dashboard</span>
            </button>

            <button
              type="button"
              onClick={() => setMisTab("mis-search-book")}
              className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                misTab === "mis-search-book"
                  ? "border-indigo-600 text-indigo-700 bg-indigo-50/30"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <BookOpen size={15} />
              <span>MIS Search Book</span>
            </button>

            <button
              type="button"
              onClick={() => setMisTab("f2-tickets")}
              className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                misTab === "f2-tickets"
                  ? "border-indigo-600 text-indigo-700 bg-indigo-50/30"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <Ticket size={15} />
              <span>F2 Live Tickets</span>
            </button>
          </div>
        )}

        {/* Active View Content */}
        <div className="p-4 sm:p-5 bg-slate-50/40" key={`${domain}-${dataVersion}`}>
          {domain === "directory" ? (
            <>
              {section === "overview" && (
                <DashboardView
                  stats={stats}
                  activeSource={activeSource}
                  onNavigate={navigateToLegacyTab}
                  onOpenConnect={() => setIsConnectOpen(true)}
                  onOpenPriorityConfig={() => setIsPriorityModalOpen(true)}
                  onSync={handleSync}
                />
              )}

              {section === "search" && (
                <GlobalSearchView
                  onViewRecord={(id) => setActiveRecordId(id)}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onLookupCustomer={handleLookupCustomer}
                />
              )}

              {section === "batch" && (
                <BatchExcelSearch
                  onViewRecord={(id) => setActiveRecordId(id)}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onLookupCustomer={handleLookupCustomer}
                />
              )}

              {section === "browse" && browseSubTab === "directory" && (
                <DirectoryView
                  folders={folders}
                  files={files}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onManageSheets={handleManageSheets}
                />
              )}

              {section === "browse" && browseSubTab === "files" && (
                <FilesView
                  files={files}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onManageSheets={handleManageSheets}
                />
              )}

              {section === "browse" && browseSubTab === "sheets" && (
                <SheetsView
                  initialSearchTerm={initialSheetsFilter}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                />
              )}

              {section === "source-finder" && (
                <SourceFinderView
                  onViewRecord={(id) => setActiveRecordId(id)}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onLookupCustomer={handleLookupCustomer}
                />
              )}
              {section === "disbursement-mapping" && (
                <DisbursementMappingView
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName: sheetName || "" })
                  }
                />
              )}

              {section === "duplicates" && (
                <DuplicatesView
                  onViewRecord={(id) => setActiveRecordId(id)}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onLookupCustomer={handleLookupCustomer}
                />
              )}

              {section === "ops" && opsSubTab === "history" && (
                <HistoryView
                  initialSection="runs"
                  onTriggerSync={() => handleSync(false)}
                />
              )}

              {section === "ops" && opsSubTab === "errors" && (
                <HistoryView
                  initialSection="errors"
                  onTriggerSync={() => handleSync(false)}
                />
              )}

              {section === "ops" && opsSubTab === "settings" && (
                <SettingsView
                  activeSource={activeSource}
                  onOpenConnect={() => setIsConnectOpen(true)}
                  onSync={handleSync}
                  onDisconnect={handleDisconnect}
                  onOpenPriorityConfig={() => setIsPriorityModalOpen(true)}
                />
              )}
            </>
          ) : (
            <>
              {misTab === "customer-lookup" && (
                <CustomerLookupView
                  initialQuery={customerLookupQuery}
                  currentUser={currentUser}
                  onOpenRowModal={(id) => setActiveRecordId(id)}
                  onNavigateToMIS={handleNavigateToMisSheets}
                  onNavigateToTicket={handleNavigateToTicket}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                />
              )}

              {misTab === "google-sheets-sync" && (
                <GoogleSheetsSyncView
                  currentUser={currentUser}
                  onNavigateToLookup={() => setMisTab("customer-lookup")}
                />
              )}

              {misTab === "mis" && (
                <MisView
                  onViewRecord={(id) => setActiveRecordId(id)}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onLookupCustomer={handleLookupCustomer}
                />
              )}

              {misTab === "mis-dashboard" && (
                <MisDashboardView
                  onViewRecord={(id) => setActiveRecordId(id)}
                  onLookupCustomer={handleLookupCustomer}
                  onNavigateToTicket={handleNavigateToTicket}
                />
              )}

              {misTab === "mis-search-book" && (
                <MisSearchBookView
                  onViewRecord={(id) => setActiveRecordId(id)}
                  onPreviewSheet={(fileId, sheetName) =>
                    setPreviewTarget({ fileId, sheetName })
                  }
                  onLookupCustomer={handleLookupCustomer}
                />
              )}

              {misTab === "f2-tickets" && (
                <F2TicketsApiView
                  initialTicketId={initialTicketId}
                  onBackToLookup={() => setMisTab("customer-lookup")}
                  onClearInitialTicketId={() => setInitialTicketId(null)}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* Shared Modals */}
      {activeRecordId !== null && (
        <FullRowModal
          recordId={activeRecordId}
          onClose={() => setActiveRecordId(null)}
          onPreviewSheet={(fileId, sheetName) =>
            setPreviewTarget({ fileId, sheetName })
          }
          onLookupCustomer={handleLookupCustomer}
          onNavigateToTicket={handleNavigateToTicket}
        />
      )}

      {previewTarget !== null && (
        <SheetPreviewModal
          fileId={previewTarget.fileId}
          sheetName={previewTarget.sheetName}
          onClose={() => setPreviewTarget(null)}
          onViewRecord={(id) => setActiveRecordId(id)}
          onSwitchSheet={(fileId, sheetName) =>
            setPreviewTarget({ fileId, sheetName })
          }
        />
      )}

      <ConnectModal
        isOpen={isConnectOpen}
        onClose={() => setIsConnectOpen(false)}
        onConnect={handleConnect}
        currentRootUrl={activeSource?.rootUrl}
      />

      <PriorityConfigModal
        isOpen={isPriorityModalOpen}
        onClose={() => setIsPriorityModalOpen(false)}
      />
    </div>
  );
}
