"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Webhook,
  Zap,
  CheckCircle2,
  ShieldAlert,
  Copy,
  Check,
  Play,
  Plus,
  RefreshCw,
  Users,
  Trash2,
  X,
  Loader2,
  ArrowRightLeft,
  Code2,
  ExternalLink,
} from "lucide-react";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import api from "@/lib/axios";

interface WebhookSource {
  id: number;
  webhookKey: string;
  name: string;
  provider: string;
  defaultSource: string;
  verifyToken: string;
  isActive: boolean;
  roundRobinEnabled: boolean;
  eligibleUserIds: string[];
  lastAssignedIndex: number;
  receivedCount: number;
  dedupedCount: number;
  lastReceivedAt: string | null;
}

interface WebhookLog {
  id: number;
  sourceName: string;
  phone: string;
  customerName: string;
  action: "CREATED" | "DEDUPED_UPDATED" | "REJECTED";
  leadId: string;
  leadMongoId?: string;
  assignedToName: string;
  note: string;
  createdAt: string;
}

interface AgentOption {
  _id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: string;
  isActive?: boolean;
}

function getSamplePayload(src: WebhookSource): string {
  if (src.provider === "META_ADS") {
    return JSON.stringify(
      {
        field_data: [
          { name: "full_name", values: ["Rahul Verma"] },
          { name: "phone_number", values: ["+919876543210"] },
          { name: "city", values: ["Delhi"] },
          { name: "loan_type", values: ["Personal Loan"] },
        ],
      },
      null,
      2,
    );
  }
  if (src.provider === "GOOGLE_ADS") {
    return JSON.stringify(
      {
        user_column_data: [
          { column_id: "FULL_NAME", string_value: "Priya Sharma" },
          { column_id: "PHONE_NUMBER", string_value: "9811223344" },
          { column_id: "CITY", string_value: "Mumbai" },
        ],
        leadSource: "Google Ads",
      },
      null,
      2,
    );
  }
  return JSON.stringify(
    {
      fullName: "Amit Kumar",
      phone: "9876501234",
      email: "amit@example.com",
      city: "Noida",
      loanType: "Personal Loan",
      loanAmount: 500000,
      source: src.defaultSource,
    },
    null,
    2,
  );
}

export default function LeadWebhooksPage() {
  const [sources, setSources] = useState<WebhookSource[]>([]);
  const [logs, setLogs] = useState<WebhookLog[]>([]);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedDocsId, setExpandedDocsId] = useState<number | null>(null);

  // Add Source Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newProvider, setNewProvider] = useState("CUSTOM");
  const [newDefaultSource, setNewDefaultSource] = useState("");
  const [creating, setCreating] = useState(false);

  // Test Capture Modal
  const [testingSource, setTestingSource] = useState<WebhookSource | null>(null);
  const [testName, setTestName] = useState("Test Lead F2");
  const [testPhone, setTestPhone] = useState("9999888877");
  const [testCity, setTestCity] = useState("New Delhi");
  const [testLoanType, setTestLoanType] = useState("Personal Loan");
  const [testLoanAmount, setTestLoanAmount] = useState("500000");
  const [submittingTest, setSubmittingTest] = useState(false);

  // Round-Robin Pool Editor Modal
  const [editingPoolSource, setEditingPoolSource] =
    useState<WebhookSource | null>(null);
  const [selectedPoolIds, setSelectedPoolIds] = useState<string[]>([]);
  const [savingPool, setSavingPool] = useState(false);

  const rawBase =
    process.env.NEXT_PUBLIC_API_URL ||
    api.defaults.baseURL ||
    "https://api.f2fintech.in/api";
  const resolvedApiBase =
    typeof window !== "undefined" && rawBase.startsWith("/")
      ? `${window.location.origin}${rawBase}`
      : rawBase;

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [srcRes, logRes, usrRes] = await Promise.allSettled([
        api.get("/webhooks/sources"),
        api.get("/webhooks/logs?limit=40"),
        api.get("/users?limit=200&isActive=true"),
      ]);

      if (srcRes.status === "fulfilled") {
        setSources(
          Array.isArray(srcRes.value.data?.data) ? srcRes.value.data.data : [],
        );
      } else {
        const status = (srcRes.reason as { response?: { status?: number } })
          ?.response?.status;
        if (status === 404) {
          setError(
            "Backend par /api/webhooks route active nahi hai — crm-server ko rebuild aur restart karein.",
          );
        } else if (status === 403) {
          setError("Access denied: Sirf Admin / Super Admin allowed hain.");
        } else {
          setError("Failed to connect to webhook backend service.");
        }
      }

      if (logRes.status === "fulfilled") {
        setLogs(
          Array.isArray(logRes.value.data?.data) ? logRes.value.data.data : [],
        );
      }

      if (usrRes.status === "fulfilled") {
        const raw =
          usrRes.value.data?.data ||
          usrRes.value.data?.users ||
          usrRes.value.data ||
          [];
        const list = Array.isArray(raw) ? raw : [];
        setAgents(
          list.filter(
            (u: AgentOption) =>
              u.isActive !== false &&
              ["EMPLOYEE", "TEAM_LEADER", "MANAGER"].includes(
                String(u.role || "").toUpperCase(),
              ),
          ),
        );
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load lead webhooks",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCopy = (key: string, value: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const handleToggleSource = async (
    src: WebhookSource,
    field: "isActive" | "roundRobinEnabled",
  ) => {
    try {
      const patch = { [field]: !src[field] };
      const res = await api.patch(`/webhooks/sources/${src.id}`, patch);
      if (res.data?.data) {
        setSources((prev) =>
          prev.map((s) => (s.id === src.id ? res.data.data : s)),
        );
        showNotice(`Updated ${src.name}`);
      }
    } catch {
      setError("Failed to update webhook settings.");
    }
  };

  const openTestModal = (src: WebhookSource) => {
    setTestingSource(src);
    setTestName(`Sample ${src.defaultSource} Lead`);
    setTestPhone(`9999${Math.floor(100000 + Math.random() * 899999)}`);
    setTestCity("New Delhi");
    setTestLoanType("Personal Loan");
    setTestLoanAmount("500000");
  };

  const handleRunTestCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testingSource) return;
    try {
      setSubmittingTest(true);
      const res = await api.post(`/webhooks/sources/${testingSource.id}/test`, {
        fullName: testName.trim() || "Webhook Test Lead",
        phone: testPhone.trim(),
        city: testCity.trim() || "New Delhi",
        loanType: testLoanType.trim() || "Personal Loan",
        loanAmount: Number(testLoanAmount) || 500000,
      });
      const info = res.data;
      setTestingSource(null);
      showNotice(
        `Lead ${info?.leadId || ""} (${info?.action || "CREATED"}) -> Assigned to ${info?.assignedTo || "Unassigned"}`,
      );
      await loadAll();
    } catch (err: unknown) {
      const apiMsg = (
        err as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      setError(
        apiMsg || (err instanceof Error ? err.message : "Test capture failed"),
      );
    } finally {
      setSubmittingTest(false);
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      setCreating(true);
      await api.post("/webhooks/sources", {
        name: newName.trim(),
        provider: newProvider,
        defaultSource: newDefaultSource.trim() || newName.trim(),
        roundRobinEnabled: true,
      });
      setNewName("");
      setNewDefaultSource("");
      setShowCreateModal(false);
      showNotice("Custom webhook connector created.");
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Create webhook failed");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteSource = async (src: WebhookSource) => {
    if (!confirm(`Delete webhook connector "${src.name}"?`)) return;
    try {
      await api.delete(`/webhooks/sources/${src.id}`);
      setSources((prev) => prev.filter((s) => s.id !== src.id));
      showNotice("Webhook connector removed.");
    } catch {
      setError("Failed to delete webhook connector.");
    }
  };

  const openPoolModal = (src: WebhookSource) => {
    setEditingPoolSource(src);
    setSelectedPoolIds(src.eligibleUserIds || []);
  };

  const togglePoolAgent = (id: string) => {
    setSelectedPoolIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const savePool = async () => {
    if (!editingPoolSource) return;
    try {
      setSavingPool(true);
      const res = await api.patch(`/webhooks/sources/${editingPoolSource.id}`, {
        eligibleUserIds: selectedPoolIds,
      });
      if (res.data?.data) {
        setSources((prev) =>
          prev.map((s) =>
            s.id === editingPoolSource.id ? res.data.data : s,
          ),
        );
      }
      setEditingPoolSource(null);
      showNotice("Round-Robin agent pool saved.");
    } catch {
      setError("Failed to save Round-Robin pool.");
    } finally {
      setSavingPool(false);
    }
  };

  const totalReceived = sources.reduce((s, x) => s + x.receivedCount, 0);
  const totalDeduped = sources.reduce((s, x) => s + x.dedupedCount, 0);
  const activeCount = sources.filter((x) => x.isActive).length;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <PageBreadcrumb pageTitle="Lead Webhooks & Auto-Routing" />
          <p className="mt-1 text-sm text-gray-500">
            Real-time inbound webhooks for Meta/Google Ads, Website &amp; Partners with phone deduplication and Round-Robin agent assignment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/leads"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <ExternalLink size={14} /> View Captured Leads
          </Link>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus size={15} /> Add Custom Webhook
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Summary Banner */}
      <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-indigo-50 p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Zap size={22} />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">
              {activeCount} Active Capture Connectors • Auto-Dedupe &amp; Round-Robin
            </h3>
            <p className="text-xs text-gray-600">
              Incoming leads normalize to 10-digit phone numbers: existing leads update Timeline automatically, and new leads route in Round-Robin to active agents.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-center">
            <div className="font-bold text-lg text-gray-900">
              {totalReceived}
            </div>
            <div className="text-[10px] font-semibold uppercase text-gray-500">
              Captured
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-center">
            <div className="font-bold text-lg text-amber-700">
              {totalDeduped}
            </div>
            <div className="text-[10px] font-semibold uppercase text-gray-500">
              Deduped
            </div>
          </div>
        </div>
      </div>

      {/* Webhook Source Cards */}
      {loading && sources.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs text-gray-500">
          <Loader2 size={16} className="animate-spin text-blue-600" />
          Loading webhook connectors...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {sources.map((src) => {
            const ingestUrl = `${resolvedApiBase.replace(/\/+$/, "")}/webhooks/ingest/${src.webhookKey}`;
            const samplePayload = getSamplePayload(src);
            const curlCmd = `curl -X POST "${ingestUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "x-webhook-secret: ${src.verifyToken}" \\\n  -d '${samplePayload.replace(/\n/g, " ")}'`;
            const isDocsOpen = expandedDocsId === src.id;

            return (
              <div
                key={src.id}
                className={`rounded-2xl border p-5 transition-all ${
                  src.isActive
                    ? "border-emerald-200 bg-white shadow-xs"
                    : "border-gray-200 bg-gray-50/60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Webhook size={20} />
                    </div>
                    <div>
                      <h4 className="font-bold text-gray-900 text-sm">
                        {src.name}
                      </h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                        {src.provider} • Source: {src.defaultSource} •{" "}
                        {src.receivedCount} hits ({src.dedupedCount} deduped)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleSource(src, "isActive")}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        src.isActive
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {src.isActive ? (
                        <>
                          <CheckCircle2 size={12} /> Active
                        </>
                      ) : (
                        <>
                          <ShieldAlert size={12} /> Paused
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSource(src)}
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete Connector"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Endpoint URL & Verify Token */}
                <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 border border-slate-200/80 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-500 shrink-0">
                      POST URL:
                    </span>
                    <code className="truncate font-mono text-slate-800">
                      {ingestUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(`url-${src.id}`, ingestUrl)}
                      className="shrink-0 rounded bg-white px-2 py-0.5 text-[10px] font-bold text-blue-600 border border-slate-200 hover:bg-blue-50"
                    >
                      {copiedId === `url-${src.id}` ? (
                        <Check size={12} />
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-500 shrink-0">
                      Verify / Secret:
                    </span>
                    <code className="truncate font-mono text-slate-700">
                      {src.verifyToken}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(`tok-${src.id}`, src.verifyToken)
                      }
                      className="shrink-0 rounded bg-white px-2 py-0.5 text-[10px] font-bold text-blue-600 border border-slate-200 hover:bg-blue-50"
                    >
                      {copiedId === `tok-${src.id}` ? (
                        <Check size={12} />
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Controls Row */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleSource(src, "roundRobinEnabled")}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        src.roundRobinEnabled
                          ? "border-blue-200 bg-blue-50 text-blue-700"
                          : "border-gray-200 bg-gray-50 text-gray-600"
                      }`}
                    >
                      <ArrowRightLeft size={12} />
                      Round-Robin: {src.roundRobinEnabled ? "ON" : "OFF"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openPoolModal(src)}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                    >
                      <Users size={12} />
                      {src.eligibleUserIds.length > 0
                        ? `${src.eligibleUserIds.length} Agents`
                        : `All Active (${agents.length})`}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDocsId(isDocsOpen ? null : src.id)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                    >
                      <Code2 size={12} />
                      {isDocsOpen ? "Hide Setup" : "Payload & Setup"}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openTestModal(src)}
                    disabled={!src.isActive}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Play size={12} />
                    Test Lead Capture
                  </button>
                </div>

                {/* Setup Snippet */}
                {isDocsOpen && (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-900 p-3 text-[11px] text-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-300">
                        Sample JSON / cURL Integration
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(`curl-${src.id}`, curlCmd)}
                        className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 hover:bg-slate-700"
                      >
                        {copiedId === `curl-${src.id}` ? (
                          <>
                            <Check size={11} /> Copied cURL
                          </>
                        ) : (
                          <>
                            <Copy size={11} /> Copy cURL
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="overflow-x-auto text-[10px] leading-relaxed text-emerald-300">
                      {samplePayload}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Webhook Delivery & Dedupe Logs */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
        <div className="border-b border-gray-100 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Recent Webhook Capture &amp; Deduplication Logs
            </h3>
            <p className="text-[11px] text-gray-500">
              Tracks new Round-Robin assignments and automatically merged repeat inquiries.
            </p>
          </div>
          <span className="text-xs font-semibold text-gray-500">
            Last {logs.length} events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
            <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-600">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Lead / Phone</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Assigned To</th>
                <th className="px-4 py-2.5">Lead</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-gray-400"
                  >
                    No webhook events captured yet. Click &ldquo;Test Lead Capture&rdquo; on any connector above to verify.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-gray-50/70">
                    <td className="px-4 py-2.5 text-[11px] text-gray-500 whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-gray-800">
                      {l.sourceName}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-gray-900">
                        {l.customerName || "—"}
                      </div>
                      <div className="font-mono text-[11px] text-gray-500">
                        {l.phone || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          l.action === "CREATED"
                            ? "bg-emerald-50 text-emerald-700"
                            : l.action === "DEDUPED_UPDATED"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {l.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-gray-800">
                      {l.assignedToName || "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      {l.leadMongoId ? (
                        <Link
                          href={`/leads/${l.leadMongoId}`}
                          className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline"
                        >
                          {l.leadId || "View Lead"} <ExternalLink size={11} />
                        </Link>
                      ) : (
                        <span className="text-gray-600">
                          {l.leadId || l.note || "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Webhook Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-gray-900">
                Add Custom Lead Webhook
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateSource} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Connector Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Landing Page Home Loan"
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Provider Type
                </label>
                <select
                  value={newProvider}
                  onChange={(e) => setNewProvider(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-blue-500"
                >
                  <option value="CUSTOM">Custom Webhook JSON</option>
                  <option value="META_ADS">Meta Lead Ads</option>
                  <option value="GOOGLE_ADS">Google Ads Lead Form</option>
                  <option value="WEBSITE">Website Inquiry</option>
                  <option value="PARTNER">Channel Partner</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  CRM Lead Source Tag
                </label>
                <input
                  type="text"
                  value={newDefaultSource}
                  onChange={(e) => setNewDefaultSource(e.target.value)}
                  placeholder="e.g. Landing Page (optional)"
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-gray-200 px-4 py-2 font-semibold text-gray-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Webhook"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Test Lead Capture Modal */}
      {testingSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Simulate Webhook Lead Capture
                </h3>
                <p className="text-[11px] text-gray-500">
                  {testingSource.name} — enter a new phone for Round-Robin or an existing lead phone to test Deduplication.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTestingSource(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRunTestCapture} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  required
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  10-Digit Phone Number
                </label>
                <input
                  type="text"
                  required
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 font-mono outline-none focus:border-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={testCity}
                    onChange={(e) => setTestCity(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Loan Amount
                  </label>
                  <input
                    type="number"
                    value={testLoanAmount}
                    onChange={(e) => setTestLoanAmount(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Loan Type
                </label>
                <input
                  type="text"
                  value={testLoanType}
                  onChange={(e) => setTestLoanType(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTestingSource(null)}
                  className="rounded-lg border border-gray-200 px-4 py-2 font-semibold text-gray-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTest}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {submittingTest ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Play size={13} />
                  )}
                  Send Test Webhook
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Round-Robin Pool Editor Modal */}
      {editingPoolSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Round-Robin Agent Pool
                </h3>
                <p className="text-[11px] text-gray-500">
                  {editingPoolSource.name} — leave empty to rotate across all active agents.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPoolSource(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl my-3">
              {agents.length === 0 ? (
                <div className="p-4 text-center text-xs text-gray-400">
                  No active agents loaded.
                </div>
              ) : (
                agents.map((ag) => {
                  const full =
                    `${ag.firstName || ""} ${ag.lastName || ""}`.trim() ||
                    ag.email ||
                    ag._id;
                  const checked = selectedPoolIds.includes(ag._id);
                  return (
                    <label
                      key={ag._id}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-gray-50 cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-gray-900">{full}</div>
                        <div className="text-[10px] text-gray-500">{ag.role}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePoolAgent(ag._id)}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600"
                      />
                    </label>
                  );
                })
              )}
            </div>
            <div className="flex justify-between items-center pt-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedPoolIds([])}
                className="text-gray-500 hover:text-gray-800 font-semibold"
              >
                Clear Selection (Use All)
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPoolSource(null)}
                  className="rounded-lg border border-gray-200 px-3.5 py-1.5 font-semibold text-gray-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={savePool}
                  disabled={savingPool}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingPool ? "Saving..." : "Save Pool"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
