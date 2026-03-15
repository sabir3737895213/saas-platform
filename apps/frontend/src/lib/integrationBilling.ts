export const INTEGRATION_MONTHLY_EUR = 7;

export interface IntegrationStatus {
  name: string;
  label: string;
  available: boolean;
  connected: boolean;
  connectedAt: string | null;
}

export interface IntegrationStatusResponse {
  integrations: IntegrationStatus[];
  activeCount: number;
  monthlyEur: number;
}
