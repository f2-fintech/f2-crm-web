import api from '@/lib/axios';
import type { DispositionWhatsappAutomation } from './whatsappService';

export type PowerDispositionCode =
  | 'INTERESTED'
  | 'CALLBACK'
  | 'RNR'
  | 'BUSY'
  | 'DOCS_PENDING'
  | 'NOT_INTERESTED'
  | 'WRONG_NUMBER';

export interface PowerDialDispositionRecord {
  id?: number;
  phone: string;
  leadMongoId?: string;
  leadId?: string;
  customerName?: string;
  disposition: PowerDispositionCode;
  remarks?: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  source?: string;
  dialMode?: string;
  agentId?: string;
  agentName?: string;
  createdAt: string;
}

export interface PowerQueueItem {
  queueKey: string;
  source: 'leads' | 'followups';
  leadMongoId?: string;
  leadId?: string;
  followUpMongoId?: string;
  followUpId?: string;
  customerName: string;
  phone: string;
  city?: string;
  loanType?: string;
  loanAmount?: number;
  status: string;
  omsTicketId?: number | null;
  omsTicketStatus?: string;
  leadSource?: string;
  assignedToId?: string;
  assignedToName?: string;
  followUpDate?: string;
  followUpTime?: string;
  lastDisposition?: PowerDialDispositionRecord | null;
}

export interface PowerQueueQuery {
  source?: 'leads' | 'followups';
  status?: string;
  search?: string;
  limit?: number;
}

export interface ClickToCallPayload {
  phone: string;
  customerName?: string;
  leadMongoId?: string;
  leadId?: string;
  source?: string;
}

export interface ClickToCallResponse {
  success: boolean;
  mode: 'DIALER_API' | 'TEL_LINK';
  phone: string;
  telUri: string;
  message?: string;
  providerResponse?: string;
}

export interface SubmitDispositionPayload {
  phone: string;
  disposition: PowerDispositionCode;
  remarks?: string;
  customerName?: string;
  leadMongoId?: string;
  leadId?: string;
  followUpDate?: string;
  followUpTime?: string;
  updateLeadStatus?: boolean;
  source?: string;
  dialMode?: string;
}

export interface SubmitDispositionResponse {
  success: boolean;
  record: PowerDialDispositionRecord;
  leadMatched: boolean;
  leadUpdated: boolean;
  newLeadStatus: string | null;
  followUpCreated: boolean;
  followUpId: string | null;
  whatsappAutomation?: DispositionWhatsappAutomation | null;
}

export const powerDialerService = {
  async getQueue(
    params: PowerQueueQuery = {},
  ): Promise<{
    success: boolean;
    source: string;
    total: number;
    items: PowerQueueItem[];
  }> {
    const { data } = await api.get('/power-dialer/queue', { params });
    return data;
  },

  async triggerClickToCall(
    payload: ClickToCallPayload,
  ): Promise<ClickToCallResponse> {
    const { data } = await api.post('/power-dialer/click-to-call', payload);
    return data;
  },

  async submitDisposition(
    payload: SubmitDispositionPayload,
  ): Promise<SubmitDispositionResponse> {
    const { data } = await api.post('/power-dialer/disposition', payload);
    return data;
  },

  async getHistory(
    phone?: string,
    limit = 25,
  ): Promise<{ success: boolean; items: PowerDialDispositionRecord[] }> {
    const { data } = await api.get('/power-dialer/history', {
      params: { phone, limit },
    });
    return data;
  },
};
