"use client";

import * as React from "react";
import {
  Drawer,
  Stack,
  Box,
  Typography,
  Divider,
  Button,
  IconButton,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Chip,
  CircularProgress,
} from "@mui/material";
import { X, Filter, RotateCcw, Check } from "lucide-react";
import type { LeadFilterOptions } from "@/hooks/useLeads";

export interface LeadFiltersProps {
  open: boolean;
  onClose: () => void;
  filters?: any;
  filterOptions?: LeadFilterOptions | null;
  loadingOptions?: boolean;
  onChange?: (field: string, value: any) => void;
  updateFilter?: (field: string, value: any) => void;
  onApply?: () => void;
  applyFilters?: (values?: any) => void;
  onReset?: () => void;
  resetFilters?: () => void;
}

const FILTER_KEYS = [
  "leadSource",
  "omsLeadType",
  "omsTicketStatus",
  "omsProvider",
  "loanType",
  "city",
  "omsAppliedByName",
  "assignedTo",
  "status",
  "minAmount",
  "maxAmount",
  "fromDate",
  "toDate",
];

export default function LeadFilters(props: LeadFiltersProps) {
  const { open, onClose, filterOptions, loadingOptions = false } = props;
  const filters = React.useMemo(() => props.filters || {}, [props.filters]);
  const handleChange = props.onChange || props.updateFilter || (() => {});
  const handleReset = props.onReset || props.resetFilters || (() => {});
  const handleApply = props.onApply || (() => {});

  const activeCount = React.useMemo(() => {
    return FILTER_KEYS.reduce(
      (acc, k) => (filters[k] !== undefined && filters[k] !== "" ? acc + 1 : acc),
      0
    );
  }, [filters]);

  const leadSources = filterOptions?.leadSources || [];
  const omsLeadTypes = filterOptions?.omsLeadTypes || [];
  const omsTicketStatuses = filterOptions?.omsTicketStatuses || [];
  const omsProviders = filterOptions?.omsProviders || [];
  const loanTypes = filterOptions?.loanTypes || [];
  const cities = filterOptions?.cities || [];
  const appliedByNames = filterOptions?.appliedByNames || [];
  const assignedUsers = filterOptions?.assignedUsers || [];
  const statuses = filterOptions?.statuses || [];
  const showAmountRange = filterOptions?.hasAmountRange ?? true;
  const dbDateRange = filterOptions?.dateRange;

  const formatReadableDate = (ymd?: string | null) => {
    if (!ymd) return "";
    const parsed = new Date(`${ymd}T00:00:00+05:30`);
    if (Number.isNaN(parsed.getTime())) return ymd;
    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: "rgba(15, 23, 42, 0.4)",
            backdropFilter: "blur(4px)",
          },
        },
        paper: {
          sx: {
            width: { xs: "100%", sm: 400 },
            display: "flex",
            flexDirection: "column",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
            borderLeft: "1px solid #e2e8f0",
          },
        },
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 3,
          py: 2.5,
          borderBottom: "1px solid #e2e8f0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          bgcolor: "#ffffff",
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: "10px",
              bgcolor: "#eff6ff",
              border: "1px solid #bfdbfe",
              color: "#2563eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Filter size={18} />
          </Box>
          <Box>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "#0f172a" }}>
                Filter Leads
              </Typography>
              {activeCount > 0 && (
                <Chip
                  size="small"
                  label={`${activeCount} active`}
                  sx={{
                    height: 20,
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    bgcolor: "#dbeafe",
                    color: "#1e40af",
                  }}
                />
              )}
            </Stack>
            <Typography variant="caption" sx={{ color: "#64748b", display: "block" }}>
              Narrow down your lead pipeline
            </Typography>
          </Box>
        </Stack>

        <IconButton
          onClick={onClose}
          size="small"
          sx={{
            color: "#64748b",
            "&:hover": { bgcolor: "#f1f5f9", color: "#0f172a" },
            borderRadius: "8px",
          }}
        >
          <X size={18} />
        </IconButton>
      </Box>

      {/* Form Fields Body */}
      <Box
        sx={{
          flex: 1,
          overflowY: "auto",
          p: 3,
          display: "flex",
          flexDirection: "column",
          gap: 2.5,
          bgcolor: "#f8fafc",
          "& .MuiOutlinedInput-root": {
            bgcolor: "#ffffff",
            borderRadius: "10px",
            fontSize: "0.875rem",
          },
          "& .MuiInputLabel-root": {
            fontSize: "0.875rem",
          },
        }}
      >
        {loadingOptions && (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", color: "#64748b", py: 0.5 }}>
            <CircularProgress size={16} />
            <Typography variant="caption">Loading actual lead fields...</Typography>
          </Stack>
        )}

        {/* Source (leadSource) */}
        {leadSources.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-source-label">Source</InputLabel>
            <Select
              labelId="lead-filter-source-label"
              value={filters.leadSource || ""}
              label="Source"
              onChange={(e) => handleChange("leadSource", e.target.value)}
            >
              <MenuItem value="">
                <em>All Sources</em>
              </MenuItem>
              {leadSources.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* Lead Type (omsLeadType) */}
        {omsLeadTypes.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-leadtype-label">Lead Type</InputLabel>
            <Select
              labelId="lead-filter-leadtype-label"
              value={filters.omsLeadType || ""}
              label="Lead Type"
              onChange={(e) => handleChange("omsLeadType", e.target.value)}
            >
              <MenuItem value="">
                <em>All Lead Types</em>
              </MenuItem>
              {omsLeadTypes.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* Ticket Status (omsTicketStatus) */}
        {omsTicketStatuses.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-ticketstatus-label">Ticket Status</InputLabel>
            <Select
              labelId="lead-filter-ticketstatus-label"
              value={filters.omsTicketStatus || ""}
              label="Ticket Status"
              onChange={(e) => handleChange("omsTicketStatus", e.target.value)}
            >
              <MenuItem value="">
                <em>All Ticket Statuses</em>
              </MenuItem>
              {omsTicketStatuses.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* Provider (omsProvider) */}
        {omsProviders.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-provider-label">Provider</InputLabel>
            <Select
              labelId="lead-filter-provider-label"
              value={filters.omsProvider || ""}
              label="Provider"
              onChange={(e) => handleChange("omsProvider", e.target.value)}
            >
              <MenuItem value="">
                <em>All Providers</em>
              </MenuItem>
              {omsProviders.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* Loan Type (loanType) */}
        {loanTypes.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-loantype-label">Loan Type</InputLabel>
            <Select
              labelId="lead-filter-loantype-label"
              value={filters.loanType || ""}
              label="Loan Type"
              onChange={(e) => handleChange("loanType", e.target.value)}
            >
              <MenuItem value="">
                <em>All Loan Types</em>
              </MenuItem>
              {loanTypes.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* City (city) */}
        {cities.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-city-label">City</InputLabel>
            <Select
              labelId="lead-filter-city-label"
              value={filters.city || ""}
              label="City"
              onChange={(e) => handleChange("city", e.target.value)}
            >
              <MenuItem value="">
                <em>All Cities</em>
              </MenuItem>
              {cities.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* Applied By / Agent (omsAppliedByName) */}
        {appliedByNames.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-appliedby-label">Agent / Applied By</InputLabel>
            <Select
              labelId="lead-filter-appliedby-label"
              value={filters.omsAppliedByName || ""}
              label="Agent / Applied By"
              onChange={(e) => handleChange("omsAppliedByName", e.target.value)}
            >
              <MenuItem value="">
                <em>All Agents</em>
              </MenuItem>
              {appliedByNames.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* Assigned User (assignedTo) */}
        {assignedUsers.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-assigned-label">Assigned To</InputLabel>
            <Select
              labelId="lead-filter-assigned-label"
              value={filters.assignedTo || ""}
              label="Assigned To"
              onChange={(e) => handleChange("assignedTo", e.target.value)}
            >
              <MenuItem value="">
                <em>All Assigned Users</em>
              </MenuItem>
              {assignedUsers.map((u) => (
                <MenuItem key={u._id} value={u._id}>
                  {u.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* CRM Lead Status (status) */}
        {statuses.length > 0 && (
          <FormControl fullWidth size="small">
            <InputLabel id="lead-filter-status-label">CRM Status</InputLabel>
            <Select
              labelId="lead-filter-status-label"
              value={statuses.includes(filters.status) ? filters.status : ""}
              label="CRM Status"
              onChange={(e) => handleChange("status", e.target.value)}
            >
              <MenuItem value="">
                <em>All CRM Statuses</em>
              </MenuItem>
              {statuses.map((st) => (
                <MenuItem key={st} value={st}>
                  {st.replace(/_/g, " ")}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {/* Loan Amount Range */}
        {showAmountRange && (
          <>
            <Divider sx={{ my: 0.5 }}>
              <Typography
                variant="caption"
                sx={{
                  color: "#94a3b8",
                  px: 1,
                  textTransform: "uppercase",
                  fontWeight: 700,
                  fontSize: "0.65rem",
                  letterSpacing: "0.05em",
                }}
              >
                Loan Amount (₹)
              </Typography>
            </Divider>

            <Stack direction="row" spacing={1.5}>
              <TextField
                size="small"
                type="number"
                label="Min Amount"
                placeholder="e.g. 500000"
                value={filters.minAmount || ""}
                onChange={(e) => handleChange("minAmount", e.target.value)}
                fullWidth
              />
              <TextField
                size="small"
                type="number"
                label="Max Amount"
                placeholder="e.g. 5000000"
                value={filters.maxAmount || ""}
                onChange={(e) => handleChange("maxAmount", e.target.value)}
                fullWidth
              />
            </Stack>
          </>
        )}

        <Divider sx={{ my: 0.5 }}>
          <Typography variant="caption" sx={{ color: "#94a3b8", px: 1, textTransform: "uppercase", fontWeight: 700, fontSize: "0.65rem", letterSpacing: "0.05em" }}>
            Date Range
          </Typography>
        </Divider>

        {/* Dates */}
        <Stack direction="row" spacing={1.5}>
          <TextField
            size="small"
            type="date"
            label="From Date"
            value={filters.fromDate || ""}
            onChange={(e) => handleChange("fromDate", e.target.value)}
            slotProps={{
              inputLabel: {
                shrink: true,
              },
            }}
            fullWidth
          />

          <TextField
            size="small"
            type="date"
            label="To Date"
            value={filters.toDate || ""}
            onChange={(e) => handleChange("toDate", e.target.value)}
            slotProps={{
              inputLabel: {
                shrink: true,
              },
            }}
            fullWidth
          />
        </Stack>

        {dbDateRange?.minDate && dbDateRange?.maxDate && (
          <Typography
            variant="caption"
            sx={{ color: "#64748b", fontSize: "0.72rem", mt: -0.5 }}
          >
            Available leads data: {formatReadableDate(dbDateRange.minDate)} –{" "}
            {formatReadableDate(dbDateRange.maxDate)}
          </Typography>
        )}
      </Box>

      {/* Footer */}
      <Box
        sx={{
          p: 2.5,
          borderTop: "1px solid #e2e8f0",
          bgcolor: "#ffffff",
        }}
      >
        <Stack direction="row" spacing={1.5}>
          <Button
            variant="outlined"
            fullWidth
            onClick={handleReset}
            startIcon={<RotateCcw size={15} />}
            sx={{
              borderRadius: "10px",
              py: 1,
              borderColor: "#cbd5e1",
              color: "#475569",
              fontWeight: 600,
              textTransform: "none",
              "&:hover": {
                borderColor: "#94a3b8",
                bgcolor: "#f8fafc",
              },
            }}
          >
            Reset
          </Button>

          <Button
            variant="contained"
            fullWidth
            onClick={handleApply}
            startIcon={<Check size={16} />}
            sx={{
              borderRadius: "10px",
              py: 1,
              bgcolor: "#2563eb",
              fontWeight: 600,
              textTransform: "none",
              boxShadow: "0 4px 12px rgba(37, 99, 235, 0.2)",
              "&:hover": {
                bgcolor: "#1d4ed8",
              },
            }}
          >
            Apply Filters
          </Button>
        </Stack>
      </Box>
    </Drawer>
  );
}
