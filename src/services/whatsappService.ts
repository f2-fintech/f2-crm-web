import api from '@/lib/axios';

export type WhatsappDirection = 'OUTBOUND' | 'INBOUND';
export type WhatsappDeliveryMode = 'CLOUD_API' | 'WA_LINK';

export interface WhatsappMessageRecord {
  id?: number;
  phone: string;
  leadMongoId?: string;
  leadId?: string;
  customerName?: string;
  direction: WhatsappDirection;
  templateKey?: string;
  messageText: string;
  mode: WhatsappDeliveryMode;
  status: string;
  waMessageId?: string;
  triggerEvent?: string;
  agentId?: string;
  agentName?: string;
  createdAt: string;
}

export interface WhatsappAutomationRule {
  triggerKey: string;
  label: string;
  enabled: boolean;
  templateText: string;
  sendTrackLoanLink: boolean;
  updatedAt: string;
}

export interface WhatsappConfigStatus {
  configured: boolean;
  mode: WhatsappDeliveryMode;
  trackLoanUrl: string;
}

export interface DispositionWhatsappAutomation {
  ruleKey: string;
  ruleEnabled: boolean;
  mode?: WhatsappDeliveryMode;
  status?: string;
  waUrl?: string;
  renderedMessage?: string;
}

export const whatsappService = {
  async getStatus(): Promise<{ success: boolean } & WhatsappConfigStatus> {
    const { data } = await api.get('/whatsapp/status');
    return data;
  },

  async getConversations(limit = 60): Promise<{
    success: boolean;
    config: WhatsappConfigStatus;
    items: WhatsappMessageRecord[];
  }> {
    const { data } = await api.get('/whatsapp/conversations', {
      params: { limit },
    });
    return data;
  },

  async getMessages(phone?: string, limit = 50): Promise<{
    success: boolean;
    config: WhatsappConfigStatus;
    items: WhatsappMessageRecord[];
  }> {
    const { data } = await api.get('/whatsapp/messages', {
      params: { ...(phone ? { phone } : {}), limit },
    });
    return data;
  },

  async sendMessage(payload: {
    phone: string;
    message?: string;
    templateKey?: string;
    customerName?: string;
    leadMongoId?: string;
    leadId?: string;
    loanType?: string;
    triggerEvent?: string;
  }): Promise<{
    success: boolean;
    mode: WhatsappDeliveryMode;
    status: string;
    waUrl: string;
    renderedMessage: string;
    record: WhatsappMessageRecord;
  }> {
    const { data } = await api.post('/whatsapp/send', payload);
    return data;
  },

  async logInboundReply(payload: {
    phone: string;
    message: string;
    customerName?: string;
    leadMongoId?: string;
  }) {
    const { data } = await api.post('/whatsapp/inbound-log', payload);
    return data;
  },

  async getRules(): Promise<{
    success: boolean;
    config: WhatsappConfigStatus;
    rules: WhatsappAutomationRule[];
  }> {
    const { data } = await api.get('/whatsapp/rules');
    return data;
  },

  async updateRule(payload: {
    triggerKey: string;
    enabled: boolean;
    templateText: string;
    sendTrackLoanLink?: boolean;
  }): Promise<{ success: boolean; rule: WhatsappAutomationRule }> {
    const { data } = await api.patch('/whatsapp/rules', payload);
    return data;
  },
};
