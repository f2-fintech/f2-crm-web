"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Stack, Alert } from "@mui/material";
import Grid from "@mui/material/Grid";
import {
  ArrowLeft,
  Calendar,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
  Users,
} from "lucide-react";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import DashboardCards from "@/components/leads/cards/DashboardCards";
import LeadStatusChart from "@/components/dashboard/charts/LeadStatusChart";
import LeadSourceChart from "@/components/dashboard/charts/LeadSourceChart";
import MonthlyLeadChart from "@/components/dashboard/charts/MonthlyLeadChart";
import axios from "@/lib/axios";

export default function LeadAnalyticsPage() {
  const [months, setMonths] = useState<number>(12);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [teamId, setTeamId] = useState<string>("ALL");
  const [teamsList, setTeamsList] = useState<
    Array<{ teamId: string; teamName: string }>
  >([]);

  const [stats, setStats] =
    useState<React.ComponentProps<typeof DashboardCards>["stats"]>(undefined);
  const [statusData, setStatusData] = useState({
    new: 0,
    contacted: 0,
    followUp: 0,
    approved: 0,
    rejected: 0,
  });
  const [sourceData, setSourceData] = useState({
    website: 0,
    facebook: 0,
    google: 0,
    instagram: 0,
    manual: 0,
    dialer: 0,
  });
  const [monthlyData, setMonthlyData] = useState<number[]>(
    new Array(12).fill(0),
  );
  const [monthlyCategories, setMonthlyCategories] = useState<string[] | undefined>(
    undefined,
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const execParams = new URLSearchParams();
      execParams.set("months", String(months));
      execParams.set("source", "CRM");
      if (fromDate) execParams.set("fromDate", fromDate);
      if (toDate) execParams.set("toDate", toDate);
      if (teamId && teamId !== "ALL") execParams.set("teamId", teamId);

      const execRes = await axios.get(
        `/dashboard/executive-analytics?${execParams.toString()}`,
        { timeout: 120000 },
      );

      if (execRes.data?.data) {
        const payload = execRes.data.data;
        if (Array.isArray(payload.teamsList)) {
          setTeamsList(payload.teamsList);
        }
        const lb = payload.leadBreakdown;
        if (lb?.kpiCards) {
          setStats({
            overview: lb.kpiCards,
          });
        } else if (payload.overview) {
          setStats({
            overview: {
              totalLeads: payload.overview.totalAssigned ?? 0,
              approvedLeads: lb?.statusCounts?.approved ?? 0,
              rejectedLeads: lb?.statusCounts?.rejected ?? 0,
              disbursedLeads: payload.overview.totalDisbursedCount ?? 0,
              followUpLeads: lb?.statusCounts?.followUp ?? 0,
              dialerLeads: lb?.sourceCounts?.dialer ?? 0,
              notionLeads: 0,
            },
          });
        }
        if (lb?.statusCounts) {
          setStatusData({
            new: lb.statusCounts.new ?? 0,
            contacted: lb.statusCounts.contacted ?? 0,
            followUp: lb.statusCounts.followUp ?? 0,
            approved: lb.statusCounts.approved ?? 0,
            rejected: lb.statusCounts.rejected ?? 0,
          });
        }
        if (lb?.sourceCounts) {
          setSourceData({
            website: lb.sourceCounts.website ?? 0,
            facebook: lb.sourceCounts.facebook ?? 0,
            google: lb.sourceCounts.google ?? 0,
            instagram: lb.sourceCounts.instagram ?? 0,
            manual: lb.sourceCounts.manual ?? 0,
            dialer: lb.sourceCounts.dialer ?? 0,
          });
        }
        if (Array.isArray(lb?.monthlyLeadSeries) && lb.monthlyLeadSeries.length > 0) {
          setMonthlyCategories(
            lb.monthlyLeadSeries.map((m: { label: string }) => m.label),
          );
          setMonthlyData(
            lb.monthlyLeadSeries.map((m: { count: number }) => m.count ?? 0),
          );
        } else if (Array.isArray(lb?.monthlyLeadCounts)) {
          setMonthlyCategories(undefined);
          setMonthlyData(lb.monthlyLeadCounts);
        }
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load lead analytics",
      );
    } finally {
      setLoading(false);
    }
  }, [months, fromDate, toDate, teamId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const hasFilters =
    Boolean(fromDate) || Boolean(toDate) || teamId !== "ALL" || months !== 12;

  return (
    <div className="space-y-5 pb-8">
      {/* Header + Clear Navigation between /leads, /leads/analytics, and /analytics */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <PageBreadcrumb pageTitle="CRM Lead Funnel & Source Analytics" />
          <p className="mt-1 text-sm text-gray-500">
            Status pipeline, lead acquisition channels &amp; monthly CRM lead trend.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Executive &amp; Team Analytics
          </Link>
          <Link
            href="/leads"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <Users className="h-3.5 w-3.5" /> Leads Table / Kanban
          </Link>
          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-gray-700 mr-1 pb-2">
          <Filter className="h-4 w-4 text-indigo-600" />
          Lead Filters:
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
            Period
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

        <div>
          <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-800 outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-800 outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase text-gray-500 mb-1">
            Team
          </label>
          <select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-semibold text-gray-800 outline-none focus:border-indigo-500"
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

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setMonths(12);
              setFromDate("");
              setToDate("");
              setTeamId("ALL");
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        )}

        {loading && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 pb-1.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Syncing...
          </span>
        )}
      </div>

      <Stack spacing={3}>
        {error && <Alert severity="error">{error}</Alert>}

        <DashboardCards stats={stats} />

        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <LeadStatusChart data={statusData} />
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <LeadSourceChart data={sourceData} />
          </Grid>

          <Grid size={{ xs: 12 }}>
            <MonthlyLeadChart data={monthlyData} categories={monthlyCategories} />
          </Grid>
        </Grid>
      </Stack>
    </div>
  );
}
