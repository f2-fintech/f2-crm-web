"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Box, Stack, Chip, Typography, Button } from "@mui/material";

import PageBreadcrumb from "@/components/common/PageBreadCrumb";

import DashboardCards from "@/components/leads/cards/DashboardCards";

import LeadToolbar from "@/components/leads/table/LeadToolbar";
import LeadTable from "@/components/leads/table/LeadTable";
import LeadKanbanBoard from "@/components/leads/LeadKanbanBoard";
import LeadPagination from "@/components/leads/table/LeadPagination";
import { LayoutGrid, Table2 } from "lucide-react";

import LeadFilters from "@/components/leads/filters/LeadFilters";
import BulkUploadDialog from "@/components/leads/dialogs/BulkUploadDialog";
import LeadJourneyDialog from "@/components/leads/dialogs/LeadJourneyDialog";
import AssignLeadDialog from "@/components/leads/dialogs/AssignLeadDialog";
import ChangeStatusDialog from "@/components/leads/dialogs/ChangeStatusDialog";

import useLeads, { LeadFilterOptions } from "@/hooks/useLeads";
import useLeadFilters from "@/hooks/useLeadFilters";
import useBulkUpload from "@/hooks/useBulkUpload";
import { useAuth } from "@/hooks/useAuth";
import api from "@/lib/axios";
import { useEffect } from "react";

export default function LeadsPage() {
  const router = useRouter();
  const { role } = useAuth();
  const canExportLeads = ["SUPER_ADMIN", "ADMIN", "SUB_ADMIN", "MANAGER", "TEAM_LEADER"].includes(role);

  const [openFilter, setOpenFilter] =
    useState(false);

  const [openUpload, setOpenUpload] =
    useState(false);

  const [journeyLeadId, setJourneyLeadId] = useState<string | null>(null);

  const [assignLeadId, setAssignLeadId] = useState<string | null>(null);
  const [statusLeadId, setStatusLeadId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");

  const {
    leads,
    loading,
    page,
    limit,
    totalPages,
    total,
    search,
    filters: appliedLeadsFilters,
    changeSearch,
    changeLimit,
    setSearch,
    setPage,
    refresh,
    getDashboardStats,
    getFilterOptions,
    deleteLead,
    applyFilters,
    resetFilters,
  } = useLeads();

  const [stats, setStats] = useState<any>(null);
  const [filterOptions, setFilterOptions] = useState<LeadFilterOptions | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [tabValue, setTabValue] = useState("all");

  useEffect(() => {
    setLoadingOptions(true);
    getFilterOptions()
      .then((opts) => setFilterOptions(opts))
      .finally(() => setLoadingOptions(false));

    // Check if we navigated here with a status filter from the Dashboard
    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get("status");
    if (statusParam && statusParam !== "ALL") {
      applyFilters({ status: statusParam });
      filters.updateFilter("status", statusParam);
    }
  }, []);

  // Dynamically refresh top KPI card counts whenever search or filters change
  useEffect(() => {
    getDashboardStats({
      ...appliedLeadsFilters,
      ...(search ? { search } : {}),
    }).then((data) => {
      if (data) setStats(data);
    });
  }, [appliedLeadsFilters, search, getDashboardStats]);

  const filters = useLeadFilters();

  const FILTER_LABELS: Record<string, string> = {
    status: "Status",
    omsTicketStatus: "Ticket Status",
    leadSource: "Lead Source",
    omsLeadType: "Lead Type",
    omsProvider: "Bank / NBFC",
    loanType: "Loan Type",
    city: "City",
    omsAppliedByName: "Applied By",
    assignedTo: "Assigned To",
    minAmount: "Min ₹",
    maxAmount: "Max ₹",
    fromDate: "From",
    toDate: "To",
  };

  const activeAppliedEntries = Object.entries(appliedLeadsFilters || {}).filter(
    ([k, v]) => k !== "search" && v !== undefined && v !== "" && v !== null
  );

  const activeFilterCount = activeAppliedEntries.length;

  const formatAppliedValue = (key: string, val: unknown) => {
    const str = String(val);
    if (key === "assignedTo" && filterOptions?.assignedUsers) {
      const user = filterOptions.assignedUsers.find((u) => u._id === str);
      if (user) return user.name;
    }
    if ((key === "fromDate" || key === "toDate") && /^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const parsed = new Date(`${str}T00:00:00+05:30`);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
      }
    }
    return str.replace(/_/g, " ");
  };

  const removeSingleFilter = (key: string) => {
    filters.updateFilter(key, "");
    const nextFilters: Record<string, unknown> = { ...appliedLeadsFilters };
    delete nextFilters[key];
    applyFilters(nextFilters);
  };

  const upload = useBulkUpload();

  return (
    <>
      <PageBreadcrumb pageTitle="Leads" />

      <Stack spacing={2}>
        {/* Dashboard */}

        <DashboardCards
          stats={stats}
          activeStatus={appliedLeadsFilters.status || "ALL"}
          onCardClick={(status) => {
            const updatedFilters: Record<string, unknown> = { ...appliedLeadsFilters };
            if (!status || status === "ALL") {
              delete updatedFilters.status;
              filters.updateFilter("status", "");
            } else {
              updatedFilters.status = status;
              filters.updateFilter("status", status);
            }
            applyFilters(updatedFilters);
          }}
        />



        {/* Tabs for Assigned/Unassigned */}
        {/* <Box sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: '#fff', px: 2, borderRadius: 2 }}>
          <Tabs
            value={tabValue}
            onChange={(e, newValue) => {
              setTabValue(newValue);
              const updatedFilters = { ...filters.filters };
              if (newValue === 'all') delete updatedFilters.isAssigned;
              else if (newValue === 'assigned') updatedFilters.isAssigned = 'true';
              else if (newValue === 'unassigned') updatedFilters.isAssigned = 'false';

              // Remove status filter when changing tabs to prevent conflict
              delete updatedFilters.status;

              applyFilters(updatedFilters);
            }}
            textColor="primary"
            indicatorColor="primary"
          >
            <Tab label="All Leads" value="all" sx={{ fontWeight: 600 }} />
            <Tab label="Assigned Leads" value="assigned" sx={{ fontWeight: 600 }} />
            <Tab label="Unassigned Leads" value="unassigned" sx={{ fontWeight: 600 }} />
          </Tabs>
        </Box> */}

        {/* Toolbar */}

        <LeadToolbar
          search={search}
          onSearchChange={changeSearch}
          activeFilterCount={activeFilterCount}
          canExport={canExportLeads}
          onCreate={() =>
            router.push("/leads/new")
          }
          onFilter={() => {
            if (!filterOptions && !loadingOptions) {
              setLoadingOptions(true);
              getFilterOptions()
                .then((opts) => setFilterOptions(opts))
                .finally(() => setLoadingOptions(false));
            }
            setOpenFilter(true);
          }}
          onBulkUpload={() =>
            setOpenUpload(true)
          }
          onExport={async () => {
            try {
              const params: Record<string, unknown> = {
                page: 1,
                limit: 1000,
                ...(search ? { search } : {}),
                ...appliedLeadsFilters,
              };
              const { data } = await api.get("/leads", { params });
              const rows = Array.isArray(data?.data) ? data.data : leads;
              if (!rows || rows.length === 0) {
                alert("No leads to export for current filters.");
                return;
              }
              const esc = (v: unknown) =>
                `"${String(v ?? "").replace(/"/g, '""')}"`;
              const headers = [
                "Lead ID",
                "Full Name",
                "Phone",
                "Email",
                "City",
                "Loan Type",
                "Loan Amount",
                "Status",
                "OMS Ticket ID",
                "OMS Ticket Status",
                "Approved Amount",
                "Disbursed Amount",
                "Provider",
                "Lead Source",
                "Assigned To",
                "Created At",
              ];
              const csvRows = rows.map((r: any) =>
                [
                  r.leadId,
                  r.fullName,
                  r.phone,
                  r.email,
                  r.city,
                  r.loanType,
                  r.loanAmount,
                  r.status,
                  r.omsTicketId,
                  r.omsTicketStatus,
                  r.omsApprovedAmount,
                  r.omsDisbursedAmount,
                  r.omsProvider,
                  r.leadSource,
                  r.assignedTo
                    ? `${r.assignedTo.firstName || ""} ${r.assignedTo.lastName || ""}`.trim()
                    : r.omsAppliedByName || "",
                  r.createdAt ? new Date(r.createdAt).toLocaleString("en-IN") : "",
                ]
                  .map(esc)
                  .join(","),
              );
              const csv = "\uFEFF" + [headers.join(","), ...csvRows].join("\n");
              const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = `F2_Leads_Export_${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
            } catch {
              alert("Failed to export leads.");
            }
          }}
          onRefresh={() => {
            refresh();
            getDashboardStats({
              ...appliedLeadsFilters,
              ...(search ? { search } : {}),
            }).then((data) => {
              if (data) setStats(data);
            });
            getFilterOptions().then((opts) => {
              if (opts) setFilterOptions(opts);
            });
          }}
          onSyncOms={async () => {
            const monthStr = window.prompt("Enter month to sync (YYYY-MM):", new Date().toISOString().slice(0, 7));
            if (!monthStr) return;
            const [year, month] = monthStr.split('-');
            if (!year || !month) return alert("Invalid format");

            // Calculate first and last day of month
            const startDate = new Date(Number(year), Number(month) - 1, 1).toISOString();
            const endDate = new Date(Number(year), Number(month), 0, 23, 59, 59, 999).toISOString();

            try {
              await api.post('/leads/sync-oms', { startDate, endDate });
              alert('OMS Leads synced successfully for ' + monthStr + '!');
              refresh();
            } catch (err) {
              alert('Failed to sync OMS leads');
            }
          }}
        />

        {/* Table */}

        {activeAppliedEntries.length > 0 && (
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              gap: 1,
              alignItems: "center",
              px: 1.5,
              py: 1,
              bgcolor: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "10px",
            }}
          >
            <Typography
              variant="caption"
              sx={{ color: "#64748b", fontWeight: 700, textTransform: "uppercase", fontSize: "0.7rem" }}
            >
              Active Filters:
            </Typography>
            {activeAppliedEntries.map(([key, value]) => (
              <Chip
                key={key}
                size="small"
                label={`${FILTER_LABELS[key] || key}: ${formatAppliedValue(key, value)}`}
                onDelete={() => removeSingleFilter(key)}
                sx={{
                  bgcolor: "#eff6ff",
                  color: "#1d4ed8",
                  border: "1px solid #bfdbfe",
                  fontWeight: 600,
                  fontSize: "0.75rem",
                }}
              />
            ))}
            <Button
              size="small"
              onClick={() => {
                filters.resetFilters();
                resetFilters();
              }}
              sx={{
                ml: "auto",
                textTransform: "none",
                fontWeight: 600,
                fontSize: "0.75rem",
                color: "#dc2626",
              }}
            >
              Clear All
            </Button>
          </Box>
        )}

        {/* View Mode Switcher: Table vs Pipeline Kanban */}
        <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 gap-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                viewMode === "table"
                  ? "bg-blue-600 text-white"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <Table2 size={14} /> Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-blue-600 text-white"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <LayoutGrid size={14} /> Kanban Board
            </button>
          </div>
        </Box>

        {viewMode === "kanban" ? (
          <LeadKanbanBoard
            filters={appliedLeadsFilters}
            search={search}
            onViewJourney={(lead) => setJourneyLeadId(lead._id)}
            onStatusUpdated={refresh}
          />
        ) : (
          <>
            <LeadTable
              rows={leads}
              loading={loading}
              page={page}
              pageSize={limit}
              rowCount={total}
              onPaginationChange={() => { }}
              onViewJourney={(lead) => setJourneyLeadId(lead._id)}
              onAssign={(lead) => setAssignLeadId(lead._id)}
              onStatusChange={(lead) => setStatusLeadId(lead._id)}
              onDelete={async (lead) => {
                if (confirm(`Are you sure you want to delete lead ${lead.fullName}?`)) {
                  await deleteLead(lead._id);
                }
              }}
            />

            {/* Pagination */}

            <Box
              sx={{ display: "flex", justifyContent: "flex-end" }}
            >
              <LeadPagination
                page={page}
                total={total}
                limit={limit}
                onPageChange={setPage}
                onLimitChange={changeLimit}
              />
            </Box>
          </>
        )}
      </Stack>

      {/* Filters */}

      <LeadFilters
        open={openFilter}
        onClose={() => setOpenFilter(false)}
        filters={filters.filters}
        filterOptions={filterOptions}
        loadingOptions={loadingOptions}
        onChange={filters.updateFilter}
        onApply={() => {
          applyFilters(filters.filters);
          setOpenFilter(false);
        }}
        onReset={() => {
          filters.resetFilters();
          resetFilters();
          setOpenFilter(false);
        }}
      />

      {/* Bulk Upload */}

      <BulkUploadDialog
        open={openUpload}
        loading={upload.loading}
        file={upload.file}
        progress={upload.progress}
        summary={upload.summary}
        errors={upload.errors}
        onClose={() =>
          setOpenUpload(false)
        }
        onUpload={upload.upload}
        onFileChange={
          upload.setFile
        }
        onDownloadTemplate={() => { }}
      />

      <LeadJourneyDialog
        open={!!journeyLeadId}
        onClose={() => setJourneyLeadId(null)}
        leadId={journeyLeadId}
        initialLead={leads.find((l) => l._id === journeyLeadId) || null}
      />

      {assignLeadId && (
        <AssignLeadDialog
          open={!!assignLeadId}
          onClose={() => setAssignLeadId(null)}
          leadId={assignLeadId}
          onSuccess={() => {
            setAssignLeadId(null);
            refresh();
          }}
        />
      )}

      {statusLeadId && (
        <ChangeStatusDialog
          open={!!statusLeadId}
          onClose={() => setStatusLeadId(null)}
          leadId={statusLeadId}
          onSuccess={() => {
            setStatusLeadId(null);
            refresh();
          }}
        />
      )}
    </>
  );
}
