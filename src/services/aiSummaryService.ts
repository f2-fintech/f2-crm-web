import api from '@/lib/axios';

export type CallSentiment = 'HOT' | 'WARM' | 'COLD' | 'NOT_INTERESTED';

export interface CallQaBreakdown {
  greeting: number;
  clarity: number;
  discovery: number;
  objectionHandling: number;
  closing: number;
}

export interface CallLoanDetailsMentioned {
  loanType?: string;
  amount?: string;
  lender?: string;
  urgency?: string;
}

export interface CallInsightData {
  logId: string;
  phone: string;
  customerName?: string;
  agentName?: string;
  duration?: string;
  recordingPath?: string;
  detectedLanguage: string;
  sentiment: CallSentiment;
  sentimentReason: string;
  qaScore: number;
  qaBreakdown: CallQaBreakdown;
  coachingTip: string;
  summaryBullets: string[];
  nextBestAction: string;
  loanDetailsMentioned: CallLoanDetailsMentioned;
  transcript: string;
  modelUsed: string;
  analyzedAt: string;
}

export interface CallInsightSummaryBadge {
  sentiment: CallSentiment;
  qaScore: number;
  headline: string;
  analyzedAt: string;
}

export interface AnalyzeCallPayload {
  logId: string;
  recordingPath: string;
  phone?: string;
  customerName?: string;
  agentName?: string;
  duration?: string;
  disposition?: string;
  subDisposition?: string;
  forceRefresh?: boolean;
}

export interface Caller360LeadRecord {
  id?: string;
  leadId?: string;
  fullName?: string;
  phone?: string;
  city?: string;
  loanType?: string;
  loanAmount?: number | string;
  status?: string;
  leadSource?: string;
  omsTicketId?: string | null;
  omsTicketStatus?: string;
  omsApprovedAmount?: number | string;
  assignedToName?: string;
  updatedAt?: string;
}

export interface Caller360RowRecord {
  id: string;
  fileName: string;
  sheetName: string;
  folderPath?: string;
  rowNum: number;
  customerName?: string;
  phone?: string;
  lender?: string;
  loanAmount?: string;
  status?: string;
  city?: string;
  pan?: string;
  rawRow?: Record<string, unknown>;
}

export interface Caller360PastInsight {
  logId: string;
  agentName?: string;
  duration?: string;
  sentiment: CallSentiment;
  qaScore: number;
  summaryBullets: string[];
  nextBestAction: string;
  analyzedAt: string;
}

export interface Caller360Response {
  success: boolean;
  phone: string;
  summary: {
    crmLeadsCount: number;
    misMatchesCount: number;
    driveMatchesCount: number;
    pastAiInsightsCount: number;
  };
  crmLeads: Caller360LeadRecord[];
  misRecords: Caller360RowRecord[];
  driveRecords: Caller360RowRecord[];
  pastInsights: Caller360PastInsight[];
}

export const aiSummaryService = {
  async analyzeCall(
    payload: AnalyzeCallPayload,
  ): Promise<{ success: boolean; cached: boolean; insight: CallInsightData }> {
    const { data } = await api.post('/ai-summary/analyze-call', payload, {
      timeout: 120000,
    });
    return data;
  },

  async getCallInsight(
    logId: string,
  ): Promise<{ success: boolean; found: boolean; insight: CallInsightData | null }> {
    const { data } = await api.get(`/ai-summary/call-insight/${encodeURIComponent(logId)}`);
    return data;
  },

  async getCallInsightsBatch(
    logIds: string[],
  ): Promise<{ success: boolean; insights: Record<string, CallInsightSummaryBadge> }> {
    if (!logIds.length) {
      return { success: true, insights: {} };
    }
    const { data } = await api.post('/ai-summary/call-insights/batch', { logIds });
    return data;
  },

  async getCaller360(phone: string): Promise<Caller360Response> {
    const { data } = await api.get('/ai-summary/caller-360', {
      params: { phone },
    });
    return data;
  },
};
