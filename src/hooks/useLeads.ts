"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/axios";

export interface LeadFilters {
  search?: string;
  status?: string;
  omsTicketStatus?: string;
  leadSource?: string;
  omsLeadType?: string;
  omsProvider?: string;
  loanType?: string;
  city?: string;
  omsAppliedByName?: string;
  assignedTo?: string;
  minAmount?: string | number;
  maxAmount?: string | number;
  fromDate?: string;
  toDate?: string;
}

export interface LeadFilterOptions {
  statuses: string[];
  omsTicketStatuses: string[];
  leadSources: string[];
  omsLeadTypes: string[];
  omsProviders: string[];
  loanTypes: string[];
  cities: string[];
  appliedByNames: string[];
  assignedUsers: Array<{ _id: string; name: string }>;
  hasAmountRange: boolean;
  dateRange?: {
    minDate: string | null;
    maxDate: string | null;
  };
}

export default function useLeads() {
  const [loading, setLoading] = useState(false);

  const [leads, setLeads] = useState<any[]>([]);

  const [error, setError] = useState("");

  const [page, setPage] = useState(1);

  const [limit, setLimit] = useState(10);

  const [total, setTotal] = useState(0);

  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");

  const [filters, setFilters] =
    useState<LeadFilters>({});

  const getLeads = useCallback(async () => {
    try {
      setLoading(true);

      setError("");

      const params: any = {
        page,
        limit,
      };

      if (search) params.search = search;

      Object.entries(filters).forEach(
        ([key, value]) => {
          if (
            value !== undefined &&
            value !== "" &&
            value !== null
          ) {
            params[key] = value;
          }
        }
      );

      const response = await api.get(
        "/leads",
        {
          params,
        }
      );

      const result = response.data;

      setLeads(result.data || []);

      setTotal(
        result.pagination?.total || 0
      );

      setTotalPages(
        result.pagination?.totalPages || 1
      );
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          "Failed to fetch leads"
      );
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    search,
    filters,
  ]);
    // ==========================================
  // Refresh
  // ==========================================

  const refresh = async () => {
    await getLeads();
  };

  // ==========================================
  // Pagination
  // ==========================================

  const changePage = (
    newPage: number,
  ) => {
    setPage(newPage);
  };

  const changeLimit = (
    newLimit: number,
  ) => {
    setLimit(newLimit);

    setPage(1);
  };

  // ==========================================
  // Search
  // ==========================================

  const changeSearch = (
    value: string,
  ) => {
    setSearch(value);

    setPage(1);
  };

  // ==========================================
  // Filters
  // ==========================================

  const applyFilters = (
    values: LeadFilters,
  ) => {
    setFilters(values);

    setPage(1);
  };

  const resetFilters = () => {
    setFilters({});

    setSearch("");

    setPage(1);
  };

  // ==========================================
  // Delete Lead
  // ==========================================

  const deleteLead = async (
    id: string,
  ) => {
    try {
      await api.delete(
        `/leads/${id}`,
      );

      await refresh();

      return true;
    } catch (err: any) {
      setError(
        err?.response?.data
          ?.message ??
          "Failed to delete lead",
      );

      return false;
    }
  };

  // ==========================================
  // Dashboard
  // ==========================================

  const getDashboardStats =
    useCallback(async (customFilters?: LeadFilters) => {
      try {
        const params: Record<string, any> = {};
        if (customFilters) {
          Object.entries(customFilters).forEach(([key, value]) => {
            if (value !== undefined && value !== "" && value !== null) {
              params[key] = value;
            }
          });
        }
        const response =
          await api.get(
            "/leads/dashboard/stats",
            { params },
          );

        return response.data.data;
      } catch {
        return null;
      }
    }, []);

  const getFilterOptions =
    useCallback(async (): Promise<LeadFilterOptions | null> => {
      try {
        const response = await api.get("/leads/filter-options");
        return response.data;
      } catch {
        return null;
      }
    }, []);
      // ==========================================
  // Initial Load
  // ==========================================

  useEffect(() => {
    getLeads();
  }, [getLeads]);

  // ==========================================
  // Return
  // ==========================================

  return {
    // Data
    leads,
    loading,
    error,

    // Pagination
    page,
    limit,
    total,
    totalPages,

    // Search
    search,

    // Filters
    filters,

    // Setters
    setPage,
    setLimit,
    setSearch,
    setFilters,
    setLoading,

    // Methods
    refresh,
    getLeads,
    deleteLead,

    changePage,
    changeLimit,
    changeSearch,

    applyFilters,
    resetFilters,

    getDashboardStats,
    getFilterOptions,
  };
}