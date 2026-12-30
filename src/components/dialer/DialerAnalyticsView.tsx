"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  BarChart3,
  Clock,
  TrendingUp,
  TrendingDown,
  PhoneCall,
  Users,
} from "lucide-react";
import {
  AgentLeaderboardItem,
  CallLogItem,
  TeamMember,
} from "@/services/dialerService";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface DialerAnalyticsViewProps {
  logs: CallLogItem[];
  allLogs?: CallLogItem[];
  leaderboard: AgentLeaderboardItem[];
  teamMembers: TeamMember[];
  currentLimit?: number;
  loading?: boolean;
  onIncreaseLimit?: (nextLimit: number) => void;
}

function parseDurationSec(raw?: string | null): number {
  if (!raw) return 0;
  const str = String(raw).trim();
  if (!str || str === "0" || str === "00:00:00" || str === "--") return 0;
  if (str.includes(":")) {
    const parts = str.split(":").map((p) => Number(p.trim()));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
  }
  const n = Number(str);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function to24Hour(hour: number, ampm?: string): number {
  if (!ampm) return hour;
  const upper = ampm.toUpperCase();
  if (upper === "PM" && hour < 12) return hour + 12;
  if (upper === "AM" && hour === 12) return 0;
  return hour;
}

function parseCallDateTime(
  raw?: string | null,
  fallbackRaw?: string | null,
): Date | null {
  const candidates = [raw, fallbackRaw];
  for (const cand of candidates) {
    if (!cand) continue;
    const str = String(cand).trim();
    if (!str || str === "--" || str === "0000-00-00 00:00:00") continue;

    // 1. DD-MM-YYYY or DD/MM/YYYY with optional seconds & AM/PM
    const dmy = str.match(
      /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?$/i,
    );
    if (dmy) {
      const [, dd, mm, yyyy, hhRaw, mi, ss = "00", ampm] = dmy;
      const hh = String(to24Hour(Number(hhRaw), ampm)).padStart(2, "0");
      const d = new Date(
        `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}T${hh}:${mi.padStart(2, "0")}:${ss.padStart(2, "0")}`,
      );
      if (!Number.isNaN(d.getTime())) return d;
    }

    // 2. YYYY-MM-DD or YYYY/MM/DD with optional seconds & AM/PM
    const ymd = str.match(
      /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?$/i,
    );
    if (ymd) {
      const [, yyyy, mm, dd, hhRaw, mi, ss = "00", ampm] = ymd;
      const hh = String(to24Hour(Number(hhRaw), ampm)).padStart(2, "0");
      const d = new Date(
        `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}T${hh}:${mi.padStart(2, "0")}:${ss.padStart(2, "0")}`,
      );
      if (!Number.isNaN(d.getTime())) return d;
    }

    // 3. Time-only string (e.g. "09:15:30" or "1:15 PM")
    const timeOnly = str.match(
      /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?$/i,
    );
    if (timeOnly) {
      const [, hhRaw, mi, ss = "00", ampm] = timeOnly;
      const d = new Date();
      d.setHours(to24Hour(Number(hhRaw), ampm), Number(mi), Number(ss), 0);
      if (!Number.isNaN(d.getTime())) return d;
    }

    // 4. Native parse fallback (don't inject 'T' if AM/PM or timezone present)
    const direct = new Date(str);
    if (!Number.isNaN(direct.getTime())) return direct;
  }
  return null;
}

function formatHourSlot(hr: number): string {
  const period = hr >= 12 ? "PM" : "AM";
  const h12 = hr % 12 === 0 ? 12 : hr % 12;
  return `${h12}:00 ${period}`;
}

function formatHMS(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((v) => String(v).padStart(2, "0")).join(":");
}

export default function DialerAnalyticsView({
  logs,
  allLogs,
  leaderboard,
  teamMembers,
  currentLimit = 1000,
  loading = false,
  onIncreaseLimit,
}: DialerAnalyticsViewProps) {
  const [granularity, setGranularity] = useState<"hourly" | "daily" | "monthly">(
    "hourly",
  );
  const [includeSystemDispose, setIncludeSystemDispose] = useState<boolean>(true);

  const sourceLogs = useMemo(() => {
    if (includeSystemDispose && allLogs && allLogs.length > 0) {
      return allLogs;
    }
    return logs;
  }, [includeSystemDispose, allLogs, logs]);

  const analytics = useMemo(() => {
    const hourBuckets = Array.from({ length: 24 }, (_, hr) => ({
      hour: hr,
      label: formatHourSlot(hr),
      total: 0,
      connected: 0,
      missed: 0,
      talkSec: 0,
    }));

    const dailyMap = new Map<
      string,
      { label: string; total: number; connected: number; missed: number; talkSec: number }
    >();
    const monthlyMap = new Map<
      string,
      { label: string; total: number; connected: number; missed: number; talkSec: number }
    >();
    const campaignMap = new Map<
      string,
      { name: string; total: number; connected: number; missed: number; talkSec: number }
    >();

    let totalCalls = 0;
    let totalConnected = 0;
    let totalMissed = 0;
    let totalTalkSec = 0;
    let parsedTimestamps = 0;
    let minTs: number | null = null;
    let maxTs: number | null = null;

    for (const log of sourceLogs) {
      totalCalls += 1;
      const durStr = log.call_duration || log.crm_duration || "00:00:00";
      const secs = parseDurationSec(durStr);
      const isConnected =
        secs > 0 ||
        (durStr !== "00:00:00" && durStr !== "0" && Boolean(durStr.trim()));

      if (isConnected) {
        totalConnected += 1;
        totalTalkSec += secs;
      } else {
        totalMissed += 1;
      }

      const dt = parseCallDateTime(log.start_time, log.end_time);
      if (dt) {
        parsedTimestamps += 1;
        const ts = dt.getTime();
        if (minTs === null || ts < minTs) minTs = ts;
        if (maxTs === null || ts > maxTs) maxTs = ts;
        const hr = dt.getHours();
        const hb = hourBuckets[hr];
        hb.total += 1;
        if (isConnected) {
          hb.connected += 1;
          hb.talkSec += secs;
        } else {
          hb.missed += 1;
        }

        const dayKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
          2,
          "0",
        )}-${String(dt.getDate()).padStart(2, "0")}`;
        const dayEntry = dailyMap.get(dayKey) || {
          label: dayKey,
          total: 0,
          connected: 0,
          missed: 0,
          talkSec: 0,
        };
        dayEntry.total += 1;
        if (isConnected) {
          dayEntry.connected += 1;
          dayEntry.talkSec += secs;
        } else {
          dayEntry.missed += 1;
        }
        dailyMap.set(dayKey, dayEntry);

        const monthKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
          2,
          "0",
        )}`;
        const monthLabel = dt.toLocaleDateString("en-IN", {
          month: "short",
          year: "numeric",
        });
        const monthEntry = monthlyMap.get(monthKey) || {
          label: monthLabel,
          total: 0,
          connected: 0,
          missed: 0,
          talkSec: 0,
        };
        monthEntry.total += 1;
        if (isConnected) {
          monthEntry.connected += 1;
          monthEntry.talkSec += secs;
        } else {
          monthEntry.missed += 1;
        }
        monthlyMap.set(monthKey, monthEntry);
      }

      const camp = (log.campaign_name || "Default Campaign").trim() || "Default Campaign";
      const campEntry = campaignMap.get(camp) || {
        name: camp,
        total: 0,
        connected: 0,
        missed: 0,
        talkSec: 0,
      };
      campEntry.total += 1;
      if (isConnected) {
        campEntry.connected += 1;
        campEntry.talkSec += secs;
      } else {
        campEntry.missed += 1;
      }
      campaignMap.set(camp, campEntry);
    }

    const activeHours = hourBuckets.filter((h) => h.total > 0);
    const peakHour =
      activeHours.length > 0
        ? [...activeHours].sort(
            (a, b) => b.total - a.total || b.connected - a.connected,
          )[0]
        : null;
    const lowestHour =
      activeHours.length > 0
        ? [...activeHours].sort(
            (a, b) => a.total - b.total || a.connected - b.connected,
          )[0]
        : null;

    // Show working hours window (min active hour .. max active hour, at least 09:00-20:00)
    const minActive = activeHours.length > 0 ? Math.min(...activeHours.map((h) => h.hour)) : 9;
    const maxActive = activeHours.length > 0 ? Math.max(...activeHours.map((h) => h.hour)) : 20;
    const startHr = Math.min(9, minActive);
    const endHr = Math.max(20, maxActive);
    const visibleHours = hourBuckets.slice(startHr, endHr + 1);

    const dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
    const monthlySeries = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
    const campaigns = Array.from(campaignMap.values()).sort(
      (a, b) => b.total - a.total,
    );

    const roleGroupMap = new Map<
      string,
      { role: string; agents: number; offered: number; connected: number; missed: number; talkSec: number }
    >();
    for (const tm of teamMembers) {
      const r = (tm.role || "AGENT").toUpperCase();
      const lb = leaderboard.find(
        (l) =>
          l.name.toLowerCase() === tm.name.toLowerCase() ||
          (tm.dialerExtension && l.code === tm.dialerExtension),
      );
      const entry = roleGroupMap.get(r) || {
        role: r,
        agents: 0,
        offered: 0,
        connected: 0,
        missed: 0,
        talkSec: 0,
      };
      entry.agents += 1;
      if (lb) {
        entry.offered += lb.totalCalls;
        entry.connected += lb.answeredCalls;
        entry.missed += lb.unansweredCalls;
        entry.talkSec += lb.talkTimeSeconds;
      }
      roleGroupMap.set(r, entry);
    }

    return {
      totalCalls,
      totalConnected,
      totalMissed,
      totalTalkSec,
      parsedTimestamps,
      minTs,
      maxTs,
      activeHoursCount: activeHours.length,
      connectRate: totalCalls > 0 ? Math.round((totalConnected / totalCalls) * 100) : 0,
      avgTalkSec: totalConnected > 0 ? Math.round(totalTalkSec / totalConnected) : 0,
      peakHour,
      lowestHour,
      visibleHours,
      dailySeries,
      monthlySeries,
      campaigns,
      roleGroups: Array.from(roleGroupMap.values()),
    };
  }, [sourceLogs, leaderboard, teamMembers]);

  const activeData =
    granularity === "hourly"
      ? analytics.visibleHours
      : granularity === "daily"
        ? analytics.dailySeries
        : analytics.monthlySeries;

  const mainChartOptions = {
    chart: {
      type: "bar" as const,
      stacked: false,
      toolbar: { show: false },
      fontFamily: "inherit",
    },
    colors: ["#10b981", "#f43f5e"],
    plotOptions: {
      bar: {
        borderRadius: 5,
        columnWidth: "56%",
      },
    },
    dataLabels: { enabled: false },
    xaxis: {
      categories: activeData.map((d) => d.label),
      labels: { style: { colors: "#64748b", fontSize: "11px" } },
    },
    yaxis: {
      labels: { style: { colors: "#64748b", fontSize: "11px" } },
    },
    grid: { borderColor: "#f1f5f9", strokeDashArray: 4 },
    tooltip: { shared: true, intersect: false },
    legend: { position: "top" as const },
  };

  const mainChartSeries = [
    { name: "Connected Calls", data: activeData.map((d) => d.connected) },
    { name: "Missed / Unanswered", data: activeData.map((d) => d.missed) },
  ];

  const topAgents = leaderboard.slice(0, 10);
  const agentChartOptions = {
    chart: { type: "bar" as const, toolbar: { show: false }, fontFamily: "inherit" },
    colors: ["#4f46e5", "#cbd5e1"],
    plotOptions: { bar: { borderRadius: 4, columnWidth: "52%" } },
    dataLabels: { enabled: false },
    xaxis: {
      categories: topAgents.map((a) => a.name.split(" ")[0] || a.name),
      labels: { style: { colors: "#64748b", fontSize: "11px" } },
    },
    yaxis: { labels: { style: { colors: "#64748b", fontSize: "11px" } } },
    grid: { borderColor: "#f1f5f9", strokeDashArray: 4 },
    tooltip: { shared: true, intersect: false },
    legend: { position: "top" as const },
  };
  const agentChartSeries = [
    { name: "Connected", data: topAgents.map((a) => a.answeredCalls) },
    { name: "Unanswered", data: topAgents.map((a) => a.unansweredCalls) },
  ];

  return (
    <div className="space-y-5">
      {/* Top KPI Row: Peak Hour, Lowest Hour, Connect Rate, Avg Talk */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
            <TrendingUp size={20} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Peak Calling Hour
            </span>
            <p className="text-lg font-extrabold text-slate-900">
              {analytics.peakHour ? analytics.peakHour.label : "--"}
            </p>
            <p className="text-[11px] font-semibold text-emerald-700">
              {analytics.peakHour
                ? `${analytics.peakHour.total} calls (${analytics.peakHour.connected} connected)`
                : "No calls in range"}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-amber-50 text-amber-600 shrink-0">
            <TrendingDown size={20} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Lowest Active Hour
            </span>
            <p className="text-lg font-extrabold text-slate-900">
              {analytics.lowestHour ? analytics.lowestHour.label : "--"}
            </p>
            <p className="text-[11px] font-semibold text-amber-700">
              {analytics.lowestHour
                ? `${analytics.lowestHour.total} calls (${analytics.lowestHour.connected} connected)`
                : "No calls in range"}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200/80 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
            <PhoneCall size={20} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Connect Rate
            </span>
            <p className="text-lg font-extrabold text-slate-900">
              {analytics.connectRate}%
            </p>
            <p className="text-[11px] font-semibold text-slate-600">
              {analytics.totalConnected.toLocaleString()} connected / {analytics.totalMissed.toLocaleString()} missed
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-purple-200/80 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-purple-50 text-purple-600 shrink-0">
            <Clock size={20} />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Avg Connected Duration
            </span>
            <p className="text-lg font-extrabold text-slate-900">
              {formatHMS(analytics.avgTalkSec)}
            </p>
            <p className="text-[11px] font-semibold text-purple-700">
              Total Talk: {formatHMS(analytics.totalTalkSec)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Call Trend Graph: Hour-wise / Daily / Monthly */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart3 size={17} className="text-indigo-600" />
              Dialer Volume &amp; Connection Trend ({granularity.toUpperCase()})
            </h3>
            <p className="text-[11px] text-slate-500">
              Switch granularity to inspect hour-by-hour peaks, day-to-day flow, or month-wise calling volume (expand From/To date range above for multi-day or monthly trends).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allLogs && allLogs.length > logs.length && (
              <button
                type="button"
                onClick={() => setIncludeSystemDispose((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  includeSystemDispose
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                {includeSystemDispose
                  ? `Showing All ${allLogs.length.toLocaleString()} Calls`
                  : `Showing ${logs.length.toLocaleString()} Filtered Calls`}
              </button>
            )}
            <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
              {(
                [
                  { key: "hourly", label: "Hour-wise" },
                  { key: "daily", label: "Daily" },
                  { key: "monthly", label: "Monthly" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setGranularity(opt.key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    granularity === opt.key
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Time window coverage & limit notice */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-[11px] text-slate-600">
          <div>
            <span className="font-semibold text-slate-800">Loaded Time Window:</span>{" "}
            {analytics.minTs && analytics.maxTs
              ? `${new Date(analytics.minTs).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })} – ${new Date(analytics.maxTs).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`
              : "No timestamped calls"}{" "}
            <span className="text-slate-400">
              ({analytics.parsedTimestamps.toLocaleString()} calls across{" "}
              {analytics.activeHoursCount} active hour{analytics.activeHoursCount === 1 ? "" : "s"}, limit {currentLimit.toLocaleString()})
            </span>
          </div>
          {onIncreaseLimit &&
            (sourceLogs.length >= currentLimit * 0.9 || analytics.activeHoursCount <= 1) &&
            currentLimit < 10000 && (
              <button
                type="button"
                disabled={loading}
                onClick={() => onIncreaseLimit(currentLimit < 5000 ? 5000 : 10000)}
                className="rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {loading
                  ? "Loading..."
                  : `Load More Calls (Up to ${currentLimit < 5000 ? "5,000" : "10,000"})`}
              </button>
            )}
        </div>

        {activeData.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No call timestamps available in the current filter selection.
          </div>
        ) : (
          <Chart
            options={mainChartOptions}
            series={mainChartSeries}
            type="bar"
            width="100%"
            height={320}
          />
        )}
      </div>

      {/* Bottom Grid: Agent Performance Chart + Campaign/Team Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Users size={16} className="text-indigo-600" />
            Agent-wise Calling Breakdown (Top 10)
          </h3>
          {topAgents.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">
              No agent data available.
            </p>
          ) : (
            <Chart
              options={agentChartOptions}
              series={agentChartSeries}
              type="bar"
              width="100%"
              height={280}
            />
          )}
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 size={16} className="text-emerald-600" />
            Campaign &amp; Team Performance Summary
          </h3>
          <div className="overflow-x-auto max-h-[280px] overflow-y-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Campaign / Team</th>
                  <th className="py-2.5 px-3 text-center">Offered</th>
                  <th className="py-2.5 px-3 text-center">Connected</th>
                  <th className="py-2.5 px-3 text-center">Missed</th>
                  <th className="py-2.5 px-3 text-center">Rate</th>
                  <th className="py-2.5 px-3 text-right">Talk Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.campaigns.map((c) => {
                  const rate = c.total > 0 ? Math.round((c.connected / c.total) * 100) : 0;
                  return (
                    <tr key={c.name} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-bold text-slate-800">{c.name}</td>
                      <td className="py-2.5 px-3 text-center font-mono">{c.total}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-emerald-700">
                        {c.connected}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-rose-600">
                        {c.missed}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{rate}%</td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                        {formatHMS(c.talkSec)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
