"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  MessageCircle,
  Send,
  RefreshCw,
  Loader2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import {
  whatsappService,
  WhatsappAutomationRule,
  WhatsappConfigStatus,
  WhatsappMessageRecord,
} from "@/services/whatsappService";

interface LeadWhatsAppPanelProps {
  lead: {
    _id?: string;
    leadId?: string;
    fullName?: string;
    phone?: string;
    loanType?: string;
  };
}

export default function LeadWhatsAppPanel({ lead }: LeadWhatsAppPanelProps) {
  const [messages, setMessages] = useState<WhatsappMessageRecord[]>([]);
  const [rules, setRules] = useState<WhatsappAutomationRule[]>([]);
  const [config, setConfig] = useState<WhatsappConfigStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);
  const [customText, setCustomText] = useState<string>("");
  const [lastWaUrl, setLastWaUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const phone = String(lead?.phone || "").trim();

  const loadData = useCallback(async () => {
    if (!phone) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [msgRes, rulesRes] = await Promise.all([
        whatsappService.getMessages(phone, 60),
        whatsappService.getRules(),
      ]);
      setMessages(msgRes?.items || []);
      setConfig(msgRes?.config || rulesRes?.config || null);
      setRules(rulesRes?.rules || []);
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({
        type: "err",
        text: eObj?.response?.data?.message || eObj?.message || "Failed to load WhatsApp history",
      });
    } finally {
      setLoading(false);
    }
  }, [phone]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSend = async (templateKey?: string) => {
    if (!phone) return;
    if (!templateKey && !customText.trim()) return;

    setSending(true);
    setFeedback(null);
    setLastWaUrl(null);
    try {
      const res = await whatsappService.sendMessage({
        phone,
        message: templateKey ? undefined : customText.trim(),
        templateKey,
        customerName: lead.fullName,
        leadMongoId: lead._id,
        leadId: lead.leadId,
        loanType: lead.loanType,
        triggerEvent: templateKey ? `LEAD_TEMPLATE_${templateKey}` : "LEAD_MANUAL",
      });

      if (!templateKey) setCustomText("");
      setMessages((prev) => [...prev, res.record]);

      if (res.mode === "CLOUD_API") {
        setFeedback({
          type: "ok",
          text: "Sent directly via Meta WhatsApp Cloud API.",
        });
      } else {
        setLastWaUrl(res.waUrl);
        setFeedback({
          type: "ok",
          text: "Template logged & ready — click Open WhatsApp if popup did not launch.",
        });
        window.open(res.waUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({
        type: "err",
        text: eObj?.response?.data?.message || eObj?.message || "Failed to send WhatsApp message",
      });
    } finally {
      setSending(false);
    }
  };

  if (!phone) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        No phone number available on this lead for WhatsApp messaging.
      </div>
    );
  }

  return (
    <div className="space-y-4 font-sans">
      {/* Mode Banner + Quick Templates */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle size={17} className="text-emerald-600" />
            <span className="text-xs font-extrabold text-slate-900">
              WhatsApp Quick Templates ({phone})
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-emerald-200 text-emerald-700">
              {config?.configured ? "Automated Dispatch Active" : "Direct WhatsApp Ready"}
            </span>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {rules.map((r) => (
            <button
              key={r.triggerKey}
              type="button"
              disabled={sending}
              onClick={() => handleSend(r.triggerKey)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-600 text-emerald-800 hover:text-white border border-emerald-200 text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <Sparkles size={12} />
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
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
            {feedback.text}
          </span>
          {lastWaUrl && (
            <a
              href={lastWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
            >
              <ExternalLink size={11} />
              Open WhatsApp
            </a>
          )}
        </div>
      )}

      {/* Conversation Thread */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 text-xs font-bold text-slate-700">
          Lead WhatsApp Activity Thread ({messages.length})
        </div>

        <div className="p-4 space-y-2.5 max-h-80 overflow-y-auto bg-slate-50/40">
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">
              <Loader2 size={20} className="mx-auto animate-spin text-emerald-600 mb-1.5" />
              Loading messages...
            </div>
          ) : messages.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">
              No WhatsApp messages logged for this lead yet. Send a quick template above!
            </p>
          ) : (
            messages.map((m, i) => {
              const isOutbound = m.direction === "OUTBOUND";
              return (
                <div
                  key={m.id || i}
                  className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs border ${
                      isOutbound
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-slate-800 border-slate-200"
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">
                      {m.messageText}
                    </div>
                    <div
                      className={`mt-1.5 text-[10px] flex items-center justify-between gap-3 ${
                        isOutbound ? "text-emerald-100" : "text-slate-400"
                      }`}
                    >
                      <span>
                        {isOutbound
                          ? `${m.agentName || "Agent"} • ${m.mode}`
                          : "Customer Reply"}
                      </span>
                      <span>
                        {m.createdAt
                          ? new Date(m.createdAt).toLocaleString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Custom Message Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="Write a custom WhatsApp message to customer..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 focus:bg-white focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !customText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
