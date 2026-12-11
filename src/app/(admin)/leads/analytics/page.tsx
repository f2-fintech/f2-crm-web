"use client";

import { useState, useEffect } from "react";
import { Stack } from "@mui/material";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import DashboardCards from "@/components/leads/cards/DashboardCards";
import LeadStatusChart from "@/components/dashboard/charts/LeadStatusChart";
import LeadSourceChart from "@/components/dashboard/charts/LeadSourceChart";
import MonthlyLeadChart from "@/components/dashboard/charts/MonthlyLeadChart";
import Grid from "@mui/material/Grid";

const defaultStatusData = {
  new: 0,
  contacted: 0,
  followUp: 0,
  approved: 0,
  rejected: 0,
};

const defaultSourceData = {
  website: 0,
  facebook: 0,
  google: 0,
  instagram: 0,
  manual: 0,
  dialer: 0,
};

const defaultMonthlyData = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

export default function LeadAnalyticsPage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="p-6 space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-slate-200 rounded" />
        <div className="h-28 bg-slate-100 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-slate-100 rounded-2xl" />
          <div className="h-80 bg-slate-100 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <>
      <PageBreadcrumb pageTitle="Lead Analytics" />

      <Stack spacing={3}>
        {/* Dashboard Cards */}
        <DashboardCards />

        <Grid container spacing={3}>
          <Grid
            size={{
              xs: 12,
              lg: 6,
            }}
          >
            <LeadStatusChart data={defaultStatusData} />
          </Grid>

          <Grid
            size={{
              xs: 12,
              lg: 6,
            }}
          >
            <LeadSourceChart data={defaultSourceData} />
          </Grid>

          <Grid size={12}>
            <MonthlyLeadChart data={defaultMonthlyData} />
          </Grid>
        </Grid>
      </Stack>
    </>
  );
}