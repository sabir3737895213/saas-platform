import { apiClient } from "./api-client";
import type { WhatsAppSession } from "@shared/schema";

export const whatsappService = {
  getSession: (): Promise<WhatsAppSession | null> =>
    apiClient.get("/api/session").then(r => r.json()),

  connect: (): Promise<WhatsAppSession> =>
    apiClient.post("/api/session/connect", {}).then(r => r.json()),

  disconnect: (): Promise<WhatsAppSession> =>
    apiClient.post("/api/session/disconnect", {}).then(r => r.json()),
};
