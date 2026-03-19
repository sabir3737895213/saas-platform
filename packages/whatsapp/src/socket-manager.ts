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
  simulated?: boolean;
}

export declare interface WhatsAppSocketManager {
  on(event: "qr", listener: (qrDataUrl: string) => void): this;
  on(event: "connected", listener: (phone: string) => void): this;
  on(event: "disconnected", listener: () => void): this;
  on(event: "message", listener: (msg: WAMessage) => void): this;
}

/** Raw QR strings keyed by tenantId — used by /whatsapp/qr endpoint */
export const rawQrCodes = new Map<string, string>();

const IS_DEV = process.env.NODE_ENV !== "production";

export class WhatsAppSocketManager extends EventEmitter {
  private tenantId: string;
  private state: WAConnectionState = { connected: false };
  private socket: any = null;
  private connecting = false;
  private reconnectScheduled = false;
  private simulating = false;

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
    return this.connecting || this.reconnectScheduled || this.simulating;
  }

  getStatus(): "CONNECTED" | "WAITING_FOR_SCAN" | "RECONNECTING" | "DISCONNECTED" {
    if (this.state.connected) return "CONNECTED";
    if (rawQrCodes.has(this.tenantId) || this.state.qrCode) return "WAITING_FOR_SCAN";
    if (this.connecting || this.reconnectScheduled || this.simulating) return "RECONNECTING";
    return "DISCONNECTED";
  }

  async connect(): Promise<void> {
    if (this.socket || this.connecting || this.simulating) {
      console.log(`[WhatsApp] Tenant ${this.tenantId} — socket already active or simulating, skipping re-connect`);
      return;
    }

    this.connecting = true;

    try {
      const baileys = await import("@whiskeysockets/baileys").catch(() => null);
      if (!baileys) {
        console.warn("[WhatsApp] @whiskeysockets/baileys not available — using simulator");
        this.connecting = false;
        await this._simulateConnect();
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
        browser: ["Chrome", "Chrome", "124.0.0.0"],
        connectTimeoutMs: 30_000,
        defaultQueryTimeoutMs: undefined,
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
          const isAtnRejection = closeError?.data?.location === "atn";
          const shouldReconnect = statusCode !== DisconnectReason.loggedOut && !isAtnRejection;

          console.log(
            `[WhatsApp] Tenant ${this.tenantId} — connection closed. code=${statusCode ?? "?"} err=${closeError?.message ?? "unknown"} atn=${isAtnRejection} reconnect=${shouldReconnect}`
          );

          this.state = { connected: false };
          this.socket = null;
          this.emit("disconnected");

          if (isAtnRejection) {
            if (IS_DEV) {
              console.warn(
                `[WhatsApp] Tenant ${this.tenantId} — atn/405: WhatsApp rejected this IP (datacenter). DEV mode: starting simulator.`
              );
              this._simulateConnect().catch(() => {});
            } else {
              console.error(
                `[WhatsApp] Tenant ${this.tenantId} — atn/405: WhatsApp rejected this IP in PRODUCTION. Use a non-datacenter IP.`
              );
              this.state = {
                connected: false,
                error: "WhatsApp auth rejected (atn/405). Ensure your server uses a non-datacenter IP.",
              };
            }
            return;
          }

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

  /**
   * Requests a WhatsApp pairing code for the given phone number.
   * - Starts a session if none is active (idempotent with connect())
   * - Polls up to 15s for the Baileys socket to be created
   * - Calls socket.requestPairingCode(digits) — Baileys handles WS readiness internally
   * - Returns the 8-character code string (e.g. "ABCD-1234")
   * - Throws if already CONNECTED or socket never becomes ready
   */
  async requestPairingCode(phoneNumber: string): Promise<string> {
    // A simulated session has no real Baileys socket — only state flags.
    // Safely clear it so a real pairing attempt can proceed.
    // Real connected sessions (simulated === false) are NOT cleared here.
    if (this.state.connected && this.state.simulated) {
      await this.disconnect();
    }

    if (this.state.connected) {
      throw new Error("Already connected — disconnect first to re-pair");
    }

    const digits = phoneNumber.replace(/[^\d]/g, "");
    if (!digits || digits.length < 7) {
      throw new Error("Invalid phone number — include country code, digits only (e.g. 15551234567)");
    }

    // Start a session if not already in progress
    if (!this.socket && !this.connecting && !this.simulating) {
      this.connect().catch((err: any) =>
        console.error(`[WhatsApp] requestPairingCode connect error:`, err.message)
      );
    }

    // Poll up to 15s for Baileys socket to be assigned inside connect()
    const deadline = Date.now() + 15_000;
    while (!this.socket) {
      if (Date.now() > deadline) {
        throw new Error("Socket not ready — check your connection and try again");
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    // Baileys handles WS readiness internally in requestPairingCode
    const code: string = await this.socket.requestPairingCode(digits);
    console.log(`[WhatsApp] Tenant ${this.tenantId} — pairing code issued for ${digits}`);
    return code;
  }

  async disconnect(): Promise<void> {
    rawQrCodes.delete(this.tenantId);
    this.connecting = false;
    this.simulating = false;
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
    this.simulating = true;
    try {
      const simulatedRaw = "WhatsDash-DEV-SIM-" + this.tenantId;
      rawQrCodes.set(this.tenantId, simulatedRaw);
      const qrcodeLib = await import("qrcode").catch(() => null);
      const qrDataUrl = qrcodeLib
        ? await (qrcodeLib as any).default.toDataURL(simulatedRaw)
        : simulatedRaw;
      this.state = { connected: false, qrCode: qrDataUrl, simulated: true };
      this.emit("qr", qrDataUrl);
      await new Promise((r) => setTimeout(r, 20000));
      if (!this.simulating) return;
      // Guard: a real connection.update "open" may have fired while we were waiting.
      // If this.state is already a real (non-simulated) connected session, do not override it.
      if (this.state.connected && !this.state.simulated) {
        console.log(`[WhatsApp] Tenant ${this.tenantId} — real session detected during sim countdown, cancelling simulation override`);
        return;
      }
      rawQrCodes.delete(this.tenantId);
      this.state = { connected: true, phone: "[DEV] +1 (555) 234-5678", simulated: true };
      this.emit("connected", "[DEV] +1 (555) 234-5678");
    } finally {
      this.simulating = false;
    }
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
