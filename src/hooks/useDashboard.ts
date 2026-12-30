import { useCallback, useEffect, useState, useRef } from "react";
import axios from "@/lib/axios";

export interface DashboardData {
  roleType?: string;
  stats: any;
  recentActivity: Array<any>;
  monthlyLeads: { data: Array<{ name: string; value: number }> };
  pipelineData?: any;
}

const defaultDashboard: DashboardData = {
  roleType: 'ADMIN',
  stats: { teamSize: 0, activeMembers: 0, teamPages: 0, totalLeads: 0 },
  recentActivity: [],
  monthlyLeads: { data: [] }
};

export default function useDashboard(options?: { onlyAgentWorkload?: boolean }) {
  const onlyAgentWorkload = Boolean(options?.onlyAgentWorkload);
  const [dashboard, setDashboard] = useState<DashboardData>(defaultDashboard);
  const [pipeline, setPipeline] = useState<any>(null);
  const [movement, setMovement] = useState<any>(null);
  const [stageAging, setStageAging] = useState<any>(null);
  const [agentWorkload, setAgentWorkload] = useState<any>(null);
  const [agentActivity, setAgentActivity] = useState<any>(null);
  const [volumeForecast, setVolumeForecast] = useState<any>(null);

  const [slaData, setSlaData] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Configurable intervals (3 minutes so open tabs don't overload EC2/Atlas)
  const POLL_INTERVAL = 180000;

  const loadData = useCallback(async (isBackground = false) => {
    try {
      if (!isBackground) setLoading(true);
      setError("");

      if (onlyAgentWorkload) {
        const agentRes = await axios.get("/dashboard/agent-workload");
        setAgentWorkload(agentRes.data.data);
        return;
      }

      const [dashRes, pipRes, moveRes, stageRes, agentRes, activityRes, slaRes, volRes] = await Promise.allSettled([
        axios.get("/dashboard"),
        axios.get("/dashboard/pipeline"),
        axios.get("/dashboard/movement?timeframe=today"),
        axios.get("/dashboard/stage-aging"),
        axios.get("/dashboard/agent-workload"),
        axios.get("/dashboard/agent-activity?timeframe=today"),
        axios.get("/dashboard/sla"),
        axios.get("/dashboard/volume-forecast")
      ]);

      if (dashRes.status === 'fulfilled') {
        setDashboard(dashRes.value.data.data);
      } else if (!isBackground) {
        setDashboard((prev) => prev || {
          roleType: 'TEAM_LEADER',
          stats: { teamSize: 0, activeMembers: 0, teamPages: 0, totalLeads: 0 },
          recentActivity: [],
          monthlyLeads: { data: [] }
        });
      }
      if (pipRes.status === 'fulfilled') setPipeline(pipRes.value.data.data);
      if (moveRes.status === 'fulfilled') setMovement(moveRes.value.data.data);
      if (stageRes.status === 'fulfilled') setStageAging(stageRes.value.data.data);
      if (agentRes.status === 'fulfilled') setAgentWorkload(agentRes.value.data.data);
      if (activityRes.status === 'fulfilled') setAgentActivity(activityRes.value.data.data);
      if (slaRes.status === 'fulfilled') setSlaData(slaRes.value.data.data);
      if (volRes.status === 'fulfilled') setVolumeForecast(volRes.value.data.data);

    } catch (err: any) {
      console.error(err);
      if (!isBackground) {
        setError(err?.response?.data?.message || "Failed to load dashboard data.");
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  }, [onlyAgentWorkload]);

  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      loadData(true);
    }, POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [loadData]);

  return {
    dashboard,
    pipeline,
    movement,
    stageAging,
    agentWorkload,
    agentActivity,
    slaData,
    volumeForecast,
    loading,
    error,
    refresh: () => loadData(false)
  };
}