"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  X,
  Sparkles,
  UserCheck,
  RefreshCw,
  Copy,
  Check,
  Award,
  TrendingUp,
  Briefcase,
  Database,
  FolderSearch,
  MessageSquareText,
  AlertCircle,
  Loader2,
  Phone,
  FileSpreadsheet,
  ArrowRight,
  Flame,
  Sun,
  Snowflake,
  Ban,
} from "lucide-react";
import { CallLogItem } from "@/services/dialerService";
import {
  aiSummaryService,
  CallInsightData,
  CallInsightSummaryBadge,
  CallSentiment,
  Caller360Response,
} from "@/services/aiSummaryService";

export type DrawerTab = "ai" | "caller360";

interface CallIntelligenceDrawerProps {
  open: boolean;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onClose: () => void;
  callLog: CallLogItem | null;
  phone: string;
  onInsightSaved?: (logId: string, badge: CallInsightSummaryBadge) => void;
}

const SENTIMENT_META: Record<
  CallSentiment,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    icon: React.ReactNode;
  }
> = {
  HOT: {
    label: "HOT LEAD",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    icon: <Flame size={13} className="text-emerald-600" />,
  },
  WARM: {
    label: "WARM",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    icon: <Sun size={13} className="text-amber-600" />,
  },
  COLD: {
    label: "COLD",
    bg: "bg-sky-50",
    text: "text-sky-700",
    border: "border-sky-200",
    icon: <Snowflake size={13} className="text-sky-600" />,
  },
  NOT_INTERESTED: {
    label: "NOT INTERESTED",
    bg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
    icon: <Ban size={13} className="text-rose-600" />,
  },
};

const QA_LABELS: Array<{ key: keyof CallInsightData["qaBreakdown"]; label: string }> = [
  { key: "greeting", label: "Greeting & Intro" },
  { key: "clarity", label: "Clarity & Pitch" },
  { key: "discovery", label: "Need Discovery" },
  { key: "objectionHandling", label: "Objection Handling" },
  { key: "closing", label: "Next-Step Closing" },
];

function getScoreBadgeColor(score: number): string {
  if (score >= 8) return "bg-emerald-600 text-white";
  if (score >= 6) return "bg-amber-500 text-white";
  return "bg-rose-600 text-white";
}

export default function CallIntelligenceDrawer({
  open,
  activeTab,
  onTabChange,
  onClose,
  callLog,
  phone,
  onInsightSaved,
}: CallIntelligenceDrawerProps) {
  const [insight, setInsight] = useState<CallInsightData | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  const [caller360, setCaller360] = useState<Caller360Response | null>(null);
  const [callerLoading, setCallerLoading] = useState(false);
  const [callerError, setCallerError] = useState<string | null>(null);

  const logId = callLog?.log_id ? String(callLog.log_id) : "";
  const recordingPath = callLog?.Recording_Path ? String(callLog.Recording_Path) : "";
  const cleanPhone = String(
    phone || callLog?.dialed_phone_no || callLog?.phone || "",
  ).trim();

  const emitBadge = useCallback(
    (data: CallInsightData) => {
      if (!onInsightSaved) return;
      onInsightSaved(data.logId, {
        sentiment: data.sentiment,
        qaScore: data.qaScore,
        headline: data.summaryBullets?.[0] || data.nextBestAction || "",
        analyzedAt: data.analyzedAt,
      });
    },
    [onInsightSaved],
  );

  // Load cached AI insight when drawer opens for a log
  useEffect(() => {
    if (!open || !logId) {
      setInsight(null);
      setAiError(null);
      return;
    }
    let cancelled = false;
    setInsightLoading(true);
    setAiError(null);
    aiSummaryService
      .getCallInsight(logId)
      .then((res) => {
        if (cancelled) return;
        setInsight(res.found && res.insight ? res.insight : null);
        if (res.found && res.insight) {
          emitBadge(res.insight);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setAiError(
          err?.response?.data?.message || err?.message || "Failed to load AI insight",
        );
      })
      .finally(() => {
        if (!cancelled) setInsightLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, logId, emitBadge]);

  // Load Caller 360 profile when drawer opens with a valid phone
  useEffect(() => {
    const digits = cleanPhone.replace(/\D/g, "");
    if (!open || digits.length < 6) {
      setCaller360(null);
      setCallerError(null);
      return;
    }
    let cancelled = false;
    setCallerLoading(true);
    setCallerError(null);
    aiSummaryService
      .getCaller360(cleanPhone)
      .then((res) => {
        if (cancelled) return;
        setCaller360(res);
      })
      .catch((err) => {
        if (cancelled) return;
        setCallerError(
          err?.response?.data?.message || err?.message || "Failed to load Caller 360 profile",
        );
      })
      .finally(() => {
        if (!cancelled) setCallerLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, cleanPhone]);

  const handleAnalyzeCall = async (forceRefresh = false) => {
    if (!logId || !recordingPath) {
      setAiError("Recording path is unavailable for this call.");
      return;
    }
    setAnalyzing(true);
    setAiError(null);
    try {
      const res = await aiSummaryService.analyzeCall({
        logId,
        recordingPath,
        phone: cleanPhone || undefined,
        customerName: callLog?.Customer_Name || undefined,
        agentName: callLog?.agent_name || undefined,
        duration: callLog?.call_duration || callLog?.crm_duration || undefined,
        disposition: callLog?.disposition || undefined,
        subDisposition: callLog?.sub_disposition || undefined,
        forceRefresh,
      });
      setInsight(res.insight);
      emitBadge(res.insight);
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } }; message?: string };
      setAiError(
        errorObj?.response?.data?.message ||
          errorObj?.message ||
          "Unable to analyze recording. Please verify recording availability and try again.",
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCopyTranscript = () => {
    if (!insight?.transcript) return;
    navigator.clipboard.writeText(insight.transcript);
    setCopiedTranscript(true);
    setTimeout(() => setCopiedTranscript(false), 2000);
  };

  if (!open) return null;

  const sentimentInfo = insight
    ? SENTIMENT_META[insight.sentiment] || SENTIMENT_META.WARM
    : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/30 border border-indigo-400/40 text-indigo-100">
                <Sparkles size={11} />
                F2 AI Call Intelligence
              </span>
              {cleanPhone && (
                <span className="text-xs font-mono text-slate-300 flex items-center gap-1">
                  <Phone size={11} />
                  {cleanPhone}
                </span>
              )}
            </div>
            <h3 className="text-base font-bold truncate mt-1">
              {callLog?.Customer_Name || (cleanPhone ? `Caller ${cleanPhone}` : "Call Intelligence")}
            </h3>
            <p className="text-xs text-slate-300 truncate">
              {callLog?.agent_name
                ? `Agent: ${callLog.agent_name}`
                : "F2 Fintech CRM"}
              {callLog?.call_duration || callLog?.crm_duration
                ? ` • Duration: ${callLog.call_duration || callLog.crm_duration}`
                : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            title="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onTabChange("ai")}
            className={`px-3.5 py-2 text-xs font-bold rounded-t-lg border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === "ai"
                ? "border-indigo-600 text-indigo-700 bg-white"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sparkles size={13} />
            AI Call Intelligence
          </button>
          <button
            type="button"
            onClick={() => onTabChange("caller360")}
            className={`px-3.5 py-2 text-xs font-bold rounded-t-lg border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === "caller360"
                ? "border-indigo-600 text-indigo-700 bg-white"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <UserCheck size={13} />
            Caller 360 Profile
            {caller360 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-700 text-[10px]">
                {caller360.summary.crmLeadsCount +
                  caller360.summary.misMatchesCount +
                  caller360.summary.driveMatchesCount}
              </span>
            )}
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-white">
          {activeTab === "ai" ? (
            <>
              {!callLog || !recordingPath ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-2">
                  <AlertCircle size={24} className="mx-auto text-slate-400" />
                  <p className="text-sm font-semibold text-slate-700">
                    No Recording Selected
                  </p>
                  <p className="text-xs text-slate-500">
                    Select a connected call row with an available audio recording to run AI QA scoring, sentiment detection, and transcription. You can still inspect Caller 360 data in the next tab.
                  </p>
                </div>
              ) : insightLoading ? (
                <div className="py-12 text-center space-y-2">
                  <Loader2 size={24} className="mx-auto animate-spin text-indigo-600" />
                  <p className="text-xs text-slate-500">Loading call insight...</p>
                </div>
              ) : (
                <>
                  {aiError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{aiError}</span>
                    </div>
                  )}

                  {!insight ? (
                    <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-6 text-center space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white mx-auto flex items-center justify-center shadow-md shadow-indigo-200">
                        <Sparkles size={22} />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-slate-900">
                          AI Call Analysis Ready
                        </h4>
                        <p className="text-xs text-slate-600 max-w-sm mx-auto">
                          Transcribes Hindi, Hinglish & English conversations, evaluates agent QA scores, detects customer buying intent, and recommends the next best action.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={() => handleAnalyzeCall(false)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                      >
                        {analyzing ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            Analyzing Recording...
                          </>
                        ) : (
                          <>
                            <Sparkles size={14} />
                            Analyze Call Recording
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Top Score + Sentiment Row */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                              <Award size={12} className="text-indigo-600" />
                              Agent QA Score
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-xs font-extrabold ${getScoreBadgeColor(
                                insight.qaScore,
                              )}`}
                            >
                              {insight.qaScore}/10
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-2">
                            Language: <span className="font-semibold text-slate-800">{insight.detectedLanguage || "Mixed"}</span>
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                            <TrendingUp size={12} className="text-indigo-600" />
                            Buyer Sentiment
                          </span>
                          <div className="mt-2">
                            {sentimentInfo && (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${sentimentInfo.bg} ${sentimentInfo.text} ${sentimentInfo.border}`}
                              >
                                {sentimentInfo.icon}
                                {sentimentInfo.label}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {insight.sentimentReason && (
                        <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                          <span className="font-semibold text-slate-800">Signal: </span>
                          {insight.sentimentReason}
                        </p>
                      )}

                      {/* Next Best Action */}
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-indigo-700 flex items-center gap-1.5">
                          <ArrowRight size={12} />
                          Next Best Action
                        </div>
                        <p className="text-xs font-semibold text-slate-900 mt-1">
                          {insight.nextBestAction}
                        </p>
                      </div>

                      {/* Call Summary Bullets */}
                      <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                        <h4 className="text-xs font-bold text-slate-800">
                          Call Summary
                        </h4>
                        <ul className="space-y-1.5">
                          {insight.summaryBullets?.map((bullet, idx) => (
                            <li
                              key={idx}
                              className="text-xs text-slate-700 flex items-start gap-2"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Loan Details Mentioned */}
                      {insight.loanDetailsMentioned &&
                        Object.values(insight.loanDetailsMentioned).some(Boolean) && (
                          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                            <h4 className="text-xs font-bold text-slate-800">
                              Loan Details Mentioned
                            </h4>
                            <div className="flex flex-wrap gap-2">
                              {insight.loanDetailsMentioned.loanType && (
                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-semibold">
                                  Product: {insight.loanDetailsMentioned.loanType}
                                </span>
                              )}
                              {insight.loanDetailsMentioned.amount && (
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                                  Amount: {insight.loanDetailsMentioned.amount}
                                </span>
                              )}
                              {insight.loanDetailsMentioned.lender && (
                                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-semibold">
                                  Lender: {insight.loanDetailsMentioned.lender}
                                </span>
                              )}
                              {insight.loanDetailsMentioned.urgency && (
                                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                                  Urgency: {insight.loanDetailsMentioned.urgency}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                      {/* 5-Dimension QA Breakdown */}
                      <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                        <h4 className="text-xs font-bold text-slate-800">
                          QA Scorecard Breakdown
                        </h4>
                        <div className="space-y-2">
                          {QA_LABELS.map(({ key, label }) => {
                            const val = insight.qaBreakdown?.[key] ?? insight.qaScore;
                            const pct = Math.min(100, Math.max(0, Math.round(val * 10)));
                            return (
                              <div key={key} className="space-y-1">
                                <div className="flex justify-between text-[11px]">
                                  <span className="text-slate-600 font-medium">{label}</span>
                                  <span className="font-bold text-slate-800">{val}/10</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-indigo-600 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        {insight.coachingTip && (
                          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                            <span className="font-bold text-amber-700">Coaching Tip: </span>
                            {insight.coachingTip}
                          </div>
                        )}
                      </div>

                      {/* Speaker Transcript */}
                      <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <MessageSquareText size={13} className="text-indigo-600" />
                            Transcript
                          </h4>
                          <button
                            type="button"
                            onClick={handleCopyTranscript}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            {copiedTranscript ? (
                              <>
                                <Check size={11} className="text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy size={11} />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="whitespace-pre-wrap text-xs font-sans text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 max-h-64 overflow-y-auto leading-relaxed">
                          {insight.transcript || "Transcript not available."}
                        </pre>
                      </div>

                      {/* Footer Meta + Re-analyze */}
                      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                        <span>
                          Model: {insight.modelUsed} •{" "}
                          {insight.analyzedAt
                            ? new Date(insight.analyzedAt).toLocaleString("en-IN")
                            : ""}
                        </span>
                        <button
                          type="button"
                          disabled={analyzing}
                          onClick={() => handleAnalyzeCall(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                        >
                          {analyzing ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <RefreshCw size={11} />
                          )}
                          Re-analyze
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            /* Caller 360 Profile Tab */
            <>
              {callerLoading ? (
                <div className="py-12 text-center space-y-2">
                  <Loader2 size={24} className="mx-auto animate-spin text-indigo-600" />
                  <p className="text-xs text-slate-500">
                    Fetching Leads, MIS Search, Drive Directory & Past AI Insights...
                  </p>
                </div>
              ) : callerError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{callerError}</span>
                </div>
              ) : !caller360 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No valid phone number available for Caller 360 lookup.
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Summary Strip */}
                  <div className="grid grid-cols-4 gap-2">
                    <div className="rounded-xl border border-slate-200 bg-indigo-50/50 p-2.5 text-center">
                      <div className="text-base font-extrabold text-indigo-700">
                        {caller360.summary.crmLeadsCount}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600">
                        CRM Leads
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-emerald-50/50 p-2.5 text-center">
                      <div className="text-base font-extrabold text-emerald-700">
                        {caller360.summary.misMatchesCount}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600">
                        MIS Rows
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-amber-50/50 p-2.5 text-center">
                      <div className="text-base font-extrabold text-amber-700">
                        {caller360.summary.driveMatchesCount}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600">
                        Drive Rows
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-purple-50/50 p-2.5 text-center">
                      <div className="text-base font-extrabold text-purple-700">
                        {caller360.summary.pastAiInsightsCount}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600">
                        AI Calls
                      </div>
                    </div>
                  </div>

                  {/* CRM Leads */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Briefcase size={13} className="text-indigo-600" />
                      CRM Leads ({caller360.crmLeads.length})
                    </h4>
                    {caller360.crmLeads.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        No matching CRM lead found for {caller360.phone}.
                      </p>
                    ) : (
                      caller360.crmLeads.map((lead, i) => (
                        <div
                          key={lead.id || lead.leadId || i}
                          className="rounded-xl border border-slate-200 p-3 text-xs space-y-1 bg-slate-50/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {lead.fullName || "Unnamed Lead"}{" "}
                              {lead.leadId ? `(${lead.leadId})` : ""}
                            </span>
                            {lead.status && (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                                {lead.status}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-600 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                            {lead.loanType && <span>Loan: {lead.loanType}</span>}
                            {lead.loanAmount ? <span>Req: Rs.{lead.loanAmount}</span> : null}
                            {lead.city && <span>City: {lead.city}</span>}
                            {lead.assignedToName && <span>Owner: {lead.assignedToName}</span>}
                            {lead.omsTicketId && (
                              <span>
                                OMS: {lead.omsTicketId} ({lead.omsTicketStatus || "Active"})
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* MIS Search Matches */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <FileSpreadsheet size={13} className="text-emerald-600" />
                      MIS Search Records ({caller360.misRecords.length})
                    </h4>
                    {caller360.misRecords.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        No MIS sheet record found for {caller360.phone}.
                      </p>
                    ) : (
                      caller360.misRecords.map((row) => (
                        <div
                          key={row.id}
                          className="rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {row.customerName || caller360.phone}
                            </span>
                            {row.status && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                {row.status}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                            {row.lender && <span>Bank/NBFC: {row.lender}</span>}
                            {row.loanAmount && <span>Amt: {row.loanAmount}</span>}
                            {row.city && <span>City: {row.city}</span>}
                            {row.pan && <span>PAN: {row.pan}</span>}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {row.fileName} • {row.sheetName} (Row {row.rowNum})
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Drive Directory Matches */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <FolderSearch size={13} className="text-amber-600" />
                      Drive Directory Records ({caller360.driveRecords.length})
                    </h4>
                    {caller360.driveRecords.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        No local Drive Directory match for {caller360.phone}.
                      </p>
                    ) : (
                      caller360.driveRecords.map((row) => (
                        <div
                          key={row.id}
                          className="rounded-xl border border-amber-200/80 bg-amber-50/30 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {row.customerName || caller360.phone}
                            </span>
                            {row.status && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                {row.status}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                            {row.lender && <span>Bank/NBFC: {row.lender}</span>}
                            {row.loanAmount && <span>Amt: {row.loanAmount}</span>}
                            {row.city && <span>City: {row.city}</span>}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {row.folderPath ? `${row.folderPath} / ` : ""}
                            {row.fileName} • {row.sheetName} (Row {row.rowNum})
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Past AI Call History */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Database size={13} className="text-purple-600" />
                      Past Analyzed Calls ({caller360.pastInsights.length})
                    </h4>
                    {caller360.pastInsights.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        No previously analyzed AI calls for this phone number yet.
                      </p>
                    ) : (
                      caller360.pastInsights.map((pi) => (
                        <div
                          key={pi.logId}
                          className="rounded-xl border border-purple-200/80 bg-purple-50/30 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800">
                              {pi.agentName || "Agent"} • {pi.duration || "--"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                                QA {pi.qaScore}/10
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                                {pi.sentiment}
                              </span>
                            </div>
                          </div>
                          {pi.summaryBullets?.[0] && (
                            <p className="text-[11px] text-slate-700">{pi.summaryBullets[0]}</p>
                          )}
                          <p className="text-[10px] text-slate-500">
                            Next: {pi.nextBestAction}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
