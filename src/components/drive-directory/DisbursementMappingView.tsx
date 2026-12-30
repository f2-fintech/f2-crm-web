"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Download,
  RefreshCw,
  FileSpreadsheet,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  Calendar,
  Database,
  Landmark,
  IndianRupee,
} from "lucide-react";
import { dirFetch } from "@/utils/driveDirectoryApi";

interface DisbursementMappingItem {
  key: string;
  customerName: string;
  phone: string;
  leadId?: string;
  omsTicketId?: string;
  disbursedAmount: number;
  lender: string;
  disbursedDate: string;
  leadOrigin: "CRM" | "MIS" | "CRM + MIS";
  matchedInDrive: boolean;
  driveFileId: string;
  driveFileName: string;
  driveFolderPath: string;
  driveSheetName: string;
  driveRowNum: number | null;
  uploadDate: string;
  syncDate: string;
  dataSource: string;
}

interface DisbursementSummary {
  totalDisbursed: number;
  mappedInDrive: number;
  unmapped: number;
  totalDisbursedAmount: number;
}

interface Props {
  onPreviewSheet: (fileId: string, sheetName?: string) => void;
}

const formatINR = (val: number) => {
  if (!val || Number.isNaN(val)) return "—";
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
};

const formatDateShort = (raw?: string) => {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export default function DisbursementMappingView({ onPreviewSheet }: Props) {
  const [items, setItems] = useState<DisbursementMappingItem[]>([]);
  const [summary, setSummary] = useState<DisbursementSummary>({
    totalDisbursed: 0,
    mappedInDrive: 0,
    unmapped: 0,
    totalDisbursedAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "mapped" | "unmapped">("all");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchMapping = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (filter !== "all") params.set("filter", filter);
      params.set("limit", "300");

      const res = await dirFetch(`/api/disbursement-mapping?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || `Failed (${res.status})`);
      }
      setItems(Array.isArray(data?.items) ? data.items : []);
      if (data?.summary) setSummary(data.summary);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to load disbursement mapping";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, filter]);

  useEffect(() => {
    fetchMapping();
  }, [fetchMapping]);

  const handleExport = async () => {
    try {
      setExporting(true);
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (filter !== "all") params.set("filter", filter);
      const res = await dirFetch(
        `/api/disbursement-mapping/export?${params.toString()}`,
      );
      if (!res.ok) {
        throw new Error(`Excel export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `F2_Drive_Disbursement_Mapping_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Excel export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-blue-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Google Drive Disbursement Mapping
          </h2>
          <p className="mt-0.5 text-xs text-gray-600">
            Trace every disbursed CRM &amp; MIS lead back to its original Google Drive workbook,
            folder path, upload date, and data source.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchMapping}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Download size={13} />
            )}
            Export Excel
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Total Disbursed Leads</span>
            <Landmark size={15} className="text-blue-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-gray-900">
            {summary.totalDisbursed.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">CRM + MIS combined</p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
            <span>Mapped to Original Drive File</span>
            <CheckCircle2 size={15} className="text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-900">
            {summary.mappedInDrive.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700">
            {summary.totalDisbursed > 0
              ? `${Math.round((summary.mappedInDrive / summary.totalDisbursed) * 100)}% trace rate`
              : "No records"}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-amber-700">
            <span>Not Matched in Drive</span>
            <AlertCircle size={15} className="text-amber-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-amber-900">
            {summary.unmapped.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-700">
            Direct CRM / unindexed upload
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-indigo-700">
            <span>Disbursed Volume</span>
            <IndianRupee size={15} className="text-indigo-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-indigo-900">
            {formatINR(summary.totalDisbursedAmount)}
          </p>
          <p className="mt-0.5 text-[11px] text-indigo-700">Across tracked cases</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, phone, Drive file, lender, source..."
            className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-xs text-gray-900 outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 p-1">
          {(
            [
              { id: "all", label: `All (${summary.totalDisbursed})` },
              { id: "mapped", label: `Mapped (${summary.mappedInDrive})` },
              { id: "unmapped", label: `Unmapped (${summary.unmapped})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                filter === pill.id
                  ? "bg-white text-blue-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Results Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-gray-500">
            <Loader2 size={16} className="animate-spin text-blue-600" />
            Matching disbursed leads against indexed Google Drive files...
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-xs text-gray-500">
            No disbursed leads match the current search or filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
              <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Customer / Phone</th>
                  <th className="px-4 py-3">Disbursed Info</th>
                  <th className="px-4 py-3">Original Drive File &amp; Tab</th>
                  <th className="px-4 py-3">Upload &amp; Sync Date</th>
                  <th className="px-4 py-3">Data Source</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => (
                  <tr key={item.key} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-gray-900">
                        {item.customerName || "Unknown"}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-gray-600">
                        {item.phone || "—"}
                      </div>
                      <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {item.leadOrigin}
                        {item.leadId ? ` • ${item.leadId}` : ""}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="font-bold text-emerald-700">
                        {formatINR(item.disbursedAmount)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-gray-700">
                        {item.lender || "—"}
                      </div>
                      <div className="mt-0.5 text-[10px] text-gray-500">
                        {item.disbursedDate ? formatDateShort(item.disbursedDate) : "—"}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      {item.matchedInDrive ? (
                        <div>
                          <div className="flex items-center gap-1.5 font-semibold text-gray-900">
                            <FileSpreadsheet
                              size={13}
                              className="shrink-0 text-emerald-600"
                            />
                            <span className="break-all">{item.driveFileName}</span>
                          </div>
                          {item.driveFolderPath && (
                            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-gray-500">
                              <FolderOpen size={11} className="shrink-0" />
                              <span className="truncate max-w-[260px]">
                                {item.driveFolderPath}
                              </span>
                            </div>
                          )}
                          <div className="mt-1 text-[11px] text-blue-700">
                            Tab: {item.driveSheetName || "Sheet1"}
                            {item.driveRowNum ? ` • Row #${item.driveRowNum}` : ""}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          <AlertCircle size={11} />
                          Not indexed in Drive
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top text-[11px] text-gray-700">
                      <div className="flex items-center gap-1">
                        <Calendar size={11} className="text-gray-400" />
                        <span>Upload: {formatDateShort(item.uploadDate)}</span>
                      </div>
                      {item.syncDate && (
                        <div className="mt-1 text-[10px] text-gray-500">
                          Synced: {formatDateShort(item.syncDate)}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-800">
                        <Database size={11} />
                        {item.dataSource}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-top text-right">
                      {item.matchedInDrive && item.driveFileId ? (
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewSheet(
                              item.driveFileId,
                              item.driveSheetName || undefined,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Eye size={12} />
                          Preview Sheet
                        </button>
                      ) : (
                        <span className="text-[11px] text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
