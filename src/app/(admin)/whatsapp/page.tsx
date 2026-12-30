"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  MessageCircle,
  Send,
  Settings,
  Inbox,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Search,
  Sparkles,
  Save,
} from "lucide-react";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import { useAuth } from "@/hooks/useAuth";
import {
  whatsappService,
  WhatsappAutomationRule,
  WhatsappConfigStatus,
  WhatsappMessageRecord,
} from "@/services/whatsappService";

export default function WhatsappHubPage() {
  const { isAdmin, isSuperAdmin } = useAuth();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const isGlobalAdmin = mounted && (isAdmin || isSuperAdmin);

  const [activeTab, setActiveTab] = useState<"inbox" | "rules">("inbox");
  const [conversations, setConversations] = useState<WhatsappMessageRecord[]>([]);
  const [selectedPhone, setSelectedPhone] = useState<string>("");
  const [thread, setThread] = useState<WhatsappMessageRecord[]>([]);
  const [rules, setRules] = useState<WhatsappAutomationRule[]>([]);
  const [config, setConfig] = useState<WhatsappConfigStatus | null>(null);

  const [loadingConvos, setLoadingConvos] = useState<boolean>(true);
  const [loadingThread, setLoadingThread] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [searchText, setSearchText] = useState<string>("");
  const [composerText, setComposerText] = useState<string>("");
  const [newPhone, setNewPhone] = useState<string>("");
  const [lastWaUrl, setLastWaUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [savingRuleKey, setSavingRuleKey] = useState<string | null>(null);

  const loadInboxAndRules = useCallback(async () => {
    setLoadingConvos(true);
    try {
      const [convRes, rulesRes] = await Promise.all([
        whatsappService.getConversations(60),
        whatsappService.getRules(),
      ]);
      const list = convRes?.items || [];
      setConversations(list);
      setConfig(convRes?.config || rulesRes?.config || null);
      setRules(rulesRes?.rules || []);
      if (list.length > 0 && !selectedPhone) {
        setSelectedPhone(list[0].phone);
      }
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({
        type: "err",
        text: eObj?.response?.data?.message || eObj?.message || "Failed to load WhatsApp Hub",
      });
    } finally {
      setLoadingConvos(false);
    }
  }, [selectedPhone]);

  useEffect(() => {
    loadInboxAndRules();
  }, [loadInboxAndRules]);

  const loadThread = useCallback(async (phone: string) => {
    if (!phone) {
      setThread([]);
      return;
    }
    setLoadingThread(true);
    try {
      const res = await whatsappService.getMessages(phone, 80);
      setThread(res?.items || []);
    } catch {
      setThread([]);
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPhone) {
      loadThread(selectedPhone);
    }
  }, [selectedPhone, loadThread]);

  const filteredConversations = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      [c.phone, c.customerName, c.messageText, c.templateKey]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [conversations, searchText]);

  const handleSend = async (templateKey?: string) => {
    const targetPhone = (selectedPhone || newPhone).replace(/\D/g, "").slice(-10);
    if (targetPhone.length < 6) {
      setFeedback({ type: "err", text: "Enter or select a valid 10-digit phone number." });
      return;
    }
    if (!templateKey && !composerText.trim()) return;

    setSending(true);
    setFeedback(null);
    setLastWaUrl(null);
    try {
      const selectedConvo = conversations.find((c) => c.phone === targetPhone);
      const res = await whatsappService.sendMessage({
        phone: targetPhone,
        message: templateKey ? undefined : composerText.trim(),
        templateKey,
        customerName: selectedConvo?.customerName,
        leadMongoId: selectedConvo?.leadMongoId,
        leadId: selectedConvo?.leadId,
      });

      if (!templateKey) setComposerText("");
      setSelectedPhone(targetPhone);
      setNewPhone("");
      await Promise.all([loadThread(targetPhone), loadInboxAndRules()]);

      if (res.mode === "CLOUD_API") {
        setFeedback({ type: "ok", text: "Sent via Meta WhatsApp Cloud API." });
      } else {
        setLastWaUrl(res.waUrl);
        setFeedback({
          type: "ok",
          text: "Logged in WhatsApp Hub — ready to send via WhatsApp.",
        });
        window.open(res.waUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({
        type: "err",
        text: eObj?.response?.data?.message || eObj?.message || "Failed to send message",
      });
    } finally {
      setSending(false);
    }
  };

  const handleSaveRule = async (rule: WhatsappAutomationRule) => {
    setSavingRuleKey(rule.triggerKey);
    setFeedback(null);
    try {
      const res = await whatsappService.updateRule({
        triggerKey: rule.triggerKey,
        enabled: rule.enabled,
        templateText: rule.templateText,
        sendTrackLoanLink: rule.sendTrackLoanLink,
      });
      setRules((prev) =>
        prev.map((r) => (r.triggerKey === rule.triggerKey ? res.rule : r)),
      );
      setFeedback({ type: "ok", text: `Saved ${rule.label} rule.` });
    } catch (err: unknown) {
      const eObj = err as { response?: { data?: { message?: string } }; message?: string };
      setFeedback({
        type: "err",
        text: eObj?.response?.data?.message || eObj?.message || "Failed to save rule",
      });
    } finally {
      setSavingRuleKey(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <PageBreadcrumb pageTitle="WhatsApp Automation & Inbox" />
          <p className="mt-1 text-sm text-gray-500">
            Manage lead WhatsApp conversations and automated disposition templates ({config?.configured ? "Automated Dispatch" : "Direct WhatsApp"}).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadInboxAndRules}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw size={13} className={loadingConvos ? "animate-spin text-emerald-600" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("inbox")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === "inbox"
              ? "bg-white text-emerald-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Inbox size={14} />
          <span>Shared Inbox ({conversations.length})</span>
        </button>
        {isGlobalAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab("rules")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === "rules"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Settings size={14} />
            <span>Auto-Trigger Templates ({rules.length})</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            feedback.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-rose-50 text-rose-700 border border-rose-200"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {feedback.type === "ok" ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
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

      {activeTab === "inbox" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Conversation List */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col max-h-[660px]">
            <div className="p-3.5 border-b border-slate-100 space-y-2">
              <div className="relative">
                <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search phone or customer..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="New 10-digit phone..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const p = newPhone.replace(/\D/g, "").slice(-10);
                    if (p.length >= 6) setSelectedPhone(p);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Open
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loadingConvos ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Loader2 size={20} className="mx-auto animate-spin text-emerald-600 mb-2" />
                  Loading conversations...
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No WhatsApp conversations logged yet. Enter a phone number above or send a template from Power Dialer / Leads.
                </div>
              ) : (
                filteredConversations.map((c) => {
                  const active = selectedPhone === c.phone;
                  return (
                    <button
                      key={c.phone}
                      type="button"
                      onClick={() => setSelectedPhone(c.phone)}
                      className={`w-full text-left px-4 py-3 transition cursor-pointer ${
                        active ? "bg-emerald-50 border-l-4 border-l-emerald-600" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {c.customerName || c.phone}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {c.phone}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {c.direction === "INBOUND" ? "Customer: " : "You: "}
                        {c.messageText}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Active Thread & Templates */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col min-h-[540px] max-h-[660px]">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageCircle size={16} className="text-emerald-600" />
                <span className="text-xs font-extrabold text-slate-900">
                  {selectedPhone ? `Chat with ${selectedPhone}` : "Select a conversation"}
                </span>
              </div>

              {selectedPhone && (
                <div className="flex flex-wrap gap-1.5">
                  {rules.map((r) => (
                    <button
                      key={r.triggerKey}
                      type="button"
                      disabled={sending}
                      onClick={() => handleSend(r.triggerKey)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-[11px] font-bold transition cursor-pointer"
                    >
                      <Sparkles size={11} />
                      {r.triggerKey}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5 bg-slate-50/50">
              {!selectedPhone ? (
                <p className="text-center text-xs text-slate-400 py-16">
                  Select a contact on the left or enter a 10-digit phone number to start messaging.
                </p>
              ) : loadingThread ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <Loader2 size={20} className="mx-auto animate-spin text-emerald-600 mb-2" />
                  Loading thread...
                </div>
              ) : thread.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-12">
                  No messages with {selectedPhone} yet. Pick a template pill above or write a message below.
                </p>
              ) : (
                thread.map((m, idx) => {
                  const out = m.direction === "OUTBOUND";
                  return (
                    <div key={m.id || idx} className={`flex ${out ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs border ${
                          out
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-800 border-slate-200"
                        }`}
                      >
                        <div className="whitespace-pre-wrap leading-relaxed">{m.messageText}</div>
                        <div className={`mt-1 text-[10px] flex justify-between gap-3 ${out ? "text-emerald-100" : "text-slate-400"}`}>
                          <span>{out ? `${m.agentName || "Agent"} • ${m.mode}` : "Customer"}</span>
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

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3.5 border-t border-slate-200 bg-white flex items-center gap-2"
            >
              <input
                type="text"
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder="Type WhatsApp message (supports {{name}} / custom text)..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !composerText.trim() || (!selectedPhone && !newPhone.trim())}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                Send
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Admin Auto-Trigger Templates Tab */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rules.map((rule) => (
            <div
              key={rule.triggerKey}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-extrabold">
                    DISPOSITION: {rule.triggerKey}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{rule.label}</h3>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r) =>
                          r.triggerKey === rule.triggerKey
                            ? { ...r, enabled: e.target.checked }
                            : r,
                        ),
                      )
                    }
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Enabled
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Template Message (Variables: {"{{name}}"}, {"{{loanType}}"})
                </label>
                <textarea
                  rows={3}
                  value={rule.templateText}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((r) =>
                        r.triggerKey === rule.triggerKey
                          ? { ...r, templateText: e.target.value }
                          : r,
                      ),
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rule.sendTrackLoanLink}
                    onChange={(e) =>
                      setRules((prev) =>
                        prev.map((r) =>
                          r.triggerKey === rule.triggerKey
                            ? { ...r, sendTrackLoanLink: e.target.checked }
                            : r,
                        ),
                      )
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Append /track-loan link
                </label>

                <button
                  type="button"
                  disabled={savingRuleKey === rule.triggerKey}
                  onClick={() => handleSaveRule(rule)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingRuleKey === rule.triggerKey ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Save size={12} />
                  )}
                  Save Rule
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
