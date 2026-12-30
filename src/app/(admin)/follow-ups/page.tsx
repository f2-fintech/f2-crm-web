"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Phone,
  PhoneCall,
  Mail,
  MessageCircle,
  Users,
  Check,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  CalendarClock,
  X,
  Loader2,
} from "lucide-react";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import FollowUpInsights from "./FollowUpInsights";
import {
  followUpService,
  FollowUpDashboardStats,
  FollowUpLeadRef,
  FollowUpMode,
  FollowUpPriority,
  FollowUpRecord,
} from "@/services/followUpService";
import { useAuth } from "@/hooks/useAuth";
import QuickCallDispositionModal, {
  QuickCallTarget,
} from "@/components/dialer/QuickCallDispositionModal";

type BucketFilter =
  | "Pending"
  | "Overdue"
  | "Today"
  | "Upcoming"
  | "Completed"
  | "All";

function getBucket(item: FollowUpRecord): Exclude<BucketFilter, "Pending" | "All"> {
  if (item.status === "COMPLETED") return "Completed";
  if (item.status === "MISSED") return "Overdue";

  const d = new Date(item.followUpDate);
  if (Number.isNaN(d.getTime())) return "Upcoming";

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  if (d < startOfToday) return "Overdue";
  if (d <= endOfToday) return "Today";
  return "Upcoming";
}

function formatFollowUpDate(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getTomorrowDateInput(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export default function FollowUpsPage() {
  const { user, isAdmin, isSuperAdmin, isSubAdmin } = useAuth();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const isGlobalAdmin = mounted && (isAdmin || isSuperAdmin || isSubAdmin);

  const [bucketFilter, setBucketFilter] = useState<BucketFilter>("Pending");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [modeFilter, setModeFilter] = useState<string>("ALL");
  const [searchText, setSearchText] = useState<string>("");

  const [items, setItems] = useState<FollowUpRecord[]>([]);
  const [stats, setStats] = useState<FollowUpDashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick Call & Dispose modal
  const [quickCallTarget, setQuickCallTarget] = useState<QuickCallTarget | null>(null);

  // Schedule / Reschedule modal state
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [rescheduleItem, setRescheduleItem] = useState<FollowUpRecord | null>(null);
  const [selectableLeads, setSelectableLeads] = useState<FollowUpLeadRef[]>([]);
  const [leadSearch, setLeadSearch] = useState<string>("");
  const [loadingLeads, setLoadingLeads] = useState<boolean>(false);

  const [formLeadId, setFormLeadId] = useState<string>("");
  const [formDate, setFormDate] = useState<string>("");
  const [formTime, setFormTime] = useState<string>("11:00 AM");
  const [formMode, setFormMode] = useState<FollowUpMode>("CALL");
  const [formPriority, setFormPriority] = useState<FollowUpPriority>("HIGH");
  const [formRemarks, setFormRemarks] = useState<string>("");
  const [savingForm, setSavingForm] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadAll = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [listRes, statsRes] = await Promise.all([
        followUpService.getAll({ limit: 200 }),
        followUpService.getStats(),
      ]);
      setItems(Array.isArray(listRes?.data) ? listRes.data : []);
      setStats(statsRes?.data || null);
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setError(
        eObj?.response?.data?.message || eObj?.message || "Failed to load follow-ups",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const loadLeadsForPicker = useCallback(async (q?: string) => {
    setLoadingLeads(true);
    try {
      const list = await followUpService.getSelectableLeads(q);
      setSelectableLeads(list);
      if (list.length > 0) {
        setFormLeadId((prev) => prev || list[0]._id);
      }
    } catch {
      setSelectableLeads([]);
    } finally {
      setLoadingLeads(false);
    }
  }, []);

  const openCreateModal = () => {
    setRescheduleItem(null);
    setFormLeadId("");
    setFormDate(getTomorrowDateInput());
    setFormTime("11:00 AM");
    setFormMode("CALL");
    setFormPriority("HIGH");
    setFormRemarks("");
    setFormError(null);
    setShowCreateModal(true);
    loadLeadsForPicker("");
  };

  const openRescheduleModal = (item: FollowUpRecord) => {
    setRescheduleItem(item);
    setFormDate(
      item.followUpDate ? new Date(item.followUpDate).toISOString().slice(0, 10) : getTomorrowDateInput(),
    );
    setFormTime(item.followUpTime || "11:00 AM");
    setFormMode(item.mode || "CALL");
    setFormPriority(item.priority || "MEDIUM");
    setFormRemarks(item.remarks || "");
    setFormError(null);
    setShowCreateModal(true);
  };

  const handleComplete = async (item: FollowUpRecord) => {
    setBusyId(item._id);
    try {
      await followUpService.changeStatus(item._id, "COMPLETED");
      await loadAll(true);
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setError(eObj?.response?.data?.message || eObj?.message || "Failed to update status");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: FollowUpRecord) => {
    if (!window.confirm(`Delete follow-up ${item.followUpId}?`)) return;
    setBusyId(item._id);
    try {
      await followUpService.remove(item._id);
      await loadAll(true);
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setError(eObj?.response?.data?.message || eObj?.message || "Failed to delete follow-up");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavingForm(true);
    try {
      if (rescheduleItem) {
        await followUpService.update(rescheduleItem._id, {
          followUpDate: formDate,
          followUpTime: formTime.trim() || "11:00 AM",
          mode: formMode,
          priority: formPriority,
          remarks: formRemarks.trim(),
          status: "PENDING",
        });
      } else {
        if (!formLeadId) {
          setFormError("Please select a lead first.");
          setSavingForm(false);
          return;
        }
        await followUpService.create({
          leadId: formLeadId,
          assignedTo: user?._id || user?.id || undefined,
          followUpDate: formDate,
          followUpTime: formTime.trim() || "11:00 AM",
          mode: formMode,
          priority: formPriority,
          remarks: formRemarks.trim(),
        });
      }
      setShowCreateModal(false);
      await loadAll(true);
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setFormError(
        eObj?.response?.data?.message || eObj?.message || "Failed to save follow-up",
      );
    } finally {
      setSavingForm(false);
    }
  };

  const bucketCounts = useMemo(() => {
    let pending = 0;
    let overdue = 0;
    let today = 0;
    let upcoming = 0;
    let completed = 0;
    for (const item of items) {
      const b = getBucket(item);
      if (b === "Completed") {
        completed += 1;
      } else if (item.status !== "CANCELLED") {
        pending += 1;
        if (b === "Overdue") overdue += 1;
        else if (b === "Today") today += 1;
        else upcoming += 1;
      }
    }
    return {
      Pending: pending,
      Overdue: overdue,
      Today: today,
      Upcoming: upcoming,
      Completed: completed,
      All: items.length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (item.status === "CANCELLED" && bucketFilter !== "All") return false;
      const b = getBucket(item);

      if (bucketFilter === "Pending") {
        if (b === "Completed") return false;
      } else if (bucketFilter !== "All" && b !== bucketFilter) {
        return false;
      }

      if (sourceFilter !== "ALL") {
        if (sourceFilter === "DIALER") {
          if (item.source !== "POWER_DIALER" && item.source !== "DIALER_CDR") {
            return false;
          }
        } else if ((item.source || "CRM") !== sourceFilter) {
          return false;
        }
      }

      if (priorityFilter !== "ALL" && item.priority !== priorityFilter) return false;
      if (modeFilter !== "ALL" && item.mode !== modeFilter) return false;

      if (q) {
        const leadObj =
          item.leadId && typeof item.leadId === "object" ? item.leadId : null;
        const assigneeObj =
          item.assignedTo && typeof item.assignedTo === "object"
            ? item.assignedTo
            : null;
        const hay = [
          item.followUpId,
          item.remarks,
          item.dispositionBadge,
          item.sheetTitle,
          item.source,
          leadObj?.fullName,
          leadObj?.phone,
          leadObj?.leadId,
          leadObj?.loanType,
          assigneeObj?.firstName,
          assigneeObj?.lastName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, bucketFilter, sourceFilter, priorityFilter, modeFilter, searchText]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <PageBreadcrumb pageTitle="Agent Follow-Ups & Tasks" />
          <p className="mt-1 text-sm text-gray-500">
            {isGlobalAdmin
              ? "Company-wide live follow-ups synced with CRM leads & Power Dialer."
              : "Live follow-ups scoped to your reporting hierarchy, synced with CRM leads & Power Dialer."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadAll(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin text-indigo-600" : ""} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer"
          >
            <Plus size={15} />
            Schedule Follow-Up
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle size={15} />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadAll(true)}
            className="underline font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <FollowUpInsights insights={stats?.insights || []} />

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
          <input
            type="text"
            placeholder="Search lead, phone, ID, remarks..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-9 pr-3 py-1.5 text-xs font-medium text-gray-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-bold text-indigo-800 cursor-pointer"
          >
            <option value="ALL">All Sources ({items.length})</option>
            <option value="NOTION">
              Notion Dispositions ({items.filter((i) => i.source === "NOTION").length})
            </option>
            <option value="DIALER">
              Dialer &amp; Power Dialer ({items.filter((i) => i.source === "POWER_DIALER" || i.source === "DIALER_CDR").length})
            </option>
            <option value="CRM">
              CRM Manual ({items.filter((i) => !i.source || i.source === "CRM").length})
            </option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 cursor-pointer"
          >
            <option value="ALL">All Priorities</option>
            <option value="HIGH">High Priority</option>
            <option value="MEDIUM">Medium Priority</option>
            <option value="LOW">Low Priority</option>
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 cursor-pointer"
          >
            <option value="ALL">All Modes</option>
            <option value="CALL">Call</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="EMAIL">Email</option>
            <option value="SMS">SMS</option>
            <option value="MEETING">Meeting</option>
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-4 border-b border-gray-200">
        {(["Pending", "Overdue", "Today", "Upcoming", "Completed", "All"] as BucketFilter[]).map((f) => (
          <button
            key={f}
            onClick={() => setBucketFilter(f)}
            className={`pb-3 px-1 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
              bucketFilter === f
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {f === "Pending" ? "All Pending" : f}
            <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
              {bucketCounts[f]}
            </span>
          </button>
        ))}
      </div>

      {/* Dynamic List */}
      <div className="grid grid-cols-1 gap-3.5">
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-gray-500">
            <Loader2 size={28} className="animate-spin text-indigo-600 mb-3" />
            <p className="text-xs font-semibold">Loading live follow-ups from database...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50 py-16 text-center px-4">
            <CheckCircle2 size={46} className="text-emerald-500 mb-3" />
            <h3 className="text-lg font-bold text-gray-900">All caught up!</h3>
            <p className="text-sm text-gray-500 mt-1">
              No live follow-ups in this view. Schedule one above or log a callback from Power Dialer / Leads.
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const leadObj =
              item.leadId && typeof item.leadId === "object" ? item.leadId : null;
            const assigneeObj =
              item.assignedTo && typeof item.assignedTo === "object"
                ? item.assignedTo
                : null;
            const bucket = getBucket(item);
            const leadName = leadObj?.fullName || "Unnamed Lead";
            const leadPhone = leadObj?.phone || "";
            const assigneeName = assigneeObj
              ? `${assigneeObj.firstName || ""} ${assigneeObj.lastName || ""}`.trim()
              : "";
            const isCompleted = item.status === "COMPLETED";

            return (
              <div
                key={item._id}
                className={`group relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border bg-white p-5 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.08)] transition-all hover:shadow-md ${
                  bucket === "Overdue" && !isCompleted
                    ? "border-rose-200/90"
                    : "border-gray-100 hover:border-indigo-100"
                }`}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <button
                    type="button"
                    disabled={isCompleted || busyId === item._id}
                    onClick={() => handleComplete(item)}
                    title={isCompleted ? "Completed" : "Mark Completed"}
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors cursor-pointer ${
                      isCompleted
                        ? "border-emerald-500 bg-emerald-50 text-emerald-600 cursor-default"
                        : "border-gray-200 text-transparent hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600"
                    }`}
                  >
                    {busyId === item._id ? (
                      <Loader2 size={16} className="animate-spin text-indigo-600" />
                    ) : (
                      <Check size={19} />
                    )}
                  </button>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-400">
                        {item.followUpId}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider border ${
                          item.source === "NOTION"
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : item.source === "POWER_DIALER" || item.source === "DIALER_CDR"
                              ? "bg-sky-50 text-sky-700 border-sky-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {item.source === "NOTION"
                          ? "Notion"
                          : item.source === "POWER_DIALER"
                            ? "Power Dialer"
                            : item.source === "DIALER_CDR"
                              ? "Dialer CDR"
                              : "CRM"}
                      </span>
                      {item.dispositionBadge && (
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 border border-indigo-200">
                          {item.dispositionBadge}
                        </span>
                      )}
                      <h3 className={`font-bold text-gray-900 ${isCompleted ? "line-through opacity-70" : ""}`}>
                        {item.remarks || `${item.mode} Follow-up with ${leadName}`}
                      </h3>

                      {bucket === "Overdue" && !isCompleted && (
                        <span className="flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 border border-rose-200">
                          <AlertCircle size={11} /> Overdue
                        </span>
                      )}
                      {bucket === "Today" && !isCompleted && (
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 border border-indigo-200">
                          Due Today
                        </span>
                      )}
                      {item.priority === "HIGH" && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 border border-amber-200">
                          High Priority
                        </span>
                      )}
                      {isCompleted && (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 border border-emerald-200">
                          Completed
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-gray-500">
                      <span className="flex items-center gap-1.5 font-bold text-indigo-700">
                        {item.mode === "CALL" ? (
                          <Phone size={13} />
                        ) : item.mode === "WHATSAPP" ? (
                          <MessageCircle size={13} className="text-emerald-600" />
                        ) : item.mode === "EMAIL" ? (
                          <Mail size={13} />
                        ) : (
                          <Calendar size={13} />
                        )}
                        {leadName}
                        {leadObj?.leadId ? ` (${leadObj.leadId})` : ""}
                      </span>

                      {leadPhone && (
                        <span className="font-mono font-semibold text-gray-700">
                          {leadPhone}
                        </span>
                      )}

                      {leadObj?.loanType && (
                        <span>
                          {leadObj.loanType}
                          {leadObj.loanAmount
                            ? ` • Rs.${Number(leadObj.loanAmount).toLocaleString("en-IN")}`
                            : ""}
                        </span>
                      )}

                      <span className="flex items-center gap-1 text-gray-600">
                        <Clock size={13} />
                        {formatFollowUpDate(item.followUpDate)}
                        {item.followUpTime ? ` • ${item.followUpTime}` : ""}
                      </span>

                      {assigneeName && (
                        <span className="flex items-center gap-1 text-slate-600">
                          <Users size={12} />
                          {assigneeName}
                        </span>
                      )}

                      {item.sheetTitle && (
                        <span className="text-[11px] text-purple-700 font-semibold">
                          Sheet: {item.sheetTitle}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  {leadPhone && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuickCallTarget({
                          phone: leadPhone,
                          customerName: leadName,
                          leadMongoId: leadObj?._id,
                          leadId: leadObj?.leadId,
                          source: "FOLLOW_UPS_PAGE",
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                      title="Click-to-Call & Log Disposition"
                    >
                      <PhoneCall size={13} />
                      Call
                    </button>
                  )}

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => openRescheduleModal(item)}
                      className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 hover:bg-indigo-50 hover:border-indigo-200 text-gray-700 hover:text-indigo-700 px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                      title="Reschedule / Edit Follow-Up"
                    >
                      <CalendarClock size={13} />
                      Reschedule
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId === item._id}
                    onClick={() => handleDelete(item)}
                    className="p-2 rounded-xl text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Delete Follow-Up"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create / Reschedule Follow-Up Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold">
                {rescheduleItem
                  ? `Reschedule ${rescheduleItem.followUpId}`
                  : "Schedule New Follow-Up"}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-3.5 text-xs">
              {!rescheduleItem && (
                <div className="space-y-1.5">
                  <label className="block font-bold text-slate-700">Select CRM Lead</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="Filter leads by name or phone..."
                      value={leadSearch}
                      onChange={(e) => setLeadSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          loadLeadsForPicker(leadSearch);
                        }
                      }}
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => loadLeadsForPicker(leadSearch)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                    >
                      Search
                    </button>
                  </div>
                  <select
                    value={formLeadId}
                    onChange={(e) => setFormLeadId(e.target.value)}
                    disabled={loadingLeads}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    {selectableLeads.length === 0 ? (
                      <option value="">
                        {loadingLeads ? "Loading leads..." : "No leads found"}
                      </option>
                    ) : (
                      selectableLeads.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.fullName || "Unnamed"} ({l.phone || "No phone"})
                          {l.loanType ? ` - ${l.loanType}` : ""}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Time</label>
                  <input
                    type="text"
                    required
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    placeholder="11:00 AM"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mode</label>
                  <select
                    value={formMode}
                    onChange={(e) => setFormMode(e.target.value as FollowUpMode)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CALL">CALL</option>
                    <option value="WHATSAPP">WHATSAPP</option>
                    <option value="EMAIL">EMAIL</option>
                    <option value="SMS">SMS</option>
                    <option value="MEETING">MEETING</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as FollowUpPriority)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  placeholder="Call agenda or callback note..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 font-semibold">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {savingForm && <Loader2 size={13} className="animate-spin" />}
                  {rescheduleItem ? "Save Changes" : "Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QuickCallDispositionModal
        target={quickCallTarget}
        onClose={() => setQuickCallTarget(null)}
        onSaved={() => loadAll(true)}
      />
    </div>
  );
}
