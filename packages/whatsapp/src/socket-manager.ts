import EventEmitter from "events";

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
  on(event: "qr", listener: (qrDataUrl: string) => void): this;
  on(event: "connected", listener: (phone: string) => void): this;
  on(event: "disconnected", listener: () => void): this;
  on(event: "message", listener: (msg: WAMessage) => void): this;
}

/** Raw QR strings keyed by tenantId — used by /whatsapp/qr endpoint */
export const rawQrCodes = new Map<string, string>();

export class WhatsAppSocketManager extends EventEmitter {
  private tenantId: string;
  private state: WAConnectionState = { connected: false };
  private socket: any = null;
  private connecting = false;
  private reconnectScheduled = false;

  constructor(tenantId: string) {
    super();
    this.tenantId = tenantId;
  }

  get connectionState(): WAConnectionState {
    return { ...this.state };
  }

  getSocket(): any {
    return this.socket;
  }

  isConnecting(): boolean {
    return this.connecting || this.reconnectScheduled;
  }

  getStatus(): "CONNECTED" | "WAITING_FOR_SCAN" | "RECONNECTING" | "DISCONNECTED" {
    if (this.state.connected) return "CONNECTED";
    if (rawQrCodes.has(this.tenantId) || this.state.qrCode) return "WAITING_FOR_SCAN";
    if (this.connecting || this.reconnectScheduled) return "RECONNECTING";
    return "DISCONNECTED";
  }

  async connect(): Promise<void> {
    if (this.socket || this.connecting) {
      console.log(`[WhatsApp] Tenant ${this.tenantId} — socket already active, skipping re-connect`);
      return;
    }

    this.connecting = true;

    try {
      const baileys = await import("@whiskeysockets/baileys").catch(() => null);
      if (!baileys) {
        console.warn("[WhatsApp] @whiskeysockets/baileys not available — using simulator");
        await this._simulateConnect();
        this.connecting = false;
        return;
      }

      const { default: makeWASocket, DisconnectReason, useMultiFileAuthState } = baileys as any;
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
          rawQrCodes.set(this.tenantId, qr);
          const qrcodeLib = await import("qrcode").catch(() => null);
          const qrDataUrl = qrcodeLib ? await qrcodeLib.default.toDataURL(qr) : qr;
          this.state = { connected: false, qrCode: qrDataUrl };
          this.emit("qr", qrDataUrl);
        }

        if (connection === "open") {
          rawQrCodes.delete(this.tenantId);
          this.connecting = false;
          const phone = this.socket.user?.id?.split(":")[0] ?? "unknown";
          this.state = { connected: true, phone };
          this.emit("connected", phone);
        }

        if (connection === "close") {
          rawQrCodes.delete(this.tenantId);
          this.connecting = false;
          const closeError = lastDisconnect?.error as any;
          const statusCode = closeError?.output?.statusCode;
          const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
          console.log(
            `[WhatsApp] Tenant ${this.tenantId} — connection closed. code=${statusCode ?? "?"} err=${closeError?.message ?? closeError ?? "unknown"} reconnect=${shouldReconnect}`
          );
          this.state = { connected: false };
          this.socket = null;
          this.emit("disconnected");
          if (shouldReconnect) {
            this.reconnectScheduled = true;
            console.log(`[WhatsApp] Tenant ${this.tenantId} — reconnecting in 5s...`);
            setTimeout(() => {
              this.reconnectScheduled = false;
              this.connect();
            }, 5000);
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
            if (!body.trim()) continue;
            this.emit("message", {
              from: msg.key.remoteJid ?? "",
              body,
              timestamp: (msg.messageTimestamp as number) ?? Date.now() / 1000,
            });
          }
        }
      });
    } catch (err: any) {
      this.connecting = false;
      this.socket = null;
      console.error(`[WhatsApp] Tenant ${this.tenantId} connect error:`, err.message);
      this.state = { connected: false, error: err.message };
      this.emit("disconnected");
    }
  }

  async disconnect(): Promise<void> {
    rawQrCodes.delete(this.tenantId);
    this.connecting = false;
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

  async sendPresenceUpdate(type: "composing" | "paused" | "available", jid: string): Promise<void> {
    if (!this.socket || !this.state.connected) return;
    await this.socket.sendPresenceUpdate(type, jid);
  }

  private async _simulateConnect(): Promise<void> {
    const simulatedRaw = "SIMULATED_QR_STRING_" + this.tenantId;
    rawQrCodes.set(this.tenantId, simulatedRaw);
    this.state = { connected: false, qrCode: "SIMULATED_QR" };
    this.emit("qr", "SIMULATED_QR");
    await new Promise((r) => setTimeout(r, 6000));
    rawQrCodes.delete(this.tenantId);
    this.state = { connected: true, phone: "+1 (555) 234-5678" };
    this.emit("connected", "+1 (555) 234-5678");
  }
}

// ── Global registry ─────────────────────────────────────────────────────────────
const registry = new Map<string, WhatsAppSocketManager>();

export function getSocketManager(tenantId: string): WhatsAppSocketManager {
  if (!registry.has(tenantId)) {
    registry.set(tenantId, new WhatsAppSocketManager(tenantId));
  }
  return registry.get(tenantId)!;
}

/**
 * Gets-or-creates a manager AND starts connect() if the socket is not yet active.
 * Safe to call on every QR poll — will NOT spawn a new socket if one already exists.
 */
export function getOrCreateSession(tenantId: string): WhatsAppSocketManager {
  const manager = getSocketManager(tenantId);
  if (!manager.getSocket() && !manager.isConnecting()) {
    manager.connect().catch((err: any) =>
      console.error(`[WhatsApp] getOrCreateSession error:`, err.message)
    );
  }
  return manager;
}

/**
 * Returns the manager for a tenant if it exists AND is connected.
 * Used by campaign worker to send messages.
 */
export function getSession(tenantId: string): WhatsAppSocketManager | null {
  const manager = registry.get(tenantId);
  if (!manager || !manager.connectionState.connected) return null;
  return manager;
}

export function removeSocketManager(tenantId: string): void {
  const manager = registry.get(tenantId);
  if (manager) {
    manager.disconnect().catch(() => {});
    registry.delete(tenantId);
  }
}
