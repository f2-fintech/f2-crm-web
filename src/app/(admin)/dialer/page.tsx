"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Search,
  Filter,
  RotateCcw,
  Calendar,
  Users,
  Clock,
  Download,
  Play,
  Pause,
  Volume2,
  Copy,
  Check,
  Building,
  MapPin,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Radio,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Trophy,
  MessageSquare,
  Timer,
  Award,
  FileText,
  Printer,
  Sparkles,
  UserCheck,
  Zap,
  BarChart3,
} from "lucide-react";
import {
  dialerService,
  CallLogItem,
  CallLogsResponse,
  TeamMember,
  AgentLeaderboardItem,
  PerformanceSheetRow,
} from "@/services/dialerService";
import {
  aiSummaryService,
  CallInsightSummaryBadge,
} from "@/services/aiSummaryService";
import CallIntelligenceDrawer, {
  DrawerTab,
} from "@/components/dialer/CallIntelligenceDrawer";
import PowerDialerWorkspace, {
  PowerDialInitialTarget,
} from "@/components/dialer/PowerDialerWorkspace";
import DialerAnalyticsView from "@/components/dialer/DialerAnalyticsView";
import { useAuth } from "@/hooks/useAuth";

function parseDurationSecondsClient(raw?: string | null): number {
  if (!raw) return 0;
  const str = String(raw).trim();
  if (!str || str === "0" || str === "00:00:00" || str === "--") return 0;
  if (str.includes(":")) {
    const parts = str.split(":").map((p) => Number(p.trim()));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
  }
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

function formatDurationHMSClient(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, "0")).join(":");
}

export default function DialerPage() {
  const { user, role, isSuperAdmin, isAdmin, isSubAdmin, isLoading: isAuthLoading } = useAuth();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const isAllowedAdmin = isAdmin || isSuperAdmin || isSubAdmin;

  const [logs, setLogs] = useState<CallLogItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [backendLeaderboard, setBackendLeaderboard] = useState<AgentLeaderboardItem[]>([]);
  const [backendPerfSheet, setBackendPerfSheet] = useState<PerformanceSheetRow[]>([]);
  const [stats, setStats] = useState<{
    totalCalls: number;
    answeredCalls: number;
    unansweredCalls: number;
    uniqueAgents: number;
    totalTalkTimeSeconds?: number;
    totalTalkTimeFormatted?: string;
    connectRate?: number;
    highestConnectedAgent?: AgentLeaderboardItem | null;
    highestTalkTimeAgent?: AgentLeaderboardItem | null;
    topPerformer?: AgentLeaderboardItem | null;
  }>({
    totalCalls: 0,
    answeredCalls: 0,
    unansweredCalls: 0,
    uniqueAgents: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live auto-refresh & simplified workspace view tabs
  const [liveAutoRefresh, setLiveAutoRefresh] = useState<boolean>(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const [activeView, setActiveView] = useState<"logs" | "ranking" | "remarks" | "performance" | "analytics" | "power">("logs");
  const [powerInitialTarget, setPowerInitialTarget] = useState<PowerDialInitialTarget | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "power") {
      setActiveView("power");
      const ph = params.get("phone");
      if (ph) {
        setPowerInitialTarget({
          phone: ph,
          customerName: params.get("name") || undefined,
          leadMongoId: params.get("leadId") || undefined,
        });
      }
    }
  }, []);
  const [rankingSortBy, setRankingSortBy] = useState<"score" | "connected" | "talktime">("score");
  const [expandedRemarkAgent, setExpandedRemarkAgent] = useState<string | null>(null);
  const [perfAgentSearch, setPerfAgentSearch] = useState<string>("");
  const [lowTalkThresholdMin, setLowTalkThresholdMin] = useState<number>(70);

  // Filters
  const todayStr = useMemo(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }, []);

  const [fromDate, setFromDate] = useState<string>(todayStr);
  const [toDate, setToDate] = useState<string>(todayStr);
  const [searchPhone, setSearchPhone] = useState<string>("");
  const [selectedAgent, setSelectedAgent] = useState<string>("");
  const [selectedCallType, setSelectedCallType] = useState<string>("");
  const [hideSystemDispose, setHideSystemDispose] = useState<boolean>(true);
  const [limit, setLimit] = useState<number>(1000);

  // When switching to Analytics tab with a capped 1,000-row fetch, auto-expand limit to capture full-day hours
  useEffect(() => {
    if (activeView === "analytics" && limit < 5000 && logs.length >= limit) {
      setLimit(5000);
    }
  }, [activeView, limit, logs.length]);

  // Client-side pagination state
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  // Audio player state
  const [activeAudioLog, setActiveAudioLog] = useState<CallLogItem | null>(null);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioRequestIdRef = useRef<number>(0);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  // Salesmax Phase 1: AI Call Intelligence & Caller 360 Drawer State
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("ai");
  const [drawerLog, setDrawerLog] = useState<CallLogItem | null>(null);
  const [drawerPhone, setDrawerPhone] = useState<string>("");
  const [insightsMap, setInsightsMap] = useState<Record<string, CallInsightSummaryBadge>>({});

  const openAiDrawer = useCallback(
    (log: CallLogItem | null, phoneOverride?: string, tab: DrawerTab = "ai") => {
      setDrawerLog(log);
      setDrawerPhone(
        phoneOverride || log?.dialed_phone_no || log?.phone || "",
      );
      setDrawerTab(tab);
      setDrawerOpen(true);
    },
    [],
  );

  const handleInsightSaved = useCallback(
    (logId: string, badge: CallInsightSummaryBadge) => {
      setInsightsMap((prev) => ({ ...prev, [logId]: badge }));
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (audioBlobUrl) {
        URL.revokeObjectURL(audioBlobUrl);
      }
    };
  }, [audioBlobUrl]);

  const closeAudioPlayer = () => {
    audioRequestIdRef.current += 1;
    if (audioRef.current) audioRef.current.pause();
    setActiveAudioLog(null);
    setAudioBlobUrl(null);
    setAudioLoading(false);
    setAudioError(null);
    setIsPlaying(false);
  };

  const handlePlayAudio = async (log: CallLogItem) => {
    if (!log.Recording_Path) return;

    if (activeAudioLog?.log_id === log.log_id && !audioError) {
      if (audioLoading) return;
      if (audioRef.current && audioBlobUrl) {
        if (isPlaying) {
          audioRef.current.pause();
          setIsPlaying(false);
        } else {
          audioRef.current.play().then(() => setIsPlaying(true)).catch(() => { });
        }
        return;
      }
    }

    const requestId = ++audioRequestIdRef.current;
    if (audioRef.current) audioRef.current.pause();
    setActiveAudioLog(log);
    setAudioBlobUrl(null);
    setAudioError(null);
    setAudioLoading(true);
    setIsPlaying(false);

    try {
      const blob = await dialerService.fetchRecordingBlob(log.Recording_Path);
      if (audioRequestIdRef.current !== requestId) return;

      const objectUrl = URL.createObjectURL(blob);
      setAudioBlobUrl(objectUrl);
      setAudioLoading(false);

      setTimeout(() => {
        if (audioRequestIdRef.current !== requestId) return;
        if (audioRef.current) {
          audioRef.current.playbackRate = playbackRate;
          audioRef.current.play().then(() => setIsPlaying(true)).catch(() => { });
        }
      }, 50);
    } catch (err: unknown) {
      if (audioRequestIdRef.current !== requestId) return;
      setAudioLoading(false);
      const errObj = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      setAudioError(
        errObj?.response?.data?.message ||
        errObj?.message ||
        "Unable to load call recording"
      );
    }
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackRate(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  };

  // Fetch call logs (supports silent background polling when liveAutoRefresh is active)
  const fetchCallLogs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const from = `${fromDate} 00:00:00`;
      const to = `${toDate} 23:59:59`;

      const res: CallLogsResponse = await dialerService.getCallLogs({
        from_date: from,
        from_date_to: to,
        phone_number: searchPhone.trim() || undefined,
        agent: selectedAgent.trim() || undefined,
        limit,
      });

      if (res && res.data) {
        setLogs(res.data);
        if (res.stats) {
          setStats(res.stats);
        }
        if (res.teamMembers) {
          setTeamMembers(res.teamMembers);
        }
        if (Array.isArray(res.leaderboard)) {
          setBackendLeaderboard(res.leaderboard);
        } else {
          setBackendLeaderboard([]);
        }
        if (Array.isArray(res.performanceSheet)) {
          setBackendPerfSheet(res.performanceSheet);
        } else {
          setBackendPerfSheet([]);
        }
        setLastSyncedAt(
          new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      } else {
        setLogs([]);
        setBackendLeaderboard([]);
        setBackendPerfSheet([]);
      }
    } catch (err: any) {
      if (!silent) {
        setError(
          err.response?.data?.message ||
          err.message ||
          "Failed to connect to dialer server"
        );
        setLogs([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [fromDate, toDate, searchPhone, selectedAgent, limit]);

  useEffect(() => {
    if (isAllowedAdmin) {
      fetchCallLogs(false);
    }
  }, [fetchCallLogs, isAllowedAdmin]);

  useEffect(() => {
    if (!liveAutoRefresh || !isAllowedAdmin) return;
    const interval = setInterval(() => {
      fetchCallLogs(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [liveAutoRefresh, fetchCallLogs, isAllowedAdmin]);

  // Unique agents combining all team members + agents in logs
  const uniqueAgents = useMemo(() => {
    const map = new Map<
      string,
      { code: string; name: string; callCount: number; role?: string }
    >();

    // 1. Add all known team members from Manager/TL team roster
    teamMembers.forEach((member) => {
      const name = (member.name || "").trim();
      const code = (member.dialerExtension || "").trim();
      const key = (name || code).toLowerCase();
      if (key) {
        map.set(key, { code, name, callCount: 0, role: member.role });
      }
    });

    // 2. Count calls from logs for team members (or discover agents for unrestricted admin)
    logs.forEach((log) => {
      const code = (log.agent_name || log.extension_no || "").trim();
      const name = (log.employee_code || "").trim();
      const nameKey = name.toLowerCase();
      const codeKey = code.toLowerCase();

      let matched = false;
      for (const [, item] of map.entries()) {
        const itemCode = (item.code || "").toLowerCase();
        const itemName = (item.name || "").toLowerCase();

        if (
          (code && itemCode && itemCode === codeKey) ||
          (name &&
            itemName &&
            (itemName === nameKey ||
              itemName.includes(nameKey) ||
              nameKey.includes(itemName)))
        ) {
          item.callCount += 1;
          if (!item.code && code) item.code = code;
          matched = true;
          break;
        }
      }

      // Only for unrestricted admin (teamMembers is empty), discover outside agents
      if (!matched && teamMembers.length === 0) {
        const key = (name || code).toLowerCase();
        if (key) {
          if (!map.has(key)) {
            map.set(key, { code, name: name || `Agent ${code}`, callCount: 1 });
          } else {
            map.get(key)!.callCount += 1;
          }
        }
      }
    });

    return Array.from(map.values())
      .map((ag) => {
        let label = ag.name;
        if (ag.code) {
          label += ` (${ag.code})`;
        }
        if (ag.callCount > 0) {
          label += ` — ${ag.callCount} calls`;
        } else {
          label += ` — 0 calls`;
        }
        return {
          id: ag.code || ag.name,
          code: ag.code,
          name: ag.name,
          role: ag.role,
          label,
          callCount: ag.callCount,
        };
      })
      .sort((a, b) => b.callCount - a.callCount || a.name.localeCompare(b.name));
  }, [logs, teamMembers]);

  const isSystemDisposeCall = useCallback((log: CallLogItem): boolean => {
    const callType = String(log.CallType || "").trim().toLowerCase();
    const disp = String(log.disposition || "").trim().toLowerCase();
    return (
      callType === "system dispose" ||
      callType === "system disposition" ||
      disp === "system dispose" ||
      disp === "system disposition"
    );
  }, []);

  const systemDisposeCount = useMemo(
    () => logs.filter((log) => isSystemDisposeCall(log)).length,
    [logs, isSystemDisposeCall],
  );

  // Unique call types
  const uniqueCallTypes = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((log) => {
      if (hideSystemDispose && isSystemDisposeCall(log)) {
        return;
      }
      if (log.CallType && log.CallType.trim()) {
        set.add(log.CallType.trim());
      }
    });
    return Array.from(set).sort();
  }, [logs, hideSystemDispose, isSystemDisposeCall]);

  const agentScopedLogs = useMemo(() => {
    return logs.filter((log) => {
      if (selectedCallType && log.CallType !== selectedCallType) return false;
      if (selectedAgent) {
        const code = (log.agent_name || log.extension_no || "").trim();
        const name = (log.employee_code || "").trim().toLowerCase();
        const target = selectedAgent.toLowerCase();
        const matchCode = code && code === selectedAgent;
        const matchName = name && name === target;
        if (!matchCode && !matchName) return false;
      }
      return true;
    });
  }, [logs, selectedCallType, selectedAgent]);

  // Client-side search and filters
  const filteredLogs = useMemo(() => {
    return agentScopedLogs.filter((log) => {
      if (hideSystemDispose && isSystemDisposeCall(log)) {
        return false;
      }
      return true;
    });
  }, [agentScopedLogs, hideSystemDispose, isSystemDisposeCall]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [fromDate, toDate, searchPhone, selectedAgent, selectedCallType, hideSystemDispose, limit]);

  // Computed Agent Performance Leaderboard & Remarks Summary (uses backend leaderboard or computes cleanly from logs)
  const performanceSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        code: string;
        totalCalls: number;
        answeredCalls: number;
        unansweredCalls: number;
        talkTimeSeconds: number;
        remarksCount: number;
        remarkItems: Array<{
          logId: string;
          phone: string;
          customerName: string;
          disposition: string;
          subDisposition: string;
          remark: string;
          duration: string;
          startTime: string;
          recordingPath?: string | null;
          rawLog: CallLogItem;
        }>;
      }
    >();

    let totalTalkSeconds = 0;

    logs.forEach((log) => {
      const code = (log.agent_name || log.extension_no || "").trim();
      const name = (log.employee_code || "").trim() || (code ? `Agent ${code}` : "Unknown Agent");
      const key = (name || code).toLowerCase();
      if (!key) return;

      const durationStr = log.call_duration || log.crm_duration || "00:00:00";
      const secs = parseDurationSecondsClient(durationStr);
      const isConnected =
        secs > 0 || (durationStr !== "00:00:00" && durationStr !== "0" && Boolean(durationStr.trim()));
      if (isConnected) totalTalkSeconds += secs;

      const remarkText = (log.Remark || log.feedback || "").trim();
      const disp = (log.disposition || "").trim();
      const subDisp = (log.sub_disposition || "").trim();
      const hasRemark =
        (remarkText && remarkText !== "--") ||
        (disp && disp !== "--") ||
        (subDisp && subDisp !== "--");

      let item = map.get(key);
      if (!item) {
        item = {
          id: code || name,
          name,
          code,
          totalCalls: 0,
          answeredCalls: 0,
          unansweredCalls: 0,
          talkTimeSeconds: 0,
          remarksCount: 0,
          remarkItems: [],
        };
        map.set(key, item);
      }
      if (!item.code && code) item.code = code;
      item.totalCalls += 1;
      if (isConnected) {
        item.answeredCalls += 1;
        item.talkTimeSeconds += secs;
      } else {
        item.unansweredCalls += 1;
      }

      if (hasRemark) {
        item.remarksCount += 1;
        item.remarkItems.push({
          logId: log.log_id,
          phone: log.dialed_phone_no || log.phone || "--",
          customerName: log.Customer_Name || "Unknown Customer",
          disposition: disp,
          subDisposition: subDisp,
          remark: remarkText,
          duration: durationStr,
          startTime: log.start_time || "--",
          recordingPath: log.Recording_Path,
          rawLog: log,
        });
      }
    });

    const computedList: AgentLeaderboardItem[] = Array.from(map.values())
      .map((ag) => {
        const connectRate =
          ag.totalCalls > 0 ? Math.round((ag.answeredCalls / ag.totalCalls) * 100) : 0;
        const avgDurationSeconds =
          ag.answeredCalls > 0 ? Math.round(ag.talkTimeSeconds / ag.answeredCalls) : 0;
        const score =
          ag.answeredCalls * 10 + Math.round(ag.talkTimeSeconds / 60) * 2 + ag.remarksCount;
        return {
          rank: 0,
          id: ag.id,
          name: ag.name,
          code: ag.code,
          totalCalls: ag.totalCalls,
          answeredCalls: ag.answeredCalls,
          unansweredCalls: ag.unansweredCalls,
          connectRate,
          talkTimeSeconds: ag.talkTimeSeconds,
          talkTimeFormatted: formatDurationHMSClient(ag.talkTimeSeconds),
          avgDurationSeconds,
          avgDurationFormatted: formatDurationHMSClient(avgDurationSeconds),
          remarksCount: ag.remarksCount,
          score,
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.answeredCalls - a.answeredCalls ||
          b.talkTimeSeconds - a.talkTimeSeconds
      )
      .map((ag, i) => ({ ...ag, rank: i + 1 }));

    const baseLeaderboard =
      backendLeaderboard.length > 0 ? backendLeaderboard : computedList;

    const sortedLeaderboard = [...baseLeaderboard].sort((a, b) => {
      if (rankingSortBy === "connected") {
        return b.answeredCalls - a.answeredCalls || b.talkTimeSeconds - a.talkTimeSeconds;
      }
      if (rankingSortBy === "talktime") {
        return b.talkTimeSeconds - a.talkTimeSeconds || b.answeredCalls - a.answeredCalls;
      }
      return b.score - a.score || b.answeredCalls - a.answeredCalls;
    });

    const highestConnected =
      stats.highestConnectedAgent ||
      (baseLeaderboard.length > 0
        ? [...baseLeaderboard].sort((a, b) => b.answeredCalls - a.answeredCalls)[0]
        : null);

    const highestTalkTime =
      stats.highestTalkTimeAgent ||
      (baseLeaderboard.length > 0
        ? [...baseLeaderboard].sort((a, b) => b.talkTimeSeconds - a.talkTimeSeconds)[0]
        : null);

    const topPerformer = stats.topPerformer || (baseLeaderboard.length > 0 ? baseLeaderboard[0] : null);

    const agentRemarksGroups = Array.from(map.values())
      .filter((a) => !selectedAgent || a.id === selectedAgent || a.code === selectedAgent || a.name.toLowerCase() === selectedAgent.toLowerCase())
      .sort((a, b) => b.remarksCount - a.remarksCount || b.answeredCalls - a.answeredCalls);

    const totalRemarksCount = agentRemarksGroups.reduce((sum, a) => sum + a.remarksCount, 0);

    // Agent-wise Performance Sheet rows directly from Dialer (prefer backend sheet, fallback to computed leaderboard)
    const baseSheetRows: PerformanceSheetRow[] =
      backendPerfSheet.length > 0
        ? backendPerfSheet
        : computedList.map((ag, idx) => ({
          sn: idx + 1,
          agentName: ag.name.toUpperCase(),
          agentId: ag.code || "--",
          offered: ag.totalCalls,
          connected: ag.answeredCalls,
          missed: ag.unansweredCalls,
          connectRate: ag.connectRate,
          totalTalkSeconds: ag.talkTimeSeconds,
          totalTalk: ag.talkTimeFormatted,
          loginTime: "00:00:00",
          logoutTime: "00:00:00",
          loginHrsSeconds: 0,
          loginHrs: "00:00:00",
          idleTimeSeconds: 0,
          idleTime: "00:00:00",
          remarksCount: ag.remarksCount,
          rank: ag.rank,
          score: ag.score,
        }));

    const searchQ = perfAgentSearch.trim().toLowerCase();
    const sortedPerfRows = [...baseSheetRows]
      .filter((r) => {
        if (!searchQ) return true;
        return (
          r.agentName.toLowerCase().includes(searchQ) ||
          r.agentId.toLowerCase().includes(searchQ)
        );
      })
      .sort((a, b) => {
        if (rankingSortBy === "connected") {
          return b.connected - a.connected || b.totalTalkSeconds - a.totalTalkSeconds;
        }
        if (rankingSortBy === "talktime") {
          return b.totalTalkSeconds - a.totalTalkSeconds || b.connected - a.connected;
        }
        return (
          b.score - a.score ||
          b.connected - a.connected ||
          b.totalTalkSeconds - a.totalTalkSeconds
        );
      })
      .map((r, idx) => ({ ...r, sn: idx + 1 }));

    return {
      leaderboard: sortedLeaderboard,
      highestConnected,
      highestTalkTime,
      topPerformer,
      totalTalkFormatted: stats.totalTalkTimeFormatted || formatDurationHMSClient(totalTalkSeconds),
      agentRemarksGroups,
      totalRemarksCount,
      filteredPerfRows: sortedPerfRows,
    };
  }, [logs, backendLeaderboard, backendPerfSheet, stats, rankingSortBy, selectedAgent, perfAgentSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const validPage = Math.min(currentPage, totalPages);

  const paginatedLogs = useMemo(() => {
    const start = (validPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, validPage, pageSize]);

  // Fetch cached AI insight badges for visible call rows without affecting existing dialer flow
  useEffect(() => {
    const ids = paginatedLogs
      .map((l) => (l.log_id ? String(l.log_id) : ""))
      .filter((id) => Boolean(id) && !insightsMap[id]);
    if (ids.length === 0) return;

    let cancelled = false;
    aiSummaryService
      .getCallInsightsBatch(ids)
      .then((res) => {
        if (cancelled || !res?.insights) return;
        if (Object.keys(res.insights).length > 0) {
          setInsightsMap((prev) => ({ ...prev, ...res.insights }));
        }
      })
      .catch(() => {
        // Non-blocking: ignore badge lookup errors
      });

    return () => {
      cancelled = true;
    };
  }, [paginatedLogs, insightsMap]);

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedPhone(phone);
    setTimeout(() => setCopiedPhone(null), 2000);
  };

  const escapeHtml = (val: string | number | null | undefined): string =>
    String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const handlePrintPerformancePDF = () => {
    const rows = performanceSummary.filteredPerfRows;
    if (rows.length === 0) return;

    const top3 = performanceSummary.leaderboard.slice(0, 3);
    const thresholdSec = lowTalkThresholdMin * 60;
    const totalOffered = rows.reduce((s, r) => s + r.offered, 0);
    const totalConnected = rows.reduce((s, r) => s + r.connected, 0);
    const totalTalkSec = rows.reduce((s, r) => s + r.totalTalkSeconds, 0);
    const connectPct = totalOffered > 0 ? Math.round((totalConnected / totalOffered) * 100) : 0;

    const rowsHtml = rows
      .map((row) => {
        const isLowTalk =
          lowTalkThresholdMin > 0 && row.offered > 0 && row.totalTalkSeconds < thresholdSec;
        const rowClass = isLowTalk ? "low-row" : "";
        return `<tr class="${rowClass}">
          <td class="num">${row.sn}</td>
          <td class="num">${row.rank ? `#${row.rank}` : "--"}</td>
          <td class="agent">${escapeHtml(row.agentName)}</td>
          <td class="num">${escapeHtml(row.agentId)}</td>
          <td class="num">${row.offered}</td>
          <td class="num">${row.connected}</td>
          <td class="num">${row.missed}</td>
          <td class="num">${row.connectRate}%</td>
          <td class="num">${escapeHtml(row.totalTalk)}</td>
          <td class="num">${escapeHtml(row.loginTime)}</td>
          <td class="num">${escapeHtml(row.logoutTime)}</td>
          <td class="num">${escapeHtml(row.loginHrs)}</td>
          <td class="num">${escapeHtml(row.idleTime)}</td>
          <td class="num">${row.remarksCount}</td>
        </tr>`;
      })
      .join("");

    const topPerformersHtml = top3
      .map(
        (ag, i) =>
          `<div class="top-chip">
            <span class="badge">#${i + 1}</span>
            <strong>${escapeHtml(ag.name)}</strong>
            <span>(${ag.answeredCalls} connected • ${escapeHtml(ag.talkTimeFormatted)} talk • ${ag.remarksCount} remarks)</span>
          </div>`
      )
      .join("");

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Dialer Agent Performance Sheet (${escapeHtml(fromDate)} to ${escapeHtml(toDate)})</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding: 12px; font-size: 11px; }
    .header-box { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 10px; }
    .header-box h1 { margin: 0; font-size: 16px; letter-spacing: 0.4px; }
    .meta { font-size: 10px; color: #444; text-align: right; }
    .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 8px; }
    .card { border: 1px solid #333; padding: 6px 8px; background: #f8fafc; }
    .card .lbl { font-size: 9px; font-weight: 700; text-transform: uppercase; color: #475569; }
    .card .val { font-size: 12px; font-weight: 800; margin-top: 2px; color: #0f172a; }
    .top-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; padding: 6px 8px; border: 1px solid #333; background: #fffbeb; align-items: center; }
    .top-bar .ttl { font-weight: 800; font-size: 10px; text-transform: uppercase; margin-right: 4px; }
    .top-chip { font-size: 10px; background: #fff; border: 1px solid #d97706; padding: 2px 6px; border-radius: 4px; }
    .top-chip .badge { font-weight: 800; color: #b45309; margin-right: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th, td { border: 1px solid #111; padding: 4px 6px; text-align: center; }
    th { background: #f4a261; color: #111; font-weight: 800; font-size: 10px; text-transform: uppercase; }
    td.agent { text-align: left; font-weight: 700; }
    td.num { font-variant-numeric: tabular-nums; font-weight: 600; }
    tr.low-row td { background: #ef2315 !important; color: #ffffff !important; font-weight: 700; }
    .legend { margin-top: 8px; font-size: 9.5px; color: #444; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header-box">
    <div>
      <h1>DIALER AGENT-WISE PERFORMANCE SHEET</h1>
      <div style="font-size:10.5px;color:#333;margin-top:2px;">Date Range: <strong>${escapeHtml(fromDate)}</strong> to <strong>${escapeHtml(toDate)}</strong> • Source: Live Dialer CDR (${rows.length} Agents)</div>
    </div>
    <div class="meta">
      <div>Generated: ${escapeHtml(new Date().toLocaleString("en-IN"))}</div>
      <div>Low Talk Highlight: ${lowTalkThresholdMin > 0 ? `< ${lowTalkThresholdMin} min` : "Off"}</div>
    </div>
  </div>

  <div class="summary-grid">
    <div class="card">
      <div class="lbl">Highest Connected Calls</div>
      <div class="val">${escapeHtml(performanceSummary.highestConnected?.name || "--")} (${performanceSummary.highestConnected?.answeredCalls || 0})</div>
    </div>
    <div class="card">
      <div class="lbl">Highest Talk Time</div>
      <div class="val">${escapeHtml(performanceSummary.highestTalkTime?.name || "--")} (${escapeHtml(performanceSummary.highestTalkTime?.talkTimeFormatted || "00:00:00")})</div>
    </div>
    <div class="card">
      <div class="lbl">Top Performer (#1)</div>
      <div class="val">${escapeHtml(performanceSummary.topPerformer?.name || "--")} (${performanceSummary.topPerformer?.remarksCount || 0} remarks)</div>
    </div>
    <div class="card">
      <div class="lbl">Dialer Summary</div>
      <div class="val">${totalOffered} Calls • ${totalConnected} Conn (${connectPct}%) • ${escapeHtml(formatDurationHMSClient(totalTalkSec))}</div>
    </div>
  </div>

  ${topPerformersHtml ? `<div class="top-bar"><span class="ttl">Top Performers:</span>${topPerformersHtml}</div>` : ""}

  <table>
    <thead>
      <tr>
        <th>SN.</th>
        <th>Rank</th>
        <th>Agent Name</th>
        <th>ID'S</th>
        <th>Offered</th>
        <th>Connected</th>
        <th>Missed</th>
        <th>Connect %</th>
        <th>Total Talk</th>
        <th>First Call</th>
        <th>Last Call</th>
        <th>Active Hrs</th>
        <th>IDLE TIME</th>
        <th>Remarks</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <div class="legend">
    <span>Red highlight indicates agents with Total Talk under ${lowTalkThresholdMin} minutes.</span>
    <span>Agent Name, ID, Call counts, Talk Time, and First/Last call window are directly from Dialer logs.</span>
  </div>

  <script>window.onload = function(){ setTimeout(function(){ window.focus(); window.print(); }, 250); };</script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=1200,height=850");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      window.print();
    }
  };

  const handleExportPerformanceCSV = () => {
    const rows = performanceSummary.filteredPerfRows;
    if (rows.length === 0) return;
    const headers = [
      "SN",
      "Rank",
      "Agent Name",
      "ID",
      "Offered",
      "Connected",
      "Missed",
      "Connect %",
      "Total Talk",
      "First Call",
      "Last Call",
      "Active Hrs",
      "Idle Time",
      "Remarks",
    ];
    const csvRows = rows.map((r) => [
      r.sn,
      r.rank ?? "",
      `"${r.agentName}"`,
      `"${r.agentId}"`,
      r.offered,
      r.connected,
      r.missed,
      `${r.connectRate}%`,
      r.totalTalk,
      r.loginTime,
      r.logoutTime,
      r.loginHrs,
      r.idleTime,
      r.remarksCount,
    ]);
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...csvRows.map((e) => e.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csv));
    link.setAttribute("download", `dialer_agent_performance_${fromDate}_to_${toDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCSV = () => {
    if (filteredLogs.length === 0) return;
    const headers = [
      "Log ID",
      "Dialed Number",
      "Call Type",
      "Status",
      "No of Attempts",
      "Campaign",
      "DID No",
      "Agent Code",
      "Agent Name",
      "CRM Duration",
      "Call Duration",
      "Wrapup Duration",
      "Start Time",
      "End Time",
      "Disposition",
      "Sub Disposition",
      "Customer Name",
      "Location",
      "Remark",
    ];

    const rows = filteredLogs.map((l) => [
      l.log_id || "",
      l.dialed_phone_no || l.phone || "",
      `"${l.CallType || ""}"`,
      `"${l.Status || ""}"`,
      l.NoOfAttempts || "",
      `"${l.campaign_name || ""}"`,
      l.DID_No || "",
      l.agent_name || l.extension_no || "",
      `"${l.employee_code || ""}"`,
      l.crm_duration || "",
      l.call_duration || "",
      l.Wrapup_Durn || "",
      l.start_time || "",
      l.end_time || "",
      `"${l.disposition || ""}"`,
      `"${l.sub_disposition || ""}"`,
      `"${l.Customer_Name || ""}"`,
      `"${l.Location || ""}"`,
      `"${l.Remark || ""}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `dialer_call_logs_${fromDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!mounted || isAuthLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
        <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3 animate-pulse">
          <PhoneCall size={24} />
        </div>
        <p className="text-sm font-medium text-slate-500">Loading Dialer Call Logs...</p>
      </div>
    );
  }

  if (!isAllowedAdmin) {
    return (
      <div className="space-y-6 p-4 sm:p-7 max-w-[1720px] mx-auto min-h-screen">
        <div className="bg-white/90 backdrop-blur-md p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-100 flex items-center justify-center">
              <Zap size={22} className="stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Power Dialer &amp; Calling Queue
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-[11px] font-bold tracking-wide">
                  My Assigned Leads
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Dial your assigned leads &amp; pending follow-ups with Caller 360 intelligence and 1-click disposition
              </p>
            </div>
          </div>
        </div>

        <PowerDialerWorkspace initialTarget={powerInitialTarget} />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-7 max-w-[1720px] mx-auto min-h-screen">
      {/* Top Header */}
      <div className="bg-white/90 backdrop-blur-md p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-100 flex items-center justify-center">
              <PhoneCall size={22} className="stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Dialer Call Logs
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-[11px] font-bold tracking-wide">
                  Admin Master View
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Live call telemetry, recording audit and CDR monitoring from dialer
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLiveAutoRefresh((v) => !v)}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${liveAutoRefresh
                ? "bg-emerald-50 border-emerald-200 text-emerald-700 shadow-2xs"
                : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            title="Auto-sync live dialer logs every 30 seconds"
          >
            <Radio
              size={14}
              className={liveAutoRefresh ? "text-emerald-600 animate-pulse" : "text-slate-400"}
            />
            <span>{liveAutoRefresh ? "Live (30s)" : "Live Off"}</span>
          </button>

          {lastSyncedAt && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 bg-slate-50 border border-slate-200/80 px-2.5 py-2 rounded-xl">
              <Clock size={12} className="text-slate-400" />
              {lastSyncedAt}
            </span>
          )}

          <button
            onClick={() => fetchCallLogs(false)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            <RotateCcw size={14} className={loading ? "animate-spin text-indigo-600" : "text-slate-500"} />
            <span>{loading ? "Syncing..." : "Refresh Logs"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView("performance");
              setTimeout(() => handlePrintPerformancePDF(), 150);
            }}
            disabled={performanceSummary.filteredPerfRows.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Printer size={14} />
            <span>Performance PDF</span>
          </button>

          <button
            onClick={handleExportCSV}
            disabled={filteredLogs.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs shadow-indigo-100 transition active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Error alert if dialer is unreachable */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3 text-rose-800 text-xs shadow-2xs">
          <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-bold">Dialer Connection Error:</span>
            <p className="mt-0.5 text-rose-700">{error}</p>
            <p className="mt-1 text-[11px] text-rose-500">
              Please verify your network connection or contact your administrator if the issue persists.
            </p>
          </div>
          <button
            onClick={() => fetchCallLogs(false)}
            className="px-3 py-1 bg-white hover:bg-rose-100 border border-rose-300 text-rose-800 rounded-lg font-bold text-[11px] transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4 transition hover:border-blue-200 hover:shadow-sm">
          <div className="p-3.5 rounded-xl bg-blue-50 text-blue-600 border border-blue-100/60 shrink-0">
            <PhoneCall size={22} className="stroke-[2.2]" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Total Calls
            </span>
            <p className="text-2xl font-extrabold text-slate-900 mt-0.5 tracking-tight">
              {stats.totalCalls.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4 transition hover:border-emerald-200 hover:shadow-sm">
          <div className="p-3.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100/60 shrink-0">
            <CheckCircle2 size={22} className="stroke-[2.2]" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Connected / Answered
            </span>
            <p className="text-2xl font-extrabold text-emerald-600 mt-0.5 tracking-tight">
              {stats.answeredCalls.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4 transition hover:border-rose-200 hover:shadow-sm">
          <div className="p-3.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-100/60 shrink-0">
            <PhoneMissed size={22} className="stroke-[2.2]" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Unanswered / Missed
            </span>
            <p className="text-2xl font-extrabold text-rose-600 mt-0.5 tracking-tight">
              {stats.unansweredCalls.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4 transition hover:border-purple-200 hover:shadow-sm">
          <div className="p-3.5 rounded-xl bg-purple-50 text-purple-600 border border-purple-100/60 shrink-0">
            <Users size={22} className="stroke-[2.2]" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              {teamMembers.length > 0 ? "Team Size" : "Active Agents"}
            </span>
            <p className="text-2xl font-extrabold text-purple-600 mt-0.5 tracking-tight">
              {teamMembers.length > 0 ? teamMembers.length : uniqueAgents.length}
            </p>
          </div>
        </div>
      </div>

      {/* Live Performance Highlights: Top Performer, Highest Connected & Highest Talk Time */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {/* Card 1: Highest Connected Calls */}
        <div className="bg-gradient-to-br from-emerald-50/70 to-white p-4 sm:p-5 rounded-2xl border border-emerald-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-3 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0">
              <PhoneCall size={20} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                Highest Connected Calls
              </span>
              <p className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                {performanceSummary.highestConnected?.name || "No calls yet"}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                {performanceSummary.highestConnected
                  ? `${performanceSummary.highestConnected.answeredCalls} connected (${performanceSummary.highestConnected.connectRate}% rate)`
                  : "Waiting for call logs"}
              </p>
            </div>
          </div>
          {performanceSummary.highestConnected && (
            <div className="text-right shrink-0">
              <span className="text-xl font-black text-emerald-600">
                {performanceSummary.highestConnected.answeredCalls}
              </span>
              <span className="block text-[10px] font-bold text-slate-400">CONNECTED</span>
            </div>
          )}
        </div>

        {/* Card 2: Highest Talk Time */}
        <div className="bg-gradient-to-br from-indigo-50/70 to-white p-4 sm:p-5 rounded-2xl border border-indigo-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-3 rounded-xl bg-indigo-600 text-white shadow-sm shrink-0">
              <Timer size={20} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider block">
                Highest Talk Time (Team: {performanceSummary.totalTalkFormatted})
              </span>
              <p className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                {performanceSummary.highestTalkTime?.name || "No talk time yet"}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                {performanceSummary.highestTalkTime
                  ? `Avg ${performanceSummary.highestTalkTime.avgDurationFormatted} / call`
                  : "Waiting for connected calls"}
              </p>
            </div>
          </div>
          {performanceSummary.highestTalkTime && (
            <div className="text-right shrink-0">
              <span className="text-base font-black font-mono text-indigo-700">
                {performanceSummary.highestTalkTime.talkTimeFormatted}
              </span>
              <span className="block text-[10px] font-bold text-slate-400">TALK TIME</span>
            </div>
          )}
        </div>

        {/* Card 3: Top Performer #1 */}
        <div className="bg-gradient-to-br from-amber-50/80 to-white p-4 sm:p-5 rounded-2xl border border-amber-200/80 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-3 rounded-xl bg-amber-500 text-white shadow-sm shrink-0">
              <Trophy size={20} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">
                Top Performer (#1 Rank)
              </span>
              <p className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                {performanceSummary.topPerformer?.name || "No ranking yet"}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                {performanceSummary.topPerformer
                  ? `${performanceSummary.topPerformer.answeredCalls} calls • ${performanceSummary.topPerformer.talkTimeFormatted} • ${performanceSummary.topPerformer.remarksCount} remarks`
                  : "Score = calls + talk time + remarks"}
              </p>
            </div>
          </div>
          {performanceSummary.topPerformer && (
            <button
              type="button"
              onClick={() => setActiveView("ranking")}
              className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition cursor-pointer shrink-0"
            >
              Rankings →
            </button>
          )}
        </div>
      </div>

      {/* Team Roster Bar for Manager & TL */}
      {teamMembers.length > 0 && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
                <Users size={16} />
              </div>
              <span className="font-bold text-slate-800 text-xs">
                Team Roster Filter ({teamMembers.length} Members)
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              Click any agent pill to filter their calls
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedAgent("")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${!selectedAgent
                  ? "bg-indigo-600 text-white shadow-xs shadow-indigo-100"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
                }`}
            >
              All Team ({logs.length} calls)
            </button>

            {uniqueAgents.map((ag) => {
              const isSelected =
                selectedAgent === ag.id ||
                selectedAgent === ag.name ||
                selectedAgent === ag.code;

              return (
                <button
                  key={ag.id}
                  onClick={() =>
                    setSelectedAgent(isSelected ? "" : (ag.code || ag.name))
                  }
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${isSelected
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-xs shadow-indigo-100"
                      : ag.callCount > 0
                        ? "bg-emerald-50/70 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100/70"
                        : "bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100"
                    }`}
                >
                  <span>{ag.name}</span>
                  {ag.code && (
                    <span className="text-[10px] font-mono opacity-75">
                      ({ag.code})
                    </span>
                  )}
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isSelected
                        ? "bg-white/20 text-white"
                        : ag.callCount > 0
                          ? "bg-emerald-200/60 text-emerald-900"
                          : "bg-slate-200/80 text-slate-600"
                      }`}
                  >
                    {ag.callCount} calls
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Date Range: From */}
          <div className="flex items-center gap-2 bg-slate-50/80 border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs hover:border-slate-300 transition">
            <Calendar size={14} className="text-slate-400" />
            <span className="text-[11px] font-bold text-slate-500">From:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            />
          </div>

          {/* Date Range: To */}
          <div className="flex items-center gap-2 bg-slate-50/80 border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs hover:border-slate-300 transition">
            <Calendar size={14} className="text-slate-400" />
            <span className="text-[11px] font-bold text-slate-500">To:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            />
          </div>

          {/* Phone Number Search */}
          <div className="relative min-w-[210px] flex-1 max-w-sm">
            <Search
              size={14}
              className="absolute left-3.5 top-3 text-slate-400"
            />
            <input
              type="text"
              placeholder="Search dialed phone..."
              value={searchPhone}
              onChange={(e) => setSearchPhone(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchCallLogs()}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3.5 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none transition shadow-2xs"
            />
          </div>

          {/* Agent Filter */}
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none transition shadow-2xs min-w-[210px] cursor-pointer"
          >
            <option value="">All Agents ({uniqueAgents.length})</option>
            {uniqueAgents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {ag.label}
              </option>
            ))}
          </select>

          {/* Call Type Filter */}
          {uniqueCallTypes.length > 0 && (
            <select
              value={selectedCallType}
              onChange={(e) => setSelectedCallType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none transition shadow-2xs min-w-[160px] cursor-pointer"
            >
              <option value="">All Call Types ({uniqueCallTypes.length})</option>
              {uniqueCallTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}

          {/* Limit */}
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none transition shadow-2xs cursor-pointer"
          >
            <option value={250}>Limit 250</option>
            <option value={500}>Limit 500</option>
            <option value={1000}>Limit 1,000 (Default)</option>
            <option value={2500}>Limit 2,500</option>
            <option value={5000}>Limit 5,000</option>
            <option value={10000}>Limit 10,000</option>
          </select>

          {/* Toggle System Dispose Calls */}
          {systemDisposeCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setHideSystemDispose((prev) => !prev);
                if (!hideSystemDispose && /^system\s*dispos/i.test(selectedCallType)) {
                  setSelectedCallType("");
                }
              }}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${hideSystemDispose
                  ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70"
                  : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100/80"
                }`}
              title="System Dispose / auto-timeout calls ko hide ya show karein"
            >
              {hideSystemDispose
                ? `System Dispose Hidden (${systemDisposeCount})`
                : `Showing System Dispose (${systemDisposeCount})`}
            </button>
          )}

          {/* Apply Filter Button */}
          <button
            onClick={() => fetchCallLogs(false)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs shadow-indigo-100 transition active:scale-95 cursor-pointer ml-auto"
          >
            Apply
          </button>
        </div>
      </div>

      {/* Simplified Workspace View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setActiveView("logs")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeView === "logs"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <PhoneCall size={14} />
            <span>Live Call Logs ({filteredLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("ranking")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeView === "ranking"
                ? "bg-white text-amber-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <Trophy size={14} />
            <span>Top Performer Ranking ({performanceSummary.leaderboard.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("remarks")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeView === "remarks"
                ? "bg-white text-emerald-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <MessageSquare size={14} />
            <span>Agent-wise Remarks ({performanceSummary.totalRemarksCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("performance")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeView === "performance"
                ? "bg-white text-orange-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <FileText size={14} />
            <span>Performance Sheet (PDF)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("analytics")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeView === "analytics"
                ? "bg-white text-purple-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <BarChart3 size={14} />
            <span>Call Analytics (Graphs)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("power")}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${activeView === "power"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-indigo-700 hover:bg-white/80"
              }`}
          >
            <Zap size={14} />
            <span>Power Dialer Queue</span>
          </button>
        </div>

        {selectedAgent && (
          <button
            type="button"
            onClick={() => setSelectedAgent("")}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 rounded-xl transition cursor-pointer"
          >
            <X size={13} />
            Clear Agent Filter ({selectedAgent})
          </button>
        )}
      </div>

      {/* Phase 2: Power Dialer Queue + Click-to-Call Cockpit */}
      {activeView === "power" && (
        <PowerDialerWorkspace initialTarget={powerInitialTarget} />
      )}

      {/* Dialer Performance Analytics: Hour-wise, Daily, Monthly Graphs & Peak/Lowest Hours */}
      {activeView === "analytics" && (
        <DialerAnalyticsView
          logs={filteredLogs}
          allLogs={agentScopedLogs}
          leaderboard={performanceSummary.leaderboard}
          teamMembers={teamMembers}
          currentLimit={limit}
          loading={loading}
          onIncreaseLimit={(nextLimit) => setLimit(nextLimit)}
        />
      )}

      {/* View 2: Top Performer Ranking Leaderboard */}
      {activeView === "ranking" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Award size={17} className="text-amber-500" />
                Agent Performance & Top Performer Leaderboard
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Ranked by connected calls, total talk time, and remarks logged (click any agent to view calls or remarks)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">Sort by:</span>
              {[
                { key: "score", label: "Top Performer" },
                { key: "connected", label: "Highest Connected" },
                { key: "talktime", label: "Highest Talk Time" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRankingSortBy(opt.key as "score" | "connected" | "talktime")}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer border ${rankingSortBy === opt.key
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700 whitespace-nowrap">
              <thead className="bg-[#0b1b36] text-slate-200 text-[11px] font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 text-center">Rank</th>
                  <th className="py-3.5 px-4">Agent</th>
                  <th className="py-3.5 px-4 text-center">Total Calls</th>
                  <th className="py-3.5 px-4 text-center">Connected</th>
                  <th className="py-3.5 px-4 text-center">Unanswered</th>
                  <th className="py-3.5 px-4 text-center">Connect Rate</th>
                  <th className="py-3.5 px-4 text-center">Total Talk Time</th>
                  <th className="py-3.5 px-4 text-center">Avg Duration</th>
                  <th className="py-3.5 px-4 text-center">Remarks</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {performanceSummary.leaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-12 text-center text-slate-400">
                      No agent performance data available for the selected filters.
                    </td>
                  </tr>
                ) : (
                  performanceSummary.leaderboard.map((ag, idx) => {
                    const displayRank = idx + 1;
                    const badgeColor =
                      displayRank === 1
                        ? "bg-amber-100 text-amber-800 border-amber-300"
                        : displayRank === 2
                          ? "bg-slate-200 text-slate-800 border-slate-300"
                          : displayRank === 3
                            ? "bg-orange-100 text-orange-800 border-orange-300"
                            : "bg-slate-50 text-slate-500 border-slate-200";
                    return (
                      <tr key={ag.id || ag.name} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4 text-center">
                          <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full border font-extrabold text-xs ${badgeColor}`}>
                            #{displayRank}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{ag.name}</div>
                          {ag.code && (
                            <div className="text-[10px] font-mono text-slate-400">Ext: {ag.code}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-800">{ag.totalCalls}</td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold">
                            {ag.answeredCalls}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center text-rose-600 font-semibold">{ag.unansweredCalls}</td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <div className="w-14 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full"
                                style={{ width: `${Math.min(100, ag.connectRate)}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-700">{ag.connectRate}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-indigo-700">
                          {ag.talkTimeFormatted}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-500">
                          {ag.avgDurationFormatted}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-bold">
                            {ag.remarksCount}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAgent(ag.code || ag.name);
                              setActiveView("remarks");
                              setExpandedRemarkAgent(ag.name);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold transition cursor-pointer"
                          >
                            Remarks
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAgent(ag.code || ag.name);
                              setActiveView("logs");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold transition cursor-pointer"
                          >
                            Calls
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* View 3: Agent-wise Remarks */}
      {activeView === "remarks" && (
        <div className="space-y-3">
          {performanceSummary.agentRemarksGroups.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-xs">
              No agents or remarks found for the selected filters.
            </div>
          ) : (
            performanceSummary.agentRemarksGroups.map((ag) => {
              const isOpen =
                expandedRemarkAgent === ag.name ||
                (performanceSummary.agentRemarksGroups.length === 1 && expandedRemarkAgent === null);
              return (
                <div
                  key={ag.id || ag.name}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedRemarkAgent(isOpen ? "__none__" : ag.name)}
                    className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center font-extrabold text-xs">
                        {ag.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                          <span>{ag.name}</span>
                          {ag.code && (
                            <span className="text-[11px] font-mono text-slate-400">Ext: {ag.code}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                          {ag.totalCalls} calls • {ag.answeredCalls} connected • Talk Time:{" "}
                          <strong className="font-mono text-indigo-700">
                            {formatDurationHMSClient(ag.talkTimeSeconds)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                        {ag.remarksCount} remarks
                      </span>
                      <ChevronRight
                        size={16}
                        className={`text-slate-400 transition-transform ${isOpen ? "rotate-90" : ""}`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/40 p-4">
                      {ag.remarkItems.length === 0 ? (
                        <p className="text-xs text-slate-400 italic text-center py-3">
                          Is agent ke kisi call par remark/disposition fill nahi hua hai.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {ag.remarkItems.slice(0, 50).map((item, rIdx) => (
                            <div
                              key={item.logId || rIdx}
                              className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-bold text-slate-900 text-xs">{item.customerName}</div>
                                  <div className="text-[11px] font-mono text-slate-500 flex items-center gap-2 mt-0.5">
                                    <span>{item.phone}</span>
                                    <span>•</span>
                                    <span>{item.duration}</span>
                                    <span>•</span>
                                    <span>{item.startTime}</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {item.recordingPath && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handlePlayAudio(item.rawLog)}
                                        className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
                                        title="Play Recording"
                                      >
                                        <Play size={11} className="fill-emerald-700" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openAiDrawer(item.rawLog, item.phone, "ai")}
                                        className="px-1.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        title="AI Call Intelligence"
                                      >
                                        <Sparkles size={10} />
                                        {insightsMap[String(item.logId)]
                                          ? `${insightsMap[String(item.logId)].qaScore}/10`
                                          : "AI"}
                                      </button>
                                    </>
                                  )}
                                  {item.phone && item.phone !== "--" && (
                                    <button
                                      type="button"
                                      onClick={() => openAiDrawer(item.rawLog, item.phone, "caller360")}
                                      className="px-1.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                      title="Caller 360 Profile"
                                    >
                                      <UserCheck size={10} />
                                      360
                                    </button>
                                  )}
                                  {item.disposition && (
                                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                      {item.disposition}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {(item.subDisposition || item.remark) && (
                                <div className="text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                                  {item.subDisposition && (
                                    <span className="font-semibold text-slate-500 mr-1.5">
                                      [{item.subDisposition}]
                                    </span>
                                  )}
                                  {item.remark || "Disposition logged without text note."}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* View 4: Agent-wise Performance Sheet & PDF Export */}
      {activeView === "performance" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden space-y-4 p-4 sm:p-5">
          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText size={17} className="text-orange-600" />
                Dialer Agent-Wise Performance Sheet ({fromDate} to {toDate})
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Agent-wise live report directly from Dialer logs with Top Performers, Talk Time & PDF export
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search agent or ID..."
                  value={perfAgentSearch}
                  onChange={(e) => setPerfAgentSearch(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs font-medium text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none w-44"
                />
              </div>

              <select
                value={rankingSortBy}
                onChange={(e) =>
                  setRankingSortBy(e.target.value as "score" | "connected" | "talktime")
                }
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none cursor-pointer"
              >
                <option value="score">Sort: Top Performer</option>
                <option value="connected">Sort: Highest Connected</option>
                <option value="talktime">Sort: Highest Talk Time</option>
              </select>

              <select
                value={lowTalkThresholdMin}
                onChange={(e) => setLowTalkThresholdMin(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none cursor-pointer"
                title="Highlight active callers below this talk time in red"
              >
                <option value={70}>Red Flag: &lt; 70 min</option>
                <option value={60}>Red Flag: &lt; 60 min</option>
                <option value={90}>Red Flag: &lt; 90 min</option>
                <option value={30}>Red Flag: &lt; 30 min</option>
                <option value={0}>Red Flag: Off</option>
              </select>

              <button
                type="button"
                onClick={handleExportPerformanceCSV}
                disabled={performanceSummary.filteredPerfRows.length === 0}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <Download size={14} />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPerformancePDF}
                disabled={performanceSummary.filteredPerfRows.length === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Printer size={14} />
                <span>Download / Print PDF</span>
              </button>
            </div>
          </div>

          {/* Top 3 Performers Strip Inside Report */}
          {performanceSummary.leaderboard.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 text-xs">
              <span className="font-extrabold text-amber-900 uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                <Trophy size={14} className="text-amber-600" />
                Top Performers:
              </span>
              {performanceSummary.leaderboard.slice(0, 3).map((ag, idx) => (
                <span
                  key={ag.id || ag.name}
                  className="inline-flex items-center gap-1.5 bg-white border border-amber-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-800"
                >
                  <strong className="text-amber-700">#{idx + 1}</strong>
                  <span>{ag.name}</span>
                  <span className="text-slate-500">
                    ({ag.answeredCalls} conn • {ag.talkTimeFormatted} • {ag.remarksCount} rem)
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Classic Agent-Wise Performance Sheet Table */}
          <div className="overflow-x-auto border border-slate-900">
            <table className="w-full border-collapse text-xs text-center">
              <thead>
                <tr className="bg-[#f4a261] text-slate-950 font-extrabold text-[11px] uppercase">
                  <th className="border border-slate-900 py-2 px-2.5">SN.</th>
                  <th className="border border-slate-900 py-2 px-2.5">Rank</th>
                  <th className="border border-slate-900 py-2 px-3 text-left">Agent Name</th>
                  <th className="border border-slate-900 py-2 px-2.5">ID&apos;S</th>
                  <th className="border border-slate-900 py-2 px-2.5">Offered</th>
                  <th className="border border-slate-900 py-2 px-2.5">Connected</th>
                  <th className="border border-slate-900 py-2 px-2.5">Missed</th>
                  <th className="border border-slate-900 py-2 px-2.5">Connect %</th>
                  <th className="border border-slate-900 py-2 px-3">Total Talk</th>
                  <th className="border border-slate-900 py-2 px-3">First Call</th>
                  <th className="border border-slate-900 py-2 px-3">Last Call</th>
                  <th className="border border-slate-900 py-2 px-3">Active Hrs</th>
                  <th className="border border-slate-900 py-2 px-3">IDLE TIME</th>
                  <th className="border border-slate-900 py-2 px-2.5">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {performanceSummary.filteredPerfRows.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="p-10 text-slate-400">
                      No dialer agent performance rows found.
                    </td>
                  </tr>
                ) : (
                  performanceSummary.filteredPerfRows.map((row) => {
                    const isLowTalk =
                      lowTalkThresholdMin > 0 &&
                      row.offered > 0 &&
                      row.totalTalkSeconds < lowTalkThresholdMin * 60;
                    const cellBg = isLowTalk
                      ? "bg-[#ef2315] text-white font-bold"
                      : "bg-white text-slate-900";
                    return (
                      <tr key={`${row.agentName}-${row.agentId}-${row.sn}`}>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono ${cellBg}`}>
                          {row.sn}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono font-bold ${cellBg}`}>
                          {row.rank ? `#${row.rank}` : "--"}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-3 text-left font-bold ${cellBg}`}>
                          {row.agentName}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono ${cellBg}`}>
                          {row.agentId}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono ${cellBg}`}>
                          {row.offered}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono ${cellBg}`}>
                          {row.connected}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono ${cellBg}`}>
                          {row.missed}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono ${cellBg}`}>
                          {row.connectRate}%
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-3 font-mono ${cellBg}`}>
                          {row.totalTalk}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-3 font-mono ${cellBg}`}>
                          {row.loginTime}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-3 font-mono ${cellBg}`}>
                          {row.logoutTime}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-3 font-mono ${cellBg}`}>
                          {row.loginHrs}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-3 font-mono ${cellBg}`}>
                          {row.idleTime}
                        </td>
                        <td className={`border border-slate-900 py-1.5 px-2 font-mono ${cellBg}`}>
                          {row.remarksCount}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main Table Matching Dialer Portal Columns */}
      {activeView === "logs" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-left text-xs text-slate-700 whitespace-nowrap">
              <thead className="bg-[#0b1b36] text-slate-200 text-[11px] font-bold uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="py-4 px-4 w-12 text-slate-400">SrNo</th>
                  <th className="py-4 px-3.5 text-center">Action</th>
                  <th className="py-4 px-3.5">Log ID</th>
                  <th className="py-4 px-3.5">Dialed Number</th>
                  <th className="py-4 px-3.5">Call Type</th>
                  <th className="py-4 px-3.5 text-center">Status</th>
                  <th className="py-4 px-3.5 text-center">Attempts</th>
                  <th className="py-4 px-3.5">Campaign</th>
                  <th className="py-4 px-3.5">DID No</th>
                  <th className="py-4 px-3.5">Agent (Code & Name)</th>
                  <th className="py-4 px-3.5">CRM Durn</th>
                  <th className="py-4 px-3.5">Call Durn</th>
                  <th className="py-4 px-3.5">Wrapup Durn</th>
                  <th className="py-4 px-3.5">Start Time</th>
                  <th className="py-4 px-3.5">End Time</th>
                  <th className="py-4 px-3.5">Disposition</th>
                  <th className="py-4 px-3.5">Sub Disposition</th>
                  <th className="py-4 px-3.5">Customer Name</th>
                  <th className="py-4 px-3.5">Location</th>
                  <th className="py-4 px-3.5">Remark</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 font-medium">
                {loading ? (
                  <tr>
                    <td colSpan={20} className="p-16 text-center text-slate-400">
                      <div className="inline-flex items-center gap-2.5">
                        <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                        <span className="font-medium text-slate-600">Fetching live telecom CDR logs from dialer...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={20} className="p-16 text-center text-slate-400">
                      <div className="max-w-xs mx-auto">
                        <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3 text-slate-300">
                          <PhoneMissed size={24} />
                        </div>
                        <p className="font-bold text-slate-800 text-sm">
                          No call logs found
                        </p>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          Try expanding the date range or clearing the filter criteria.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedLogs.map((log, index) => {
                    const phone = log.dialed_phone_no || log.phone || "--";
                    const hasRecording = Boolean(log.Recording_Path);
                    const isThisAudioPlaying =
                      activeAudioLog?.log_id === log.log_id && isPlaying;
                    const isThisActiveAudio =
                      activeAudioLog?.log_id === log.log_id;

                    const agentCode = log.agent_name || log.extension_no || "";
                    const agentName = log.employee_code || "";

                    return (
                      <tr
                        key={log.log_id || `log-${index}`}
                        className={`transition ${isThisActiveAudio
                            ? "bg-indigo-50/80 border-l-4 border-l-indigo-600"
                            : "hover:bg-slate-50/80"
                          }`}
                      >
                        {/* SrNo */}
                        <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                          {(validPage - 1) * pageSize + index + 1}
                        </td>

                        {/* Action (Audio Player + AI Call Intelligence) */}
                        <td className="py-3 px-3.5 text-center">
                          {hasRecording ? (
                            <div className="inline-flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handlePlayAudio(log)}
                                className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg border transition active:scale-95 cursor-pointer shadow-2xs ${isThisActiveAudio
                                    ? "bg-indigo-600 text-white border-indigo-600 shadow-xs shadow-indigo-200"
                                    : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80 border-emerald-200/80"
                                  }`}
                                title="Play Recording"
                              >
                                {isThisAudioPlaying ? (
                                  <>
                                    <Pause size={12} className="text-white fill-white" />
                                    <span className="text-[11px]">Pause</span>
                                  </>
                                ) : (
                                  <>
                                    <Play
                                      size={12}
                                      className={
                                        isThisActiveAudio
                                          ? "text-white fill-white"
                                          : "text-emerald-600 fill-emerald-600"
                                      }
                                    />
                                    <span className="text-[11px]">{isThisActiveAudio ? "Resume" : "Play"}</span>
                                  </>
                                )}
                              </button>
                              {(() => {
                                const badge = log.log_id ? insightsMap[String(log.log_id)] : undefined;
                                const badgeClass = badge
                                  ? badge.sentiment === "HOT"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                    : badge.sentiment === "WARM"
                                      ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                      : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                                  : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100";
                                return (
                                  <button
                                    type="button"
                                    onClick={() => openAiDrawer(log, phone, "ai")}
                                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg border transition active:scale-95 cursor-pointer ${badgeClass}`}
                                    title={
                                      badge
                                        ? `AI QA ${badge.qaScore}/10 (${badge.sentiment}) - Click to view`
                                        : "Analyze Call with AI"
                                    }
                                  >
                                    <Sparkles size={11} />
                                    <span>{badge ? `${badge.qaScore}/10` : "AI"}</span>
                                  </button>
                                );
                              })()}
                            </div>
                          ) : (
                            <span className="text-slate-300 text-xs">--</span>
                          )}
                        </td>

                        {/* Log ID */}
                        <td className="py-3 px-3.5 font-mono text-xs font-semibold text-slate-700">
                          {log.log_id}
                        </td>

                        {/* Dialed Number */}
                        <td className="py-3 px-3.5">
                          <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/90 px-2.5 py-0.5 rounded-lg">
                            <span className="font-mono font-bold text-slate-800 text-xs">
                              {phone}
                            </span>
                            {phone !== "--" && (
                              <>
                                <button
                                  onClick={() => handleCopyPhone(phone)}
                                  className="text-slate-400 hover:text-indigo-600 transition cursor-pointer"
                                  title="Copy Phone"
                                >
                                  {copiedPhone === phone ? (
                                    <Check size={11} className="text-emerald-600" />
                                  ) : (
                                    <Copy size={11} />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openAiDrawer(log, phone, "caller360")}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-bold transition cursor-pointer"
                                  title="Open Caller 360 Profile (Leads + MIS + Drive + AI History)"
                                >
                                  <UserCheck size={10} />
                                  360
                                </button>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Call Type */}
                        <td className="py-3 px-3.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${log.CallType === "System Dispose"
                                ? "bg-slate-100 text-slate-700"
                                : log.CallType === "Manual" || log.CallType === "Outbound"
                                  ? "bg-blue-50 text-blue-700 border border-blue-100"
                                  : "bg-purple-50 text-purple-700 border border-purple-100"
                              }`}
                          >
                            {log.CallType || "--"}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${log.Status === "A"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                                : "bg-slate-100 text-slate-600"
                              }`}
                          >
                            {log.Status || "--"}
                          </span>
                        </td>

                        {/* Attempts */}
                        <td className="py-3 px-3.5 text-center font-mono font-semibold text-slate-700">
                          {log.NoOfAttempts || "1"}
                        </td>

                        {/* Campaign */}
                        <td className="py-3 px-3.5">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-50/80 border border-indigo-100 text-indigo-700 font-semibold text-[11px]">
                            {log.campaign_name || "--"}
                          </span>
                        </td>

                        {/* DID No */}
                        <td className="py-3 px-3.5 font-mono text-slate-600 font-medium">
                          {log.DID_No || "--"}
                        </td>

                        {/* Agent (Code & Name) */}
                        <td className="py-3 px-3.5">
                          {agentName || agentCode ? (
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-900 text-xs">
                                {agentName || `Agent ${agentCode}`}
                              </span>
                              {agentCode && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-mono">
                                  Ext: <strong className="text-slate-600">{agentCode}</strong>
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-300 italic">--</span>
                          )}
                        </td>

                        {/* CRM Durn */}
                        <td className="py-3 px-3.5 font-mono text-xs font-semibold text-slate-700">
                          {log.crm_duration || "--"}
                        </td>

                        {/* Call Durn */}
                        <td className="py-3 px-3.5 font-mono text-xs font-bold text-indigo-700">
                          {log.call_duration || "--"}
                        </td>

                        {/* Wrapup Durn */}
                        <td className="py-3 px-3.5 font-mono text-xs text-slate-500">
                          {log.Wrapup_Durn || "--"}
                        </td>

                        {/* Start Time */}
                        <td className="py-3 px-3.5 text-slate-700 font-medium text-[11px]">
                          {log.start_time || "--"}
                        </td>

                        {/* End Time */}
                        <td className="py-3 px-3.5 text-slate-700 font-medium text-[11px]">
                          {log.end_time || "--"}
                        </td>

                        {/* Disposition */}
                        <td className="py-3 px-3.5">
                          {log.disposition ? (
                            <span className="inline-block px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/70">
                              {log.disposition}
                            </span>
                          ) : (
                            <span className="text-slate-300">--</span>
                          )}
                        </td>

                        {/* Sub Disposition */}
                        <td className="py-3 px-3.5 text-slate-600 text-xs">
                          {log.sub_disposition || "--"}
                        </td>

                        {/* Customer Name */}
                        <td className="py-3 px-3.5 font-bold text-slate-900">
                          {log.Customer_Name || "--"}
                        </td>

                        {/* Location */}
                        <td className="py-3 px-3.5 text-slate-600">
                          {log.Location ? (
                            <div className="flex items-center gap-1 text-xs">
                              <MapPin size={11} className="text-indigo-400 shrink-0" />
                              <span>{log.Location}</span>
                            </div>
                          ) : (
                            "--"
                          )}
                        </td>

                        {/* Remark */}
                        <td className="py-3 px-3.5 text-slate-500 text-xs max-w-[200px] truncate" title={log.Remark || ""}>
                          {log.Remark || "--"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer with Pagination Controls */}
          <div className="bg-slate-50/90 p-4 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 font-medium">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Showing{" "}
                <strong className="text-slate-900 font-bold">
                  {filteredLogs.length === 0 ? 0 : (validPage - 1) * pageSize + 1}
                </strong>{" "}
                to{" "}
                <strong className="text-slate-900 font-bold">
                  {Math.min(validPage * pageSize, filteredLogs.length)}
                </strong>{" "}
                of{" "}
                <strong className="text-slate-900 font-bold">
                  {filteredLogs.length}
                </strong>{" "}
                call logs
              </span>

              {/* Rows per page selector */}
              <div className="flex items-center gap-1.5 pl-3 border-l border-slate-200">
                <span className="text-slate-400 text-[11px]">Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none focus:border-indigo-500 shadow-2xs cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {/* Page Navigation Buttons */}
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage(1)}
                  disabled={validPage <= 1 || loading}
                  title="First Page"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronsLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={validPage <= 1 || loading}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>

                {/* Numbered Page Buttons */}
                <div className="flex items-center gap-1 px-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((p) => {
                      if (p === 1 || p === totalPages) return true;
                      if (Math.abs(p - validPage) <= 1) return true;
                      return false;
                    })
                    .reduce<(number | string)[]>((acc, p, idx, arr) => {
                      if (idx > 0 && p - (arr[idx - 1] as number) > 1) {
                        acc.push("...");
                      }
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((item, idx) =>
                      typeof item === "string" ? (
                        <span key={`dots-${idx}`} className="px-1.5 text-slate-400 font-bold">
                          ...
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setCurrentPage(item)}
                          className={`min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${item === validPage
                              ? "bg-indigo-600 text-white shadow-xs shadow-indigo-100"
                              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                            }`}
                        >
                          {item}
                        </button>
                      )
                    )}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={validPage >= totalPages || loading}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={validPage >= totalPages || loading}
                  title="Last Page"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronsRight size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Sticky Bottom Audio Player */}
      {activeAudioLog && activeAudioLog.Recording_Path && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-[680px] z-50 animate-in slide-in-from-bottom-5 duration-300">
          <div className="bg-slate-900/95 backdrop-blur-md text-white rounded-2xl p-4 shadow-2xl border border-slate-700/80 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0">
                  <Volume2 size={18} className={isPlaying ? "animate-pulse text-indigo-300" : ""} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white truncate max-w-[200px]">
                      {activeAudioLog.Customer_Name || "Customer Call"}
                    </span>
                    <span className="text-[10px] font-mono text-indigo-300 bg-indigo-900/60 px-1.5 py-0.5 rounded border border-indigo-700/50">
                      {activeAudioLog.dialed_phone_no || activeAudioLog.phone}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                    <span>
                      Agent:{" "}
                      <strong className="text-slate-200">
                        {activeAudioLog.employee_code || activeAudioLog.agent_name || "Auto"}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Duration:{" "}
                      <strong className="text-slate-200">
                        {activeAudioLog.call_duration ||
                          activeAudioLog.crm_duration ||
                          "00:00"}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Speed, Download & Close Controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                {[1, 1.25, 1.5, 2].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleSpeedChange(s)}
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded transition cursor-pointer ${playbackRate === s
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                      }`}
                  >
                    {s}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    openAiDrawer(
                      activeAudioLog,
                      activeAudioLog.dialed_phone_no || activeAudioLog.phone || "",
                      "ai",
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 text-[11px] font-bold transition cursor-pointer"
                  title="Analyze Current Call with AI"
                >
                  <Sparkles size={12} />
                  AI Summary
                </button>
                {audioBlobUrl && (
                  <a
                    href={audioBlobUrl}
                    download={`recording_${activeAudioLog.log_id || activeAudioLog.dialed_phone_no || "call"}.wav`}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                    title="Download Recording (.wav)"
                  >
                    <Download size={15} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={closeAudioPlayer}
                  className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg transition cursor-pointer ml-1"
                  title="Close player"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Native HTML5 Audio Controller */}
            <div className="w-full">
              {audioLoading ? (
                <div className="h-9 rounded-lg bg-slate-800/80 border border-slate-700/80 flex items-center justify-center gap-2 text-xs text-slate-300">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
                  <span>Loading recording from dialer...</span>
                </div>
              ) : audioError ? (
                <div className="h-9 rounded-lg bg-rose-950/70 border border-rose-700/60 px-3 flex items-center justify-between text-xs text-rose-200">
                  <span className="truncate">{audioError}</span>
                  <button
                    type="button"
                    onClick={() => handlePlayAudio(activeAudioLog)}
                    className="ml-2 px-2 py-0.5 rounded bg-rose-700/80 hover:bg-rose-600 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : audioBlobUrl ? (
                <audio
                  ref={audioRef}
                  src={audioBlobUrl}
                  controls
                  autoPlay
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  className="w-full h-9 rounded-lg"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}

      <CallIntelligenceDrawer
        open={drawerOpen}
        activeTab={drawerTab}
        onTabChange={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        callLog={drawerLog}
        phone={drawerPhone}
        onInsightSaved={handleInsightSaved}
      />
    </div>
  );
}
