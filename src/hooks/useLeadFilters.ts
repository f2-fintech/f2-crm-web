"use client";

import { useState } from "react";

export interface LeadFilterState {
  search: string;
  status: string;
  omsTicketStatus: string;
  leadSource: string;
  omsLeadType: string;
  omsProvider: string;
  loanType: string;
  city: string;
  omsAppliedByName: string;
  assignedTo: string;
  minAmount: string;
  maxAmount: string;
  fromDate: string;
  toDate: string;
}

const INITIAL_FILTERS: LeadFilterState = {
  search: "",
  status: "",
  omsTicketStatus: "",
  leadSource: "",
  omsLeadType: "",
  omsProvider: "",
  loanType: "",
  city: "",
  omsAppliedByName: "",
  assignedTo: "",
  minAmount: "",
  maxAmount: "",
  fromDate: "",
  toDate: "",
};

export default function useLeadFilters() {
  const [filters, setFilters] = useState<LeadFilterState>(INITIAL_FILTERS);

  const updateFilter = (field: string, value: any) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  return {
    filters,
    setFilters,
    updateFilter,
    resetFilters,
  };
}