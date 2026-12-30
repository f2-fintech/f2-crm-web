"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  PhoneCall,
  PhoneForwarded,
  SkipForward,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  Calendar,
  Flame,
  Ban,
  FileCheck2,
  PhoneMissed,
  PhoneOff,
  Loader2,
  MessageCircle,
  Sparkles,
  UserCheck,
  Briefcase,
  FileSpreadsheet,
  FolderSearch,
  Copy,
  Check,
  AlertCircle,
  Zap,
} from "lucide-react";
import {
  powerDialerService,
  PowerDispositionCode,
  PowerQueueItem,
} from "@/services/powerDialerService";
import {
  aiSummaryService,
  Caller360Response,
} from "@/services/aiSummaryService";

export interface PowerDialInitialTarget {
  phone: string;
  customerName?: string;
  leadMongoId?: string;
  leadId?: string;
}

interface PowerDialerWorkspaceProps {
  initialTarget?: PowerDialInitialTarget | null;
}

const DISPOSITION_OPTIONS: Array<{
  code: PowerDispositionCode;
  label: string;
  hint: string;
  style: string;
  activeStyle: string;
  suggestFollowUp?: boolean;
  icon: React.ReactNode;
}> = [
  {
    code: "INTERESTED",
    label: "Interested",
    hint: "Lead -> QUALIFIED",
    style: "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100",
    activeStyle: "border-emerald-600 bg-emerald-600 text-white shadow-sm",
    suggestFollowUp: true,
    icon: <Flame size={13} />,
  },
  {
    code: "DOCS_PENDING",
    label: "Docs Pending",
    hint: "Lead -> QUALIFIED",
    style: "border-indigo-200 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100",
    activeStyle: "border-indigo-600 bg-indigo-600 text-white shadow-sm",
    suggestFollowUp: true,
    icon: <FileCheck2 size={13} />,
  },
  {
    code: "CALLBACK",
    label: "Callback",
    hint: "Schedule time",
    style: "border-sky-200 bg-sky-50/70 text-sky-800 hover:bg-sky-100",
    activeStyle: "border-sky-600 bg-sky-600 text-white shadow-sm",
    suggestFollowUp: true,
    icon: <Clock size={13} />,
  },
  {
    code: "RNR",
    label: "RNR",
    hint: "Ring No Response",
    style: "border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100",
    activeStyle: "border-amber-500 bg-amber-500 text-white shadow-sm",
    suggestFollowUp: true,
    icon: <PhoneMissed size={13} />,
  },
  {
    code: "BUSY",
    label: "Busy",
    hint: "Line busy",
    style: "border-orange-200 bg-orange-50/70 text-orange-800 hover:bg-orange-100",
    activeStyle: "border-orange-500 bg-orange-500 text-white shadow-sm",
    icon: <PhoneOff size={13} />,
  },
  {
    code: "NOT_INTERESTED",
    label: "Not Interested",
    hint: "Mark LOST",
    style: "border-rose-200 bg-rose-50/70 text-rose-800 hover:bg-rose-100",
    activeStyle: "border-rose-600 bg-rose-600 text-white shadow-sm",
    icon: <Ban size={13} />,
  },
  {
    code: "WRONG_NUMBER",
    label: "Wrong No",
    hint: "Mark LOST",
    style: "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200",
    activeStyle: "border-slate-700 bg-slate-800 text-white shadow-sm",
    icon: <AlertCircle size={13} />,
  },
];

function getTomorrowISO(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export default function PowerDialerWorkspace({
  initialTarget,
}: PowerDialerWorkspaceProps) {
  const [source, setSource] = useState<"leads" | "followups">("leads");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchText, setSearchText] = useState<string>("");
  const [queue, setQueue] = useState<PowerQueueItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState<boolean>(false);
  const [queueError, setQueueError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [copiedPhone, setCopiedPhone] = useState<boolean>(false);

  // Calling + Disposition state
  const [dialing, setDialing] = useState<boolean>(false);
  const [dialBanner, setDialBanner] = useState<string | null>(null);
  const [selectedDisposition, setSelectedDisposition] =
    useState<PowerDispositionCode>("INTERESTED");
  const [remarks, setRemarks] = useState<string>("");
  const [followUpDate, setFollowUpDate] = useState<string>("");
  const [followUpTime, setFollowUpTime] = useState<string>("11:00 AM");
  const [updateLeadStatus, setUpdateLeadStatus] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: "ok" | "err";
    text: string;
    waUrl?: string;
    waLabel?: string;
  } | null>(null);

  // Embedded Caller 360 state
  const [caller360, setCaller360] = useState<Caller360Response | null>(null);
  const [loading360, setLoading360] = useState<boolean>(false);

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const res = await powerDialerService.getQueue({
        source,
        status: source === "leads" && statusFilter ? statusFilter : undefined,
        search: searchText.trim() || undefined,
        limit: 50,
      });

      let list = res.items || [];
      if (initialTarget?.phone) {
        const digits = initialTarget.phone.replace(/\D/g, "").slice(-10);
        if (digits.length >= 6) {
          const existingIdx = list.findIndex((i) => i.phone === digits);
          if (existingIdx >= 0) {
            setActiveIndex(existingIdx);
          } else {
            const synthetic: PowerQueueItem = {
              queueKey: `direct_${digits}`,
              source: "leads",
              leadMongoId: initialTarget.leadMongoId,
              leadId: initialTarget.leadId,
              customerName: initialTarget.customerName || `Caller ${digits}`,
              phone: digits,
              status: "NEW",
            };
            list = [synthetic, ...list];
            setActiveIndex(0);
          }
        }
      } else {
        setActiveIndex(0);
      }

      setQueue(list);
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setQueueError(
        eObj?.response?.data?.message || eObj?.message || "Failed to load Power Dialer queue.",
      );
    } finally {
      setLoadingQueue(false);
    }
  }, [source, statusFilter, searchText, initialTarget]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const activeItem: PowerQueueItem | null = useMemo(
    () => (queue.length > 0 && activeIndex < queue.length ? queue[activeIndex] : null),
    [queue, activeIndex],
  );

  // Load Caller 360 automatically whenever active queue item changes
  useEffect(() => {
    setSubmitFeedback(null);
    setDialBanner(null);
    setRemarks("");
    setFollowUpDate("");

    if (!activeItem?.phone || activeItem.phone.length < 6) {
      setCaller360(null);
      return;
    }

    let cancelled = false;
    setLoading360(true);
    aiSummaryService
      .getCaller360(activeItem.phone)
      .then((res) => {
        if (!cancelled) setCaller360(res);
      })
      .catch(() => {
        if (!cancelled) setCaller360(null);
      })
      .finally(() => {
        if (!cancelled) setLoading360(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeItem?.queueKey, activeItem?.phone]);

  const handleClickToCall = async () => {
    if (!activeItem) return;
    setDialing(true);
    setDialBanner(null);
    try {
      const res = await powerDialerService.triggerClickToCall({
        phone: activeItem.phone,
        customerName: activeItem.customerName,
        leadMongoId: activeItem.leadMongoId,
        leadId: activeItem.leadId,
        source: "POWER_DIALER",
      });

      if (res.mode === "DIALER_API") {
        setDialBanner(`Dialer bridge initiated call to ${res.phone}.`);
      } else {
        setDialBanner(
          `Dialing ${res.phone} via system phone/softphone (${res.telUri})...`,
        );
        window.location.href = res.telUri;
      }
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setDialBanner(
        eObj?.response?.data?.message || eObj?.message || "Click-to-call launch failed.",
      );
    } finally {
      setDialing(false);
    }
  };

  const handleSelectDisposition = (code: PowerDispositionCode, suggestFollowUp?: boolean) => {
    setSelectedDisposition(code);
    if (suggestFollowUp && !followUpDate) {
      setFollowUpDate(getTomorrowISO());
    }
  };

  const handleNext = () => {
    if (queue.length === 0) return;
    setActiveIndex((prev) => (prev + 1 < queue.length ? prev + 1 : 0));
  };

  const handleSaveDisposition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;

    setSubmitting(true);
    setSubmitFeedback(null);
    try {
      const res = await powerDialerService.submitDisposition({
        phone: activeItem.phone,
        disposition: selectedDisposition,
        remarks: remarks.trim() || undefined,
        customerName: activeItem.customerName,
        leadMongoId: activeItem.leadMongoId,
        leadId: activeItem.leadId,
        followUpDate: followUpDate || undefined,
        followUpTime: followUpDate ? followUpTime : undefined,
        updateLeadStatus,
        source: "POWER_DIALER",
      });

      setQueue((prev) =>
        prev.map((item) =>
          item.queueKey === activeItem.queueKey
            ? {
                ...item,
                status: res.newLeadStatus || item.status,
                lastDisposition: res.record,
              }
            : item,
        ),
      );

      const wa = res.whatsappAutomation;
      const extras = [
        res.leadUpdated && res.newLeadStatus ? `Lead -> ${res.newLeadStatus}` : null,
        res.followUpCreated && res.followUpId ? `Follow-up ${res.followUpId}` : null,
        wa?.ruleEnabled && wa.mode === "CLOUD_API" ? "Auto-WhatsApp sent" : null,
      ]
        .filter(Boolean)
        .join(" • ");

      setSubmitFeedback({
        type: "ok",
        text: `Saved ${selectedDisposition}${extras ? ` (${extras})` : ""}.`,
        waUrl: wa?.ruleEnabled && wa.mode === "WA_LINK" ? wa.waUrl : undefined,
        waLabel: wa?.ruleEnabled ? `Send ${wa.ruleKey} WhatsApp` : undefined,
      });

      if (autoAdvance && activeIndex + 1 < queue.length && !(wa?.ruleEnabled && wa.mode === "WA_LINK")) {
        setTimeout(() => {
          setActiveIndex((prev) => Math.min(prev + 1, queue.length - 1));
        }, 450);
      }
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setSubmitFeedback({
        type: "err",
        text:
          eObj?.response?.data?.message || eObj?.message || "Failed to save disposition.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPhone = () => {
    if (!activeItem?.phone) return;
    navigator.clipboard.writeText(activeItem.phone);
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 1800);
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-extrabold">
            <Zap size={14} />
            F2 Power Dialer
          </div>

          <select
            value={source}
            onChange={(e) => setSource(e.target.value as "leads" | "followups")}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <option value="leads">Queue: CRM Leads</option>
            <option value="followups">Queue: Pending Follow-ups</option>
          </select>

          {source === "leads" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <option value="">Active Leads (New / Contacted / Qualified)</option>
              <option value="NEW">Only NEW</option>
              <option value="CONTACTED">Only CONTACTED</option>
              <option value="QUALIFIED">Only QUALIFIED</option>
              <option value="ALL">All Statuses</option>
            </select>
          )}

          <div className="relative min-w-[200px]">
            <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search name / phone..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadQueue()}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs font-medium text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoAdvance}
              onChange={(e) => setAutoAdvance(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Auto-Advance on Save
          </label>

          <button
            type="button"
            onClick={loadQueue}
            disabled={loadingQueue}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {loadingQueue ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <RefreshCw size={13} />
            )}
            Refresh Queue ({queue.length})
          </button>
        </div>
      </div>

      {queueError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{queueError}</span>
        </div>
      )}

      {/* Main 2-Column Power Cockpit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Calling Queue List */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col max-h-[760px]">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
              Calling Queue ({queue.length})
            </span>
            {queue.length > 0 && (
              <span className="text-[11px] font-bold text-indigo-700">
                #{activeIndex + 1} of {queue.length}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loadingQueue ? (
              <div className="p-10 text-center space-y-2">
                <Loader2 size={22} className="mx-auto animate-spin text-indigo-600" />
                <p className="text-xs text-slate-500">Loading calling queue...</p>
              </div>
            ) : queue.length === 0 ? (
              <div className="p-10 text-center space-y-1.5 text-slate-500">
                <PhoneMissed size={24} className="mx-auto text-slate-300" />
                <p className="text-xs font-bold text-slate-700">Queue empty</p>
                <p className="text-[11px]">
                  Switch queue source or clear filters to load callable leads.
                </p>
              </div>
            ) : (
              queue.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.queueKey}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`w-full text-left px-4 py-3 transition cursor-pointer flex items-start justify-between gap-2 ${
                      isActive
                        ? "bg-indigo-50/90 border-l-4 border-l-indigo-600"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {item.customerName}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {item.status}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono font-semibold text-indigo-700">
                        {item.phone}
                        {item.loanType ? ` • ${item.loanType}` : ""}
                        {item.loanAmount ? ` • Rs.${Number(item.loanAmount).toLocaleString("en-IN")}` : ""}
                      </div>
                      {item.followUpDate && (
                        <div className="text-[10px] text-amber-700 font-semibold flex items-center gap-1">
                          <Calendar size={10} />
                          Due: {item.followUpDate} {item.followUpTime}
                        </div>
                      )}
                    </div>

                    {item.lastDisposition && (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {item.lastDisposition.disposition}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Call Card + 1-Click Disposition + Embedded Caller 360 */}
        <div className="lg:col-span-7 space-y-4">
          {!activeItem ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
              Select a lead from the calling queue to start dialing.
            </div>
          ) : (
            <>
              {/* Active Caller & Click-to-Call Banner */}
              <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-5 shadow-md space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/30 border border-indigo-400/40 text-indigo-100">
                        {activeItem.leadId || activeItem.source.toUpperCase()}
                      </span>
                      {activeItem.assignedToName && (
                        <span className="text-[11px] text-slate-300">
                          Owner: {activeItem.assignedToName}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xl font-extrabold">{activeItem.customerName}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                      <span className="font-mono font-bold text-white text-sm">
                        {activeItem.phone}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPhone}
                        className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                        title="Copy phone"
                      >
                        {copiedPhone ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
                      </button>
                      {activeItem.city && <span>• {activeItem.city}</span>}
                      {activeItem.loanType && <span>• {activeItem.loanType}</span>}
                      {activeItem.loanAmount ? (
                        <span>• Rs.{Number(activeItem.loanAmount).toLocaleString("en-IN")}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={dialing}
                      onClick={handleClickToCall}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-sm transition cursor-pointer disabled:opacity-60"
                    >
                      {dialing ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <PhoneCall size={15} />
                      )}
                      Call Now
                    </button>

                    <a
                      href={`https://wa.me/91${activeItem.phone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
                    >
                      <MessageCircle size={14} className="text-emerald-300" />
                      WhatsApp
                    </a>

                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <SkipForward size={14} />
                      Skip
                    </button>
                  </div>
                </div>

                {dialBanner && (
                  <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/30 px-3 py-2 text-xs text-emerald-100 flex items-center gap-2">
                    <PhoneForwarded size={14} />
                    <span>{dialBanner}</span>
                  </div>
                )}
              </div>

              {/* 1-Click Disposition Form */}
              <form
                onSubmit={handleSaveDisposition}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    1-Click Disposition & Follow-Up Sync
                  </h4>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateLeadStatus}
                      onChange={(e) => setUpdateLeadStatus(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    Auto-update CRM Lead Status
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DISPOSITION_OPTIONS.map((opt) => {
                    const active = selectedDisposition === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => handleSelectDisposition(opt.code, opt.suggestFollowUp)}
                        className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                          active ? opt.activeStyle : opt.style
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          {opt.icon}
                          <span>{opt.label}</span>
                        </div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            active ? "text-white/85" : "opacity-75"
                          }`}
                        >
                          {opt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Next Follow-Up Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Follow-Up Time
                    </label>
                    <input
                      type="text"
                      value={followUpTime}
                      onChange={(e) => setFollowUpTime(e.target.value)}
                      placeholder="e.g. 11:30 AM"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Call Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Write concise customer discussion, salary/turnover, or docs required..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {submitFeedback && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
                      submitFeedback.type === "ok"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-rose-50 text-rose-700 border border-rose-200"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {submitFeedback.type === "ok" ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <AlertCircle size={14} />
                      )}
                      <span>{submitFeedback.text}</span>
                    </span>
                    {submitFeedback.waUrl && (
                      <a
                        href={submitFeedback.waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                      >
                        <MessageCircle size={12} />
                        {submitFeedback.waLabel || "Send WhatsApp"}
                      </a>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={14} />
                    )}
                    {autoAdvance ? "Save & Next Lead" : "Save Disposition"}
                  </button>
                </div>
              </form>

              {/* Live Caller 360 Context Panel */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                    <UserCheck size={14} className="text-indigo-600" />
                    Caller 360 Intelligence
                  </h4>
                  {loading360 && (
                    <span className="text-[11px] text-indigo-600 flex items-center gap-1">
                      <Loader2 size={12} className="animate-spin" />
                      Loading 360...
                    </span>
                  )}
                </div>

                {caller360 && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-2">
                        <div className="text-sm font-extrabold text-indigo-700">
                          {caller360.summary.crmLeadsCount}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600">
                          CRM Leads
                        </div>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-2">
                        <div className="text-sm font-extrabold text-emerald-700">
                          {caller360.summary.misMatchesCount}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600">
                          MIS Rows
                        </div>
                      </div>
                      <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-2">
                        <div className="text-sm font-extrabold text-amber-700">
                          {caller360.summary.driveMatchesCount}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600">
                          Drive Rows
                        </div>
                      </div>
                      <div className="rounded-xl bg-purple-50/70 border border-purple-100 p-2">
                        <div className="text-sm font-extrabold text-purple-700">
                          {caller360.summary.pastAiInsightsCount}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600">
                          AI Calls
                        </div>
                      </div>
                    </div>

                    {caller360.misRecords.slice(0, 2).map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-bold text-slate-800 flex items-center gap-1">
                          <FileSpreadsheet size={12} className="text-emerald-600" />
                          MIS: {m.lender || m.fileName} • {m.status || "Logged"}
                        </span>
                        <span className="text-slate-600">
                          {m.loanAmount ? `Amt: ${m.loanAmount}` : m.sheetName}
                        </span>
                      </div>
                    ))}

                    {caller360.driveRecords.slice(0, 2).map((d) => (
                      <div
                        key={d.id}
                        className="rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-bold text-slate-800 flex items-center gap-1">
                          <FolderSearch size={12} className="text-amber-600" />
                          Drive: {d.fileName} ({d.sheetName})
                        </span>
                        <span className="text-slate-600">{d.status || d.lender || ""}</span>
                      </div>
                    ))}

                    {caller360.pastInsights.slice(0, 2).map((pi) => (
                      <div
                        key={pi.logId}
                        className="rounded-xl border border-purple-200 bg-purple-50/40 px-3 py-2 text-[11px] space-y-0.5"
                      >
                        <div className="font-bold text-purple-900 flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Sparkles size={12} />
                            AI Call ({pi.sentiment} • QA {pi.qaScore}/10)
                          </span>
                          <span className="text-[10px] text-slate-500">{pi.agentName}</span>
                        </div>
                        <p className="text-slate-700">{pi.summaryBullets?.[0] || pi.nextBestAction}</p>
                      </div>
                    ))}

                    {caller360.crmLeads.length === 0 &&
                      caller360.misRecords.length === 0 &&
                      caller360.driveRecords.length === 0 &&
                      caller360.pastInsights.length === 0 && (
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Briefcase size={13} className="text-slate-400" />
                          Fresh caller — no prior MIS, Drive, or AI history found.
                        </p>
                      )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
