"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  TrendingUp,
  Users,
  Target,
  Activity,
  Calendar,
  Download,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Landmark,
  Filter,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import useDashboard from "@/hooks/useDashboard";
import axios from "@/lib/axios";
import AgentAnalyticsInsights from "./AgentAnalyticsInsights";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface MonthlyFlowItem {
  monthKey: string;
  label: string;
  allocated: number;
  processed: number;
  positive: number;
  negative: number;
  converted: number;
  disbursedCount: number;
  disbursedAmount: number;
}

interface TeamMovementItem {
  teamId: string;
  teamName: string;
  managerName: string;
  membersCount: number;
  assignedLeads: number;
  processedLeads: number;
  positiveResponses: number;
  negativeResponses: number;
  pendingLeads: number;
  convertedLeads: number;
  rejectedLeads: number;
  disbursedCount: number;
  disbursedAmount: number;
  conversionRate: number;
}

interface ExecutiveAnalyticsData {
  scope: "GLOBAL" | "HIERARCHY";
  appliedFilters?: {
    months: number;
    fromDate: string;
    toDate: string;
    teamId: string;
    source: string;
  };
  teamsList?: Array<{ teamId: string; teamName: string }>;
  overview: {
    totalAssigned: number;
    totalProcessed: number;
    totalPositive: number;
    totalNegative: number;
    totalPending: number;
    totalConverted: number;
    totalRejected: number;
    totalDisbursedCount: number;
    totalDisbursedAmount: number;
    conversionRate: number;
    activeAgents: number;
  };
  monthlyFlow: MonthlyFlowItem[];
  teamMovement: TeamMovementItem[];
  leadBreakdown: {
    statusCounts: Record<string, number>;
    sourceCounts: Record<string, number>;
    monthlyLeadCounts: number[];
    productBreakdown: Array<{ name: string; count: number }>;
  };
}

const formatINR = (val: number) => {
  if (!val || Number.isNaN(val)) return "₹0";
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
};

export default function AnalyticsPage() {
  const [months, setMonths] = useState<number>(6);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [teamId, setTeamId] = useState<string>("ALL");
  const [source, setSource] = useState<string>("ALL");

  const { agentWorkload, loading: dashboardLoading } = useDashboard({
    onlyAgentWorkload: true,
  });
  const [execData, setExecData] = useState<ExecutiveAnalyticsData | null>(null);
  const [execLoading, setExecLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchExecutiveAnalytics = useCallback(async () => {
    try {
      setExecLoading(true);
      setError(null);
      const params = new URLSearchParams();
      params.set("months", String(months));
      if (fromDate) params.set("fromDate", fromDate);
      if (toDate) params.set("toDate", toDate);
      if (teamId && teamId !== "ALL") params.set("teamId", teamId);
      if (source && source !== "ALL") params.set("source", source);

      const res = await axios.get(
        `/dashboard/executive-analytics?${params.toString()}`,
        { timeout: 120000 },
      );
      if (res.data?.success && res.data?.data) {
        setExecData(res.data.data);
      } else {
        setExecData(null);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to load executive analytics";
      setError(msg);
    } finally {
      setExecLoading(false);
    }
  }, [months, fromDate, toDate, teamId, source]);

  useEffect(() => {
    fetchExecutiveAnalytics();
  }, [fetchExecutiveAnalytics]);

  const handleResetFilters = () => {
    setMonths(6);
    setFromDate("");
    setToDate("");
    setTeamId("ALL");
    setSource("ALL");
  };

  const hasCustomFilters =
    Boolean(fromDate) ||
    Boolean(toDate) ||
    teamId !== "ALL" ||
    source !== "ALL" ||
    months !== 6;

  const handleExportReport = () => {
    if (!execData) return;
    const rows: string[] = [];
    rows.push("=== EXECUTIVE ANALYTICS FILTER SUMMARY ===");
    rows.push(
      `Period,${execData.appliedFilters?.fromDate || "All"} to ${execData.appliedFilters?.toDate || "Today"},Team,${teamId},Source,${source}`,
    );
    rows.push("");
    rows.push("=== MONTH-WISE DATA FLOW ===");
    rows.push(
      "Month,Allocated,Processed,Positive Responses,Negative Responses,Converted,Disbursed Count,Disbursed Amount",
    );
    execData.monthlyFlow.forEach((m) => {
      rows.push(
        `"${m.label}",${m.allocated},${m.processed},${m.positive},${m.negative},${m.converted},${m.disbursedCount},${m.disbursedAmount}`,
      );
    });
    rows.push("");
    rows.push("=== TEAM-WISE MOVEMENT DASHBOARD ===");
    rows.push(
      "Team,Manager,Members,Total Assigned,Total Processed,Positive,Negative,Pending,Converted,Rejected,Final Disbursed,Disbursed Amount,Conversion %",
    );
    execData.teamMovement.forEach((t) => {
      rows.push(
        `"${t.teamName.replace(/"/g, '""')}","${t.managerName.replace(/"/g, '""')}",${t.membersCount},${t.assignedLeads},${t.processedLeads},${t.positiveResponses},${t.negativeResponses},${t.pendingLeads},${t.convertedLeads},${t.rejectedLeads},${t.disbursedCount},${t.disbursedAmount},${t.conversionRate}%`,
      );
    });
    const csvContent = "\uFEFF" + rows.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `F2_Analytics_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const monthlyFlow = execData?.monthlyFlow || [];
  const teamMovement = execData?.teamMovement || [];
  const products = execData?.leadBreakdown?.productBreakdown || [];
  const teamsList = execData?.teamsList || [];
  const overview = execData?.overview;

  const monthlyOptions: ApexCharts.ApexOptions = {
    chart: { type: "area", toolbar: { show: false }, fontFamily: "inherit" },
    colors: ["#3b82f6", "#10b981", "#f43f5e", "#8b5cf6"],
    stroke: { curve: "smooth", width: 2.5 },
    fill: {
      type: "gradient",
      gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.05 },
    },
    xaxis: { categories: monthlyFlow.map((m) => m.label) },
    dataLabels: { enabled: false },
    grid: { borderColor: "#f3f4f6" },
    legend: { position: "top" },
  };

  const monthlySeries = [
    { name: "Allocated", data: monthlyFlow.map((m) => m.allocated) },
    { name: "Positive", data: monthlyFlow.map((m) => m.positive) },
    { name: "Negative", data: monthlyFlow.map((m) => m.negative) },
    { name: "Converted", data: monthlyFlow.map((m) => m.converted) },
  ];

  const donutOptions: ApexCharts.ApexOptions = {
    chart: { type: "donut", fontFamily: "inherit" },
    labels:
      products.length > 0 ? products.map((p) => p.name) : ["No Lead Data"],
    colors: ["#3b82f6", "#8b5cf6", "#10b981", "#f59e0b", "#ec4899", "#64748b"],
    legend: { position: "bottom" },
    dataLabels: { enabled: false },
  };

  const donutSeries =
    products.length > 0 ? products.map((p) => p.count) : [1];

  const topTeams = teamMovement.slice(0, 8);
  const teamBarOptions: ApexCharts.ApexOptions = {
    chart: { type: "bar", toolbar: { show: false }, fontFamily: "inherit" },
    colors: ["#3b82f6", "#10b981", "#f59e0b", "#ef4444"],
    plotOptions: { bar: { borderRadius: 4, columnWidth: "55%" } },
    xaxis: {
      categories:
        topTeams.length > 0
          ? topTeams.map((t) =>
              t.teamName.length > 16
                ? `${t.teamName.slice(0, 14)}..`
                : t.teamName,
            )
          : ["No Teams"],
    },
    grid: { borderColor: "#f3f4f6" },
    dataLabels: { enabled: false },
    legend: { position: "top" },
  };

  const teamBarSeries = [
    { name: "Assigned", data: topTeams.map((t) => t.assignedLeads) },
    { name: "Positive", data: topTeams.map((t) => t.positiveResponses) },
    { name: "Pending", data: topTeams.map((t) => t.pendingLeads) },
    { name: "Converted", data: topTeams.map((t) => t.convertedLeads) },
  ];

  const isLoading = execLoading && !execData;

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Clear Workflow Links */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <PageBreadcrumb pageTitle="Executive & Team Movement Analytics" />
          <p className="mt-1 text-sm text-gray-500">
            Unified Month-wise Data Flow &amp; Team-wise Funnel across CRM Leads + Notion Calling Sheets
            {execData?.scope === "HIERARCHY" ? " (scoped to your reporting hierarchy)" : ""}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/leads/analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
          >
            Lead Funnel Analytics <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={fetchExecutiveAnalytics}
            disabled={execLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 shadow-2xs disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${execLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            disabled={!execData}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 shadow-2xs disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Report
          </button>
        </div>
      </div>

      {/* Interactive Exact Filter Bar */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 mr-1 pb-2">
            <Filter className="h-4 w-4 text-blue-600" />
            Filters:
          </div>

          {/* Preset Window */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
              Period Preset
            </label>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-gray-500" />
              <select
                value={months}
                onChange={(e) => {
                  setMonths(Number(e.target.value));
                  setFromDate("");
                  setToDate("");
                }}
                className="bg-transparent text-xs font-semibold text-gray-800 outline-none"
              >
                <option value={1}>This Month</option>
                <option value={3}>Last 3 Months</option>
                <option value={6}>Last 6 Months</option>
                <option value={12}>Last 12 Months</option>
                <option value={0}>All Time</option>
              </select>
            </div>
          </div>

          {/* Exact From Date */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-800 outline-none focus:border-blue-500"
            />
          </div>

          {/* Exact To Date */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-800 outline-none focus:border-blue-500"
            />
          </div>

          {/* Team Filter */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
              Team
            </label>
            <select
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-semibold text-gray-800 outline-none focus:border-blue-500"
            >
              <option value="ALL">All Teams</option>
              {teamsList.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.teamName}
                </option>
              ))}
              <option value="UNASSIGNED">Direct / Unassigned</option>
            </select>
          </div>

          {/* Source Filter */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
              Data Source
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-semibold text-gray-800 outline-none focus:border-blue-500"
            >
              <option value="ALL">All (CRM Leads + Notion)</option>
              <option value="CRM">CRM Leads Only</option>
              <option value="NOTION">Notion Calling Sheets Only</option>
            </select>
          </div>

          {hasCustomFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
        </div>

        {execData?.appliedFilters && (
          <div className="mt-2.5 pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
            <span>
              Showing exact filtered data from{" "}
              <strong className="text-gray-800">
                {execData.appliedFilters.fromDate || "Beginning"}
              </strong>{" "}
              to{" "}
              <strong className="text-gray-800">
                {execData.appliedFilters.toDate || "Today"}
              </strong>{" "}
              • Source: <strong className="text-gray-800">{source}</strong>
              {teamId !== "ALL" && (
                <>
                  {" "}
                  • Team:{" "}
                  <strong className="text-gray-800">
                    {teamsList.find((t) => t.teamId === teamId)?.teamName || teamId}
                  </strong>
                </>
              )}
            </span>
            {execLoading && (
              <span className="inline-flex items-center gap-1 text-blue-600 font-semibold">
                <Loader2 className="h-3 w-3 animate-spin" /> Recalculating...
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Show global Agent Workload Insights only when viewing unfiltered All Teams */}
      {!hasCustomFilters && !dashboardLoading && agentWorkload && (
        <AgentAnalyticsInsights agentWorkload={agentWorkload} />
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: "Disbursed Volume",
            value: overview ? formatINR(overview.totalDisbursedAmount) : "₹0",
            badge: `${overview?.totalDisbursedCount ?? 0} Disbursed`,
            icon: Landmark,
            color: "text-blue-600",
            bg: "bg-blue-50",
          },
          {
            title: "Converted & Rate",
            value: `${overview?.conversionRate ?? 0}%`,
            badge: `${(overview?.totalConverted ?? 0).toLocaleString("en-IN")} Converted`,
            icon: Target,
            color: "text-emerald-600",
            bg: "bg-emerald-50",
          },
          {
            title: "Assigned & Processed",
            value: (overview?.totalAssigned ?? 0).toLocaleString("en-IN"),
            badge: `${(overview?.totalProcessed ?? 0).toLocaleString("en-IN")} Worked`,
            icon: Activity,
            color: "text-purple-600",
            bg: "bg-purple-50",
          },
          {
            title: "Active Agents",
            value: (overview?.activeAgents ?? 0).toLocaleString("en-IN"),
            badge: teamId !== "ALL" ? "Filtered Team" : execData?.scope === "HIERARCHY" ? "Team Scope" : "Company-Wide",
            icon: Users,
            color: "text-amber-600",
            bg: "bg-amber-50",
          },
        ].map((m, i) => (
          <div key={i} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${m.bg}`}>
                <m.icon className={`h-5 w-5 ${m.color}`} />
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                {m.badge}
              </span>
            </div>
            <p className="text-sm font-medium text-gray-500">{m.title}</p>
            <h3 className="mt-1 text-2xl font-extrabold text-gray-900">
              {isLoading ? "…" : m.value}
            </h3>
          </div>
        ))}
      </div>

      {/* Response Quality Summary Strip */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 px-4 py-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-medium text-emerald-700">Positive Responses</p>
              <p className="text-lg font-bold text-emerald-950">
                {overview.totalPositive.toLocaleString("en-IN")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/40 px-4 py-3">
            <XCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <div>
              <p className="text-xs font-medium text-rose-700">Negative Responses</p>
              <p className="text-lg font-bold text-rose-950">
                {overview.totalNegative.toLocaleString("en-IN")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/40 px-4 py-3">
            <Clock className="h-5 w-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-xs font-medium text-amber-700">Pending Pipeline</p>
              <p className="text-lg font-bold text-amber-950">
                {overview.totalPending.toLocaleString("en-IN")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <TrendingUp className="h-5 w-5 text-slate-600 shrink-0" />
            <div>
              <p className="text-xs font-medium text-slate-600">Rejected Cases</p>
              <p className="text-lg font-bold text-slate-900">
                {overview.totalRejected.toLocaleString("en-IN")}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Month-wise Data Flow */}
        <div className="lg:col-span-2 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-gray-900">Month-wise Data Flow</h3>
              <p className="text-xs text-gray-500">
                Monthly allocation, positive/negative responses &amp; conversions for active filters
              </p>
            </div>
            {execLoading && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
          </div>
          <div className="h-[310px] w-full">
            <Chart
              options={monthlyOptions}
              series={monthlySeries}
              type="area"
              height="100%"
              width="100%"
            />
          </div>
        </div>

        {/* Product Portfolio */}
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm flex flex-col">
          <h3 className="text-base font-bold text-gray-900 mb-1">Product Portfolio</h3>
          <p className="text-xs text-gray-500 mb-4">CRM lead distribution by loan product</p>
          <div className="flex-1 flex items-center justify-center min-h-[290px]">
            <Chart
              options={donutOptions}
              series={donutSeries}
              type="donut"
              height="310px"
              width="100%"
            />
          </div>
        </div>

        {/* Team-wise Movement Chart */}
        <div className="lg:col-span-3 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-gray-900">Team-wise Movement Comparison</h3>
              <p className="text-xs text-gray-500">
                Assigned vs Positive, Pending &amp; Converted volume across teams (filtered)
              </p>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <Chart
              options={teamBarOptions}
              series={teamBarSeries}
              type="bar"
              height="100%"
              width="100%"
            />
          </div>
        </div>
      </div>

      {/* Team-wise Movement Dashboard Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-6 py-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-gray-900">
              Team-wise Movement Dashboard
            </h3>
            <p className="text-xs text-gray-500">
              Exact filtered funnel breakdown from total assigned leads down to final disbursement
            </p>
          </div>
          <span className="text-xs font-semibold text-gray-500">
            {teamMovement.length} team{teamMovement.length === 1 ? "" : "s"} tracked
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
            <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-600">
              <tr>
                <th className="px-4 py-3">Team / Manager</th>
                <th className="px-3 py-3 text-right">Assigned</th>
                <th className="px-3 py-3 text-right">Processed</th>
                <th className="px-3 py-3 text-right text-emerald-700">Positive</th>
                <th className="px-3 py-3 text-right text-rose-700">Negative</th>
                <th className="px-3 py-3 text-right text-amber-700">Pending</th>
                <th className="px-3 py-3 text-right text-blue-700">Converted</th>
                <th className="px-3 py-3 text-right text-slate-700">Rejected</th>
                <th className="px-4 py-3 text-right text-indigo-700">Final Disbursed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {teamMovement.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-gray-500">
                    {execLoading ? "Loading team movement data..." : "No records match the selected filters."}
                  </td>
                </tr>
              ) : (
                teamMovement.map((t) => (
                  <tr key={t.teamId} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{t.teamName}</div>
                      <div className="text-[11px] text-gray-500">
                        Mgr: {t.managerName} • {t.membersCount} members
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-gray-900">
                      {t.assignedLeads.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-3 text-right text-gray-700">
                      {t.processedLeads.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-emerald-700">
                      {t.positiveResponses.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-rose-700">
                      {t.negativeResponses.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-amber-700">
                      {t.pendingLeads.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-blue-700">
                      {t.convertedLeads.toLocaleString("en-IN")}
                      <span className="ml-1 text-[10px] font-normal text-gray-500">
                        ({t.conversionRate}%)
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right text-gray-600">
                      {t.rejectedLeads.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-bold text-indigo-700">
                        {t.disbursedCount.toLocaleString("en-IN")}
                      </div>
                      {t.disbursedAmount > 0 && (
                        <div className="text-[10px] text-gray-500">
                          {formatINR(t.disbursedAmount)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
