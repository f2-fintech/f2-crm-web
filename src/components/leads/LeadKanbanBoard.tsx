"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Phone,
  MessageCircle,
  GitBranch,
  AlertTriangle,
  Clock,
  IndianRupee,
  Loader2,
  User,
} from "lucide-react";
import api from "@/lib/axios";
import type { LeadFilters } from "@/hooks/useLeads";

export interface KanbanLeadItem {
  _id: string;
  leadId?: string;
  fullName?: string;
  phone?: string;
  loanType?: string;
  loanAmount?: number;
  status?: string;
  city?: string;
  leadSource?: string;
  omsTicketStatus?: string;
  assignedTo?: { _id?: string; firstName?: string; lastName?: string } | string | null;
  createdAt?: string;
  updatedAt?: string;
}

interface LeadKanbanBoardProps {
  filters?: LeadFilters;
  search?: string;
  onViewJourney: (lead: KanbanLeadItem) => void;
  onStatusUpdated?: () => void;
}

const COLUMNS = [
  {
    id: "NEW",
    title: "New Leads",
    dot: "bg-blue-500",
    headerBg: "bg-blue-50/70 border-blue-200",
  },
  {
    id: "CONTACTED",
    title: "Contacted",
    dot: "bg-indigo-500",
    headerBg: "bg-indigo-50/70 border-indigo-200",
  },
  {
    id: "QUALIFIED",
    title: "Qualified / Docs",
    dot: "bg-amber-500",
    headerBg: "bg-amber-50/70 border-amber-200",
  },
  {
    id: "CONVERTED",
    title: "Converted / Login",
    dot: "bg-emerald-500",
    headerBg: "bg-emerald-50/70 border-emerald-200",
  },
  {
    id: "LOST",
    title: "Lost / Rejected",
    dot: "bg-rose-500",
    headerBg: "bg-rose-50/70 border-rose-200",
  },
];

function getSlaBadge(lead: KanbanLeadItem): {
  label: string;
  tone: "breached" | "risk" | "ok";
} | null {
  const st = String(lead.status || "NEW").toUpperCase();
  if (st === "CONVERTED" || st === "LOST") return null;
  const ref = lead.updatedAt || lead.createdAt;
  if (!ref) return null;
  const ms = Date.now() - new Date(ref).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const hours = ms / (1000 * 60 * 60);
  if (hours >= 72) {
    return { label: `SLA Breached (${Math.floor(hours / 24)}d)`, tone: "breached" };
  }
  if (hours >= 48) {
    return { label: `SLA At Risk (${Math.round(hours)}h)`, tone: "risk" };
  }
  return {
    label: hours < 24 ? `${Math.max(1, Math.round(hours))}h ago` : `${Math.floor(hours / 24)}d ago`,
    tone: "ok",
  };
}

function formatINR(val?: number): string {
  if (!val || Number.isNaN(val)) return "";
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(1)} L`;
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

export default function LeadKanbanBoard({
  filters,
  search,
  onViewJourney,
  onStatusUpdated,
}: LeadKanbanBoardProps) {
  const [boardLeads, setBoardLeads] = useState<KanbanLeadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {
        page: 1,
        limit: 120,
      };
      if (search) params.search = search;
      if (filters) {
        Object.entries(filters).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== "") {
            params[k] = String(v);
          }
        });
      }
      const res = await api.get("/leads", { params });
      const items = res.data?.data?.leads || res.data?.data || res.data?.leads || [];
      setBoardLeads(Array.isArray(items) ? items : []);
    } catch {
      setBoardLeads([]);
    } finally {
      setLoading(false);
    }
  }, [filters, search]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const moveLeadStage = async (leadId: string, nextStatus: string) => {
    const prev = [...boardLeads];
    setBoardLeads((curr) =>
      curr.map((l) => (l._id === leadId ? { ...l, status: nextStatus } : l)),
    );
    try {
      setMovingId(leadId);
      await api.patch(`/leads/${leadId}`, { status: nextStatus });
      if (onStatusUpdated) onStatusUpdated();
    } catch {
      setBoardLeads(prev);
    } finally {
      setMovingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white py-20 text-xs text-gray-500">
        <Loader2 size={16} className="animate-spin text-blue-600" />
        Loading pipeline board...
      </div>
    );
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-3">
      {COLUMNS.map((col) => {
        const colLeads = boardLeads.filter(
          (l) => String(l.status || "NEW").toUpperCase() === col.id,
        );
        const slaCount = colLeads.filter((l) => {
          const b = getSlaBadge(l);
          return b && (b.tone === "breached" || b.tone === "risk");
        }).length;

        return (
          <div
            key={col.id}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain") || draggedId;
              if (id) moveLeadStage(id, col.id);
              setDraggedId(null);
            }}
            className="min-w-[290px] w-[290px] shrink-0 rounded-2xl border border-gray-200 bg-slate-50/70 flex flex-col max-h-[75vh]"
          >
            <div className={`px-3.5 py-2.5 border-b rounded-t-2xl ${col.headerBg}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                  <span className="text-xs font-bold text-gray-900">
                    {col.title}
                  </span>
                </div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-gray-700 border border-gray-200">
                  {colLeads.length}
                </span>
              </div>
              {slaCount > 0 && (
                <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                  <AlertTriangle size={11} />
                  {slaCount} lead{slaCount === 1 ? "" : "s"} needing SLA follow-up
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {colLeads.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-200 bg-white/60 py-8 text-center text-[11px] text-gray-400">
                  Drop lead here
                </div>
              ) : (
                colLeads.map((lead) => {
                  const sla = getSlaBadge(lead);
                  const ownerObj =
                    lead.assignedTo && typeof lead.assignedTo === "object"
                      ? `${lead.assignedTo.firstName || ""} ${lead.assignedTo.lastName || ""}`.trim()
                      : "";
                  return (
                    <div
                      key={lead._id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedId(lead._id);
                        e.dataTransfer.setData("text/plain", lead._id);
                      }}
                      className={`rounded-xl border border-gray-200 bg-white p-3 shadow-2xs hover:shadow-sm transition cursor-grab active:cursor-grabbing ${
                        movingId === lead._id ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/leads/${lead._id}`}
                          className="text-xs font-bold text-gray-900 hover:text-blue-600 line-clamp-1"
                        >
                          {lead.fullName || "Unnamed Lead"}
                        </Link>
                        {sla && (
                          <span
                            className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              sla.tone === "breached"
                                ? "bg-rose-100 text-rose-700"
                                : sla.tone === "risk"
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            <Clock size={9} />
                            {sla.label}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[11px] text-gray-600">
                        <span className="font-mono">{lead.phone || "—"}</span>
                        {lead.loanAmount ? (
                          <span className="inline-flex items-center font-bold text-emerald-700">
                            <IndianRupee size={10} />
                            {formatINR(lead.loanAmount).replace("₹", "")}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                        {lead.loanType && (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                            {lead.loanType}
                          </span>
                        )}
                        {lead.leadSource && (
                          <span className="rounded bg-purple-50 px-1.5 py-0.5 font-medium text-purple-700">
                            {lead.leadSource}
                          </span>
                        )}
                        {ownerObj && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                            <User size={9} />
                            {ownerObj}
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-gray-100 pt-2">
                        <div className="flex items-center gap-1.5">
                          {lead.phone && (
                            <Link
                              href={`/dialer?view=power&phone=${encodeURIComponent(lead.phone)}&name=${encodeURIComponent(lead.fullName || "")}&leadId=${lead._id}`}
                              className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                            >
                              <Phone size={10} /> Dial
                            </Link>
                          )}
                          {lead.phone && (
                            <Link
                              href={`/whatsapp?phone=${encodeURIComponent(lead.phone)}&name=${encodeURIComponent(lead.fullName || "")}`}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                            >
                              <MessageCircle size={10} /> WA
                            </Link>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onViewJourney(lead)}
                          className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                        >
                          <GitBranch size={10} /> Journey
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
