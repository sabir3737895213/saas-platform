export const INTEGRATION_MONTHLY_EUR = 7;

export interface IntegrationStatus {
  name: string;
  label: string;
  available: boolean;
  connected: boolean;
  connectedAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  errorCount: number;
}

export interface IntegrationStatusResponse {
  integrations: IntegrationStatus[];
  activeCount: number;
  monthlyEur: number;
}

export interface IntegrationLog {
  id: string;
  tenantId: string;
  integrationName: string;
  eventType: string;
  status: string;
  message: string | null;
  durationMs: number | null;
  createdAt: string;
}
