export const INTEGRATION_MONTHLY_EUR = 7;

export interface IntegrationBillingDef {
  name: string;
  connected: boolean;
}

export const INTEGRATIONS_BILLING_CONFIG: IntegrationBillingDef[] = [
  { name: "Shopify",       connected: false },
  { name: "Stripe",        connected: false },
  { name: "Slack",         connected: false },
  { name: "HubSpot",       connected: false },
  { name: "Google Sheets", connected: false },
  { name: "Zapier",        connected: false },
];

export function getActiveIntegrationCount(): number {
  return INTEGRATIONS_BILLING_CONFIG.filter((i) => i.connected).length;
}

export function getMonthlyIntegrationCost(): number {
  return getActiveIntegrationCount() * INTEGRATION_MONTHLY_EUR;
}
