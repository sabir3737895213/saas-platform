import express from "express";
import axios from "axios";
import QRCode from "qrcode";
import pino from "pino";
import { makeWASocket, DisconnectReason, useMultiFileAuthState } from "@whiskeysockets/baileys";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import { spawn } from "child_process";

const logger = pino({ level: "silent" });
const app = express();
app.use(express.json());

const PORT = parseInt(process.env.PORT ?? "4000", 10);
const SAAS_BASE_URL = (process.env.SAAS_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const WORKER_SECRET = process.env.WORKER_SECRET ?? "";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSIONS_ROOT = path.join(__dirname, "sessions");
const BACKUPS_ROOT = path.join(__dirname, "backups");

/**
 * Session registry
 * sessions.get(tenantId) = {
 *   sock, connecting, reconnectScheduled,
 *   status, qrRaw, qrDataUrl, phone, updatedAt
 * }
 */
const sessions = new Map();

/** Per-tenant backup state: { lastBackupAt, lastBackupSize, lastBackupStatus, lastBackupError? } */
const backupState = new Map();

/** Per-tenant mutex: true = locked */
const backupLocks = new Map();

/**
 * Per-tenant debounce timers:
 * { pending: Timeout|null, credsLast: number|null }
 */
const backupTimers = new Map();

// ── Sanitize tenantId ───────────────────────────────────────────────────────
function safeId(raw) {
  const s = path.basename(String(raw ?? ""));
  if (!/^[a-zA-Z0-9_-]+$/.test(s)) throw new Error(`Invalid tenantId: ${raw}`);
  return s;
}

// ── Session helpers ─────────────────────────────────────────────────────────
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

// ── Middleware: verify x-worker-secret ─────────────────────────────────────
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

// ── GET /health ─────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  const memMB = +(process.memoryUsage().rss / 1024 / 1024).toFixed(1);
  res.json({
    ok: true,
    uptime: Math.floor(process.uptime()),
    memoryMB: memMB,
    sessionsCount: sessions.size,
    time: new Date().toISOString(),
  });
});

// ── GET /session/status/:tenantId ──────────────────────────────────────────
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

// ── POST /session/start/:tenantId ──────────────────────────────────────────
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

// ── POST /session/stop/:tenantId ───────────────────────────────────────────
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

// ── Backup helpers ──────────────────────────────────────────────────────────
async function runBackup(tenantId) {
  const safe = safeId(tenantId);
  if (backupLocks.get(safe)) throw new Error("Backup in progress");
  backupLocks.set(safe, true);
  try {
    const sessionDir = path.join(SESSIONS_ROOT, `tenant-${safe}`);
    if (!fs.existsSync(sessionDir)) throw new Error("Session directory not found");
    fs.mkdirSync(BACKUPS_ROOT, { recursive: true });
    const backupPath = path.join(BACKUPS_ROOT, `tenant-${safe}.tar.gz`);
    await new Promise((resolve, reject) => {
      const proc = spawn("tar", ["-czf", backupPath, "-C", sessionDir, "."], { stdio: "pipe" });
      proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`tar exit ${code}`))));
      proc.on("error", reject);
    });
    const stat = fs.statSync(backupPath);
    const state = { lastBackupAt: new Date().toISOString(), lastBackupSize: stat.size, lastBackupStatus: "ok" };
    backupState.set(safe, state);
    console.log(`[Worker] Backup OK for ${safe} (${stat.size} bytes)`);
    return { ok: true, size: stat.size, updatedAt: state.lastBackupAt };
  } catch (err) {
    backupState.set(safe, { ...(backupState.get(safe) ?? {}), lastBackupStatus: "error", lastBackupError: err.message });
    throw err;
  } finally {
    backupLocks.set(safe, false);
  }
}

async function runRestore(tenantId) {
  const safe = safeId(tenantId);
  if (backupLocks.get(safe)) throw new Error("Backup/restore in progress");
  backupLocks.set(safe, true);
  try {
    const backupPath = path.join(BACKUPS_ROOT, `tenant-${safe}.tar.gz`);
    if (!fs.existsSync(backupPath)) throw new Error("No backup found");
    const sessionDir = path.join(SESSIONS_ROOT, `tenant-${safe}`);
    fs.mkdirSync(sessionDir, { recursive: true });
    await new Promise((resolve, reject) => {
      const proc = spawn("tar", ["-xzf", backupPath, "-C", sessionDir], { stdio: "pipe" });
      proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`tar exit ${code}`))));
      proc.on("error", reject);
    });
    return { ok: true };
  } finally {
    backupLocks.set(safe, false);
  }
}

/** Debounced backup: cancels any pending timer and schedules a new one */
function scheduleBackup(tenantId, delayMs = 5000) {
  const t = backupTimers.get(tenantId) ?? {};
  if (t.pending) clearTimeout(t.pending);
  const pending = setTimeout(() => {
    backupTimers.set(tenantId, { ...(backupTimers.get(tenantId) ?? {}), pending: null });
    runBackup(tenantId).catch((err) =>
      console.error(`[Worker] Auto-backup error for ${tenantId}:`, err.message)
    );
  }, delayMs);
  backupTimers.set(tenantId, { ...t, pending });
}

/** Rate-limited backup trigger for creds.update: at most once per 60 s */
function scheduleCredsBackup(tenantId) {
  const t = backupTimers.get(tenantId) ?? {};
  const now = Date.now();
  if (t.credsLast && now - t.credsLast < 60_000) return;
  backupTimers.set(tenantId, { ...t, credsLast: now });
  scheduleBackup(tenantId, 5000);
}

// ── POST /session/backup/:tenantId ─────────────────────────────────────────
app.post("/session/backup/:tenantId", async (req, res) => {
  try {
    const result = await runBackup(req.params.tenantId);
    res.json(result);
  } catch (err) {
    const status = err.message === "Backup in progress" ? 409 : 500;
    res.status(status).json({ ok: false, error: err.message });
  }
});

// ── POST /session/restore/:tenantId ───────────────────────────────────────
app.post("/session/restore/:tenantId", async (req, res) => {
  try {
    const result = await runRestore(req.params.tenantId);
    res.json(result);
  } catch (err) {
    const status = err.message === "Backup/restore in progress" ? 409 : 500;
    res.status(status).json({ ok: false, error: err.message });
  }
});

// ── GET /session/backup/status/:tenantId ───────────────────────────────────
app.get("/session/backup/status/:tenantId", (req, res) => {
  try {
    const safe = safeId(req.params.tenantId);
    const state = backupState.get(safe) ?? { lastBackupAt: null, lastBackupSize: null, lastBackupStatus: "never" };
    const backupPath = path.join(BACKUPS_ROOT, `tenant-${safe}.tar.gz`);
    res.json({ ok: true, ...state, backupExists: fs.existsSync(backupPath) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ── Core Baileys session bootstrap ─────────────────────────────────────────
async function startSession(tenantId, isReconnect = false) {
  const sess = getSession(tenantId);
  if (sess.sock || sess.connecting) return;

  setSession(tenantId, { connecting: true, reconnectScheduled: false, status: "CONNECTING", qrRaw: null, qrDataUrl: null });

  const sessionDir = path.join(SESSIONS_ROOT, `tenant-${tenantId}`);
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
      scheduleBackup(tenantId, 5000);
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

  sock.ev.on("creds.update", () => {
    saveCreds();
    scheduleCredsBackup(tenantId);
  });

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

app.listen(PORT, () => {
  console.log(`[Worker] WhatsApp Worker running on port ${PORT}`);
  console.log(`[Worker] SaaS webhook: ${SAAS_BASE_URL}/api/worker`);
});
