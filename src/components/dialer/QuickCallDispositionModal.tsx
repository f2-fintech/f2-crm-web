"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  PhoneCall,
  CheckCircle2,
  Loader2,
  AlertCircle,
  MessageCircle,
  UserCheck,
} from "lucide-react";
import {
  powerDialerService,
  PowerDispositionCode,
} from "@/services/powerDialerService";
import {
  aiSummaryService,
  Caller360Response,
} from "@/services/aiSummaryService";

export interface QuickCallTarget {
  phone: string;
  customerName?: string;
  leadMongoId?: string;
  leadId?: string;
  source?: string;
}

interface QuickCallDispositionModalProps {
  target: QuickCallTarget | null;
  onClose: () => void;
  onSaved?: () => void;
}

const QUICK_DISPOSITIONS: Array<{ code: PowerDispositionCode; label: string }> = [
  { code: "INTERESTED", label: "Interested" },
  { code: "DOCS_PENDING", label: "Docs Pending" },
  { code: "CALLBACK", label: "Callback" },
  { code: "RNR", label: "RNR" },
  { code: "BUSY", label: "Busy" },
  { code: "NOT_INTERESTED", label: "Not Interested" },
  { code: "WRONG_NUMBER", label: "Wrong Number" },
];

export default function QuickCallDispositionModal({
  target,
  onClose,
  onSaved,
}: QuickCallDispositionModalProps) {
  const [disposition, setDisposition] =
    useState<PowerDispositionCode>("INTERESTED");
  const [remarks, setRemarks] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpTime, setFollowUpTime] = useState("11:00 AM");
  const [dialBanner, setDialBanner] = useState<string | null>(null);
  const [dialing, setDialing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
    waUrl?: string;
    waLabel?: string;
  } | null>(null);
  const [caller360, setCaller360] = useState<Caller360Response | null>(null);
  const [loading360, setLoading360] = useState(false);

  const cleanPhone = String(target?.phone || "")
    .replace(/\D/g, "")
    .slice(-10);

  useEffect(() => {
    if (!target || cleanPhone.length < 6) {
      setCaller360(null);
      return;
    }
    setRemarks("");
    setFollowUpDate("");
    setFeedback(null);
    setDialBanner(null);

    let cancelled = false;
    setLoading360(true);
    aiSummaryService
      .getCaller360(cleanPhone)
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
  }, [target, cleanPhone]);

  if (!target) return null;

  const handleDial = async () => {
    if (cleanPhone.length < 6) return;
    setDialing(true);
    setDialBanner(null);
    try {
      const res = await powerDialerService.triggerClickToCall({
        phone: cleanPhone,
        customerName: target.customerName,
        leadMongoId: target.leadMongoId,
        leadId: target.leadId,
        source: target.source || "QUICK_CALL_MODAL",
      });
      if (res.mode === "DIALER_API") {
        setDialBanner(`Call triggered on dialer bridge for ${res.phone}.`);
      } else {
        setDialBanner(`Dialing ${res.phone} via system tel: (${res.telUri})`);
        window.location.href = res.telUri;
      }
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setDialBanner(
        eObj?.response?.data?.message || eObj?.message || "Click-to-call failed.",
      );
    } finally {
      setDialing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cleanPhone.length < 6) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await powerDialerService.submitDisposition({
        phone: cleanPhone,
        disposition,
        remarks: remarks.trim() || undefined,
        customerName: target.customerName,
        leadMongoId: target.leadMongoId,
        leadId: target.leadId,
        followUpDate: followUpDate || undefined,
        followUpTime: followUpDate ? followUpTime : undefined,
        source: target.source || "QUICK_CALL_MODAL",
      });

      const wa = res.whatsappAutomation;
      setFeedback({
        type: "ok",
        text: `Saved ${disposition}${
          res.newLeadStatus ? ` (Lead: ${res.newLeadStatus})` : ""
        }${res.followUpCreated ? " + Follow-up scheduled" : ""}${
          wa?.ruleEnabled && wa.mode === "CLOUD_API" ? " + Auto-WhatsApp sent" : ""
        }.`,
        waUrl: wa?.ruleEnabled && wa.mode === "WA_LINK" ? wa.waUrl : undefined,
        waLabel: wa?.ruleEnabled ? `Send ${wa.ruleKey} WhatsApp` : undefined,
      });
      if (onSaved) onSaved();
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({
        type: "err",
        text:
          eObj?.response?.data?.message || eObj?.message || "Failed to save disposition.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              Click-to-Call & 1-Click Dispose
            </div>
            <h3 className="text-base font-extrabold truncate">
              {target.customerName || `Caller ${cleanPhone}`}
            </h3>
            <p className="text-xs font-mono text-slate-300">{cleanPhone}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={dialing}
              onClick={handleDial}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {dialing ? <Loader2 size={14} className="animate-spin" /> : <PhoneCall size={14} />}
              Call Now
            </button>

            <a
              href={`https://wa.me/91${cleanPhone}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100"
            >
              <MessageCircle size={14} />
              WhatsApp
            </a>

            {loading360 ? (
              <span className="text-[11px] text-slate-500 flex items-center gap-1 ml-auto">
                <Loader2 size={12} className="animate-spin" />
                Caller 360...
              </span>
            ) : caller360 ? (
              <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg ml-auto flex items-center gap-1">
                <UserCheck size={12} />
                {caller360.summary.crmLeadsCount} Leads •{" "}
                {caller360.summary.misMatchesCount} MIS •{" "}
                {caller360.summary.driveMatchesCount} Drive
              </span>
            ) : null}
          </div>

          {dialBanner && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
              {dialBanner}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
              Select Disposition
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_DISPOSITIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setDisposition(opt.code)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    disposition === opt.code
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Follow-up Date (Optional)
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Follow-up Time
              </label>
              <input
                type="text"
                value={followUpTime}
                onChange={(e) => setFollowUpTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Remarks
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Notes from the call..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
            />
          </div>

          {feedback && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
                feedback.type === "ok"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              <span className="flex items-center gap-1.5">
                {feedback.type === "ok" ? (
                  <CheckCircle2 size={14} />
                ) : (
                  <AlertCircle size={14} />
                )}
                <span>{feedback.text}</span>
              </span>
              {feedback.waUrl && (
                <a
                  href={feedback.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                >
                  <MessageCircle size={12} />
                  {feedback.waLabel || "Send WhatsApp"}
                </a>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <CheckCircle2 size={13} />
              )}
              Save Disposition
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
