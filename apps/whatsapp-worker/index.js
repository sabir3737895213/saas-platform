import express from "express";
import axios from "axios";
import QRCode from "qrcode";
import pino from "pino";
import { makeWASocket, DisconnectReason, useMultiFileAuthState } from "@whiskeysockets/baileys";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";

const logger = pino({ level: "silent" });
const app = express();
app.use(express.json());

const PORT = parseInt(process.env.PORT ?? "4000", 10);
const SAAS_BASE_URL = (process.env.SAAS_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const WORKER_SECRET = process.env.WORKER_SECRET ?? "";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Session registry
 * sessions.get(tenantId) = {
 *   sock: WASocket | null,
 *   connecting: boolean,
 *   reconnectScheduled: boolean,
 *   status: "DISCONNECTED" | "CONNECTING" | "WAITING_FOR_SCAN" | "CONNECTED",
 *   qrRaw: string | null,
 *   qrDataUrl: string | null,
 *   phone: string | null,
 *   updatedAt: number,
 * }
 */
const sessions = new Map();

function getSession(tenantId) {
  if (!sessions.has(tenantId)) {
    sessions.set(tenantId, {
      sock: null,
      connecting: false,
      reconnectScheduled: false,
      status: "DISCONNECTED",
      qrRaw: null,
      qrDataUrl: null,
      phone: null,
      updatedAt: Date.now(),
    });
  }
  return sessions.get(tenantId);
}

function setSession(tenantId, patch) {
  const current = getSession(tenantId);
  sessions.set(tenantId, { ...current, ...patch, updatedAt: Date.now() });
}

// ── Middleware: verify x-worker-secret ─────────────────────────────────────────
function authMiddleware(req, res, next) {
  if (!WORKER_SECRET) {
    console.error("[Worker] WORKER_SECRET not set — rejecting all requests");
    return res.status(503).json({ error: "Worker secret not configured" });
  }
  if (req.headers["x-worker-secret"] !== WORKER_SECRET) {
    return res.status(401).json({ error: "Invalid worker secret" });
  }
  next();
}

app.use(authMiddleware);

// ── GET /session/status/:tenantId ──────────────────────────────────────────────
app.get("/session/status/:tenantId", (req, res) => {
  const { tenantId } = req.params;
  const sess = getSession(tenantId);
  res.json({
    status: sess.status,
    phone: sess.phone ?? null,
    qrDataUrl: sess.qrDataUrl ?? null,
    updatedAt: sess.updatedAt,
  });
});

// ── POST /session/start/:tenantId ──────────────────────────────────────────────
app.post("/session/start/:tenantId", async (req, res) => {
  const { tenantId } = req.params;
  const sess = getSession(tenantId);

  if (sess.sock || sess.connecting || sess.reconnectScheduled) {
    return res.json({
      status: sess.status,
      qrRaw: sess.qrRaw ?? null,
      qrDataUrl: sess.qrDataUrl ?? null,
      updatedAt: sess.updatedAt,
    });
  }

  startSession(tenantId).catch((err) =>
    console.error(`[Worker] startSession error for ${tenantId}:`, err.message)
  );

  const updated = getSession(tenantId);
  res.json({
    status: updated.status,
    qrRaw: updated.qrRaw ?? null,
    qrDataUrl: updated.qrDataUrl ?? null,
    updatedAt: updated.updatedAt,
  });
});

// ── POST /session/stop/:tenantId ───────────────────────────────────────────────
app.post("/session/stop/:tenantId", async (req, res) => {
  const { tenantId } = req.params;
  const sess = getSession(tenantId);
  if (sess.sock) {
    await sess.sock.logout().catch(() => {});
  }
  setSession(tenantId, {
    sock: null,
    connecting: false,
    reconnectScheduled: false,
    status: "DISCONNECTED",
    qrRaw: null,
    qrDataUrl: null,
    phone: null,
  });
  res.json({ status: "DISCONNECTED" });
});

// ── Core Baileys session bootstrap ─────────────────────────────────────────────
async function startSession(tenantId, isReconnect = false) {
  const sess = getSession(tenantId);
  if (sess.sock || sess.connecting) return;

  setSession(tenantId, { connecting: true, reconnectScheduled: false, status: "CONNECTING", qrRaw: null, qrDataUrl: null });

  const sessionDir = path.join(__dirname, "sessions", `tenant-${tenantId}`);
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);

  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: false,
    logger,
  });

  setSession(tenantId, { sock });

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      try {
        const qrDataUrl = await QRCode.toDataURL(qr);
        setSession(tenantId, {
          status: "WAITING_FOR_SCAN",
          connecting: false,
          qrRaw: qr,
          qrDataUrl,
        });
        console.log(`[Worker] QR ready for tenant ${tenantId}`);
      } catch (err) {
        console.error(`[Worker] QR generation failed for ${tenantId}:`, err.message);
      }
    }

    if (connection === "open") {
      const phone = sock.user?.id?.split(":")[0] ?? "unknown";
      setSession(tenantId, {
        connecting: false,
        reconnectScheduled: false,
        status: "CONNECTED",
        qrRaw: null,
        qrDataUrl: null,
        phone,
      });
      console.log(`[Worker] Tenant ${tenantId} connected — phone: ${phone}`);
    }

    if (connection === "close") {
      const closeError = lastDisconnect?.error;
      const statusCode = closeError?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      console.log(
        `[Worker] Tenant ${tenantId} disconnected — code=${statusCode ?? "?"} reconnect=${shouldReconnect}`
      );

      setSession(tenantId, {
        sock: null,
        connecting: false,
        status: "DISCONNECTED",
        qrRaw: null,
        qrDataUrl: null,
        phone: null,
      });

      if (shouldReconnect) {
        setSession(tenantId, { reconnectScheduled: true });
        const backoffMs = 5000;
        console.log(`[Worker] Scheduling reconnect for ${tenantId} in ${backoffMs}ms`);
        setTimeout(() => {
          const current = getSession(tenantId);
          if (current.reconnectScheduled && !current.sock && !current.connecting) {
            setSession(tenantId, { reconnectScheduled: false });
            startSession(tenantId, true).catch((err) =>
              console.error(`[Worker] Reconnect error for ${tenantId}:`, err.message)
            );
          }
        }, backoffMs);
      }
    }
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("messages.upsert", async ({ messages }) => {
    for (const msg of messages) {
      if (msg.key.fromMe || !msg.message) continue;

      const body =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        "";

      if (!body.trim()) continue;

      const from = msg.key.remoteJid ?? "";
      console.log(`[Worker] Inbound from ${from} for tenant ${tenantId}: ${body.slice(0, 80)}`);

      try {
        const webhookRes = await axios.post(
          `${SAAS_BASE_URL}/api/worker/tenants/${tenantId}/inbound-message`,
          { text: body, from },
          {
            headers: {
              "Content-Type": "application/json",
              "x-worker-secret": WORKER_SECRET,
            },
            timeout: 35_000,
          }
        );

        const { replyText, blockedReason } = webhookRes.data;
        const reply = replyText ?? blockedReason;

        if (reply) {
          const currentSess = getSession(tenantId);
          if (currentSess.sock && currentSess.status === "CONNECTED") {
            await currentSess.sock.sendMessage(from, { text: reply });
            console.log(`[Worker] Reply sent to ${from}: ${reply.slice(0, 60)}`);
          }
        }
      } catch (err) {
        console.error(`[Worker] Webhook call failed for tenant ${tenantId}:`, err.message);
      }
    }
  });
}

// ── Health check (no auth) ─────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.removeAllListeners("request");
  res.json({ status: "ok", sessions: sessions.size, ts: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`[Worker] WhatsApp Worker running on port ${PORT}`);
  console.log(`[Worker] SaaS webhook: ${SAAS_BASE_URL}/api/worker`);
});
