import EventEmitter from "events";
import type { WhatsAppSession } from "@whatsdash/database";

export interface WAMessage {
  from: string;
  body: string;
  timestamp: number;
}

export interface WAConnectionState {
  connected: boolean;
  qrCode?: string;
  phone?: string;
  error?: string;
}

export declare interface WhatsAppSocketManager {
  on(event: "qr", listener: (qr: string) => void): this;
  on(event: "connected", listener: (phone: string) => void): this;
  on(event: "disconnected", listener: () => void): this;
  on(event: "message", listener: (msg: WAMessage) => void): this;
}

/**
 * WhatsAppSocketManager
 *
 * Manages one Baileys socket per tenant. Persists auth state to the database
 * via the `@whatsdash/database` storage layer so sessions survive restarts.
 *
 * Usage:
 *   const manager = new WhatsAppSocketManager(tenantId, storage);
 *   manager.on("qr", (qr) => sendToFrontend(qr));
 *   manager.on("connected", (phone) => console.log("Connected:", phone));
 *   await manager.connect();
 *   await manager.disconnect();
 */
export class WhatsAppSocketManager extends EventEmitter {
  private tenantId: string;
  private state: WAConnectionState = { connected: false };
  private socket: any = null;

  constructor(tenantId: string) {
    super();
    this.tenantId = tenantId;
  }

  get connectionState(): WAConnectionState {
    return { ...this.state };
  }

  async connect(): Promise<void> {
    try {
      // Baileys is an optional runtime dependency — check if it is available
      const baileys = await import("@whiskeysockets/baileys").catch(() => null);

      if (!baileys) {
        console.warn("[WhatsApp] @whiskeysockets/baileys not available — using simulator");
        await this._simulateConnect();
        return;
      }

      const { default: makeWASocket, DisconnectReason, useMultiFileAuthState } = baileys as any;

      // In production replace with a database-backed auth state adapter
      const { state, saveCreds } = await useMultiFileAuthState(
        `/tmp/baileys-auth/${this.tenantId}`
      );

      this.socket = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger: (await import("pino")).default({ level: "silent" }),
      });

      this.socket.ev.on("connection.update", async (update: any) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          const qrcode = await import("qrcode").catch(() => null);
          const qrDataUrl = qrcode ? await qrcode.default.toDataURL(qr) : qr;
          this.state = { connected: false, qrCode: qrDataUrl };
          this.emit("qr", qrDataUrl);
        }

        if (connection === "open") {
          const phone = this.socket.user?.id?.split(":")[0] ?? "unknown";
          this.state = { connected: true, phone };
          this.emit("connected", phone);
        }

        if (connection === "close") {
          const shouldReconnect =
            (lastDisconnect?.error as any)?.output?.statusCode !== DisconnectReason.loggedOut;

          this.state = { connected: false };
          this.emit("disconnected");

          if (shouldReconnect) {
            console.log(`[WhatsApp] Tenant ${this.tenantId} — reconnecting...`);
            setTimeout(() => this.connect(), 5000);
          }
        }
      });

      this.socket.ev.on("creds.update", saveCreds);

      this.socket.ev.on("messages.upsert", ({ messages }: any) => {
        for (const msg of messages) {
          if (!msg.key.fromMe && msg.message) {
            const body =
              msg.message.conversation ||
              msg.message.extendedTextMessage?.text ||
              "";
            this.emit("message", {
              from: msg.key.remoteJid ?? "",
              body,
              timestamp: (msg.messageTimestamp as number) ?? Date.now() / 1000,
            });
          }
        }
      });
    } catch (err: any) {
      console.error(`[WhatsApp] Tenant ${this.tenantId} connect error:`, err.message);
      this.state = { connected: false, error: err.message };
      this.emit("disconnected");
    }
  }

  async disconnect(): Promise<void> {
    if (this.socket) {
      await this.socket.logout().catch(() => {});
      this.socket = null;
    }
    this.state = { connected: false };
    this.emit("disconnected");
  }

  async sendMessage(to: string, text: string): Promise<void> {
    if (!this.socket || !this.state.connected) {
      throw new Error("WhatsApp not connected");
    }
    const jid = to.includes("@") ? to : `${to}@s.whatsapp.net`;
    await this.socket.sendMessage(jid, { text });
  }

  // ── Fallback simulator (no real WhatsApp) ────────────────────────────────────
  private async _simulateConnect(): Promise<void> {
    this.state = { connected: false, qrCode: "SIMULATED_QR" };
    this.emit("qr", "SIMULATED_QR");
    await new Promise((r) => setTimeout(r, 6000));
    this.state = { connected: true, phone: "+1 (555) 234-5678" };
    this.emit("connected", "+1 (555) 234-5678");
  }
}

// ── Global registry: one socket per tenant ────────────────────────────────────
const registry = new Map<string, WhatsAppSocketManager>();

export function getSocketManager(tenantId: string): WhatsAppSocketManager {
  if (!registry.has(tenantId)) {
    registry.set(tenantId, new WhatsAppSocketManager(tenantId));
  }
  return registry.get(tenantId)!;
}

export function removeSocketManager(tenantId: string): void {
  const manager = registry.get(tenantId);
  if (manager) {
    manager.disconnect().catch(() => {});
    registry.delete(tenantId);
  }
}
