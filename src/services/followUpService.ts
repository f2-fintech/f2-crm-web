import api from '@/lib/axios';

export type FollowUpMode = 'CALL' | 'WHATSAPP' | 'EMAIL' | 'SMS' | 'MEETING';
export type FollowUpStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'MISSED'
  | 'RESCHEDULED'
  | 'CANCELLED';
export type FollowUpPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export interface FollowUpLeadRef {
  _id: string;
  leadId?: string;
  fullName?: string;
  phone?: string;
  loanType?: string;
  loanAmount?: number;
  status?: string;
  omsTicketStatus?: string;
  city?: string;
}

export interface FollowUpUserRef {
  _id: string;
  firstName?: string;
  lastName?: string;
  employeeId?: string;
}

export type FollowUpSourceType =
  | 'CRM'
  | 'NOTION'
  | 'POWER_DIALER'
  | 'DIALER_CDR';

export interface FollowUpRecord {
  _id: string;
  followUpId: string;
  source?: FollowUpSourceType;
  isVirtual?: boolean;
  dispositionBadge?: string;
  sheetTitle?: string;
  teamName?: string;
  leadId?: FollowUpLeadRef | string | null;
  assignedTo?: FollowUpUserRef | string | null;
  followUpDate: string;
  followUpTime?: string;
  mode: FollowUpMode;
  status: FollowUpStatus;
  priority: FollowUpPriority;
  remarks?: string;
  nextFollowUpDate?: string;
  createdAt?: string;
}

export interface FollowUpDashboardStats {
  totalFollowUps: number;
  pendingFollowUps: number;
  completedFollowUps: number;
  missedFollowUps: number;
  rescheduledFollowUps: number;
  cancelledFollowUps: number;
  overdueTotal: number;
  todayPendingCount: number;
  upcomingPendingCount: number;
  sourceCounts?: {
    crm: number;
    notion: number;
    powerDialer: number;
    dialerCdr: number;
  };
  insights: Array<{
    title: string;
    metric: string | number;
    explanation: string;
    severity?: 'info' | 'warning' | 'critical' | 'success';
  }>;
}

export interface CreateFollowUpPayload {
  leadId: string;
  assignedTo?: string;
  followUpDate: string;
  followUpTime: string;
  mode: FollowUpMode;
  priority: FollowUpPriority;
  remarks?: string;
}

export const followUpService = {
  async getAll(params: Record<string, unknown> = {}): Promise<{
    success: boolean;
    data: FollowUpRecord[];
    pagination?: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const { data } = await api.get('/follow-ups', {
      params: { limit: 200, sortBy: 'followUpDate', sortOrder: 'asc', ...params },
    });
    return data;
  },

  async getStats(): Promise<{ success: boolean; data: FollowUpDashboardStats }> {
    const { data } = await api.get('/follow-ups/dashboard/stats');
    return data;
  },

  async create(payload: CreateFollowUpPayload) {
    const { data } = await api.post('/follow-ups', payload);
    return data;
  },

  async update(id: string, payload: Partial<CreateFollowUpPayload> & { status?: FollowUpStatus }) {
    const { data } = await api.patch(`/follow-ups/${id}`, payload);
    return data;
  },

  async changeStatus(id: string, status: FollowUpStatus) {
    const { data } = await api.patch(`/follow-ups/${id}/status`, { status });
    return data;
  },

  async remove(id: string) {
    const { data } = await api.delete(`/follow-ups/${id}`);
    return data;
  },

  async getSelectableLeads(search?: string): Promise<FollowUpLeadRef[]> {
    const { data } = await api.get('/leads', {
      params: { page: 1, limit: 50, ...(search ? { search } : {}) },
    });
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.leads)) return data.leads;
    return [];
  },
};
