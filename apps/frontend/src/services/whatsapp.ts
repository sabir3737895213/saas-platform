import { apiClient } from "./api-client";
import type { WhatsAppSession } from "@shared/schema";

export const whatsappService = {
  getSession: (): Promise<WhatsAppSession | null> =>
    apiClient.get("/api/tenant/session").then(r => r.json()),

  connect: (): Promise<WhatsAppSession> =>
    apiClient.post("/api/tenant/session/connect", {}).then(r => r.json()),

  disconnect: (): Promise<WhatsAppSession> =>
    apiClient.post("/api/tenant/session/disconnect", {}).then(r => r.json()),
};
