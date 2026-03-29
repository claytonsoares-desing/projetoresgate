/**
 * =====================================================================
 *  PAINEL UNIFICADO — server.js (FIX LIMPEZA DE COLEÇÕES DINÂMICAS)
 *  - GET    /api/funcionarios
 *  - POST   /api/funcionarios
 *  - PUT    /api/funcionarios/:re
 *  - DELETE /api/funcionarios/:re
 * =====================================================================
 */

const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const session = require('express-session');
const archiver = require("archiver");
const puppeteer = require("puppeteer");


// ================= SYNC VERSION (multiusuário) =================
let FUNC_VERSION = Date.now();
function bumpFuncVersion() {
  FUNC_VERSION = Date.now();
}


// === CONTADOR GLOBAL DE CARTÕES ====================================

const countersFile = path.join(__dirname, 'db', 'counters.json');

function readCounters() {
  try {
    return JSON.parse(fs.readFileSync(countersFile, 'utf8'));
  } catch {
    return { parkingCard: 0 };
  }
}

function writeCounters(obj) {
  fs.writeFileSync(countersFile, JSON.stringify(obj, null, 2), 'utf8');
}

function collectAllUsedCardNumbers(employees) {
  const used = new Set();
  for (const f of employees) {
    for (const [k, v] of Object.entries(f)) {
      if (/^veic\d+CartaoNum$/.test(k)) {
        const num = String(v || '').trim();
        if (num) used.add(num);
      }
    }
  }
  return used;
}

function nextParkingCardNumber(employees) {
  const counters = readCounters();
  const used = collectAllUsedCardNumbers(employees);

  let n = Number(counters.parkingCard) || 0;

  do {
    n += 1;
  } while (used.has(String(n).padStart(3, "0")));

  counters.parkingCard = n;
  writeCounters(counters);

  return String(n);
}


// === Cartão de estacionamento — contador GLOBAL + histórico por veículo ======================

function padParkingCardNumber(n) {
  return String(Number(n) || 0).padStart(3, "0");
}

function safeJsonArray(v) {
  try {
    if (Array.isArray(v)) return v;
    const s = String(v || "").trim();
    if (!s) return [];
    const arr = JSON.parse(s);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function getCardYearFromVal(v) {
  const s = String(v || "").trim();
  if (!s) return "";

  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return iso[1];

  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return br[3];

  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "" : String(d.getFullYear());
}

function sortCardHistoryDesc(arr) {
  return [...(arr || [])].sort((a, b) => {
    const an = Number(String(a?.numero || "").replace(/\D/g, "")) || 0;
    const bn = Number(String(b?.numero || "").replace(/\D/g, "")) || 0;
    return bn - an;
  });
}

function autoAssignParkingNumbers(f, employees, currentOriginal) {
  const keys = new Set([
    ...Object.keys(currentOriginal || {}),
    ...Object.keys(f || {})
  ]);

  const idxs = new Set();

  for (const k of keys) {
    const m = k.match(/^veic(\d+)(Placa|Marca|Modelo|Cor|CartaoNum|CartaoVal|CartaoValidade|CartaoEstac|CartaoHist)$/);
    if (m) idxs.add(Number(m[1]));
  }

  for (const i of idxs) {
    const placaKey = `veic${i}Placa`;
    const wantsCardKey = `veic${i}CartaoEstac`;
    const numKey = `veic${i}CartaoNum`;
    const valKey = `veic${i}CartaoVal`;
    const valAltKey = `veic${i}CartaoValidade`;
    const histKey = `veic${i}CartaoHist`;

    const placa = String(
      f[placaKey] !== undefined ? f[placaKey] : (currentOriginal?.[placaKey] || "")
    ).trim().toUpperCase();

    const wantsCardRaw =
      f[wantsCardKey] !== undefined
        ? f[wantsCardKey]
        : (currentOriginal?.[wantsCardKey] || "");

    const wantsCard = String(wantsCardRaw).trim().toLowerCase() === "sim";

    const newVal = String(
      f[valKey] !== undefined
        ? f[valKey]
        : (f[valAltKey] !== undefined
          ? f[valAltKey]
          : (currentOriginal?.[valKey] || currentOriginal?.[valAltKey] || ""))
    ).trim();

    const oldNum = String(currentOriginal?.[numKey] || "").trim();
    const oldVal = String(
      currentOriginal?.[valKey] ||
      currentOriginal?.[valAltKey] ||
      ""
    ).trim();

    let hist = safeJsonArray(
      f[histKey] !== undefined ? f[histKey] : currentOriginal?.[histKey]
    );

    if (!wantsCard) {
      if (oldNum) f[numKey] = oldNum;
      if (hist.length) f[histKey] = JSON.stringify(sortCardHistoryDesc(hist));
      continue;
    }

    if (!placa || !newVal) {
      if (oldNum) f[numKey] = oldNum;
      if (hist.length) f[histKey] = JSON.stringify(sortCardHistoryDesc(hist));
      continue;
    }

    // 1) primeira emissão do veículo
    if (!oldNum) {
      const nextNum = padParkingCardNumber(nextParkingCardNumber(employees));

      const novo = {
        numero: nextNum,
        ano: getCardYearFromVal(newVal),
        validade: newVal,
        emitidoEm: new Date().toISOString(),
        autorizadoPor: String(f.veicAutorizadoPor || currentOriginal?.veicAutorizadoPor || "").trim(),
        placa,
        status: "ativo"
      };

      hist = (hist || []).map((item) => ({ ...item, status: "substituido" }));
      hist.push(novo);

      f[numKey] = nextNum;
      f[histKey] = JSON.stringify(sortCardHistoryDesc(hist));
      continue;
    }

    // 2) se validade não mudou, mantém o número atual
    if (oldVal && newVal === oldVal) {
      f[numKey] = oldNum;

      hist = (hist || []).map((item) => ({
        ...item,
        status: String(item?.numero || "") === String(oldNum)
          ? "ativo"
          : (item?.status || "substituido")
      }));

      if (!hist.some((item) => String(item?.numero || "") === String(oldNum))) {
        hist.push({
          numero: oldNum,
          ano: getCardYearFromVal(newVal),
          validade: newVal,
          emitidoEm: String(currentOriginal?.updatedAt || currentOriginal?.createdAt || new Date().toISOString()),
          autorizadoPor: String(f.veicAutorizadoPor || currentOriginal?.veicAutorizadoPor || "").trim(),
          placa,
          status: "ativo"
        });
      }

      f[histKey] = JSON.stringify(sortCardHistoryDesc(hist));
      continue;
    }

    // 3) validade mudou -> gera NOVO número GLOBAL
    const nextNum = padParkingCardNumber(nextParkingCardNumber(employees));

    hist = (hist || []).map((item) => ({ ...item, status: "substituido" }));

    if (!hist.some((item) => String(item?.numero || "") === String(oldNum))) {
      hist.push({
        numero: oldNum,
        ano: getCardYearFromVal(oldVal),
        validade: oldVal,
        emitidoEm: String(currentOriginal?.updatedAt || currentOriginal?.createdAt || new Date().toISOString()),
        autorizadoPor: String(currentOriginal?.veicAutorizadoPor || f.veicAutorizadoPor || "").trim(),
        placa: String(currentOriginal?.[placaKey] || placa).trim().toUpperCase(),
        status: "substituido"
      });
    }

    hist.push({
      numero: nextNum,
      ano: getCardYearFromVal(newVal),
      validade: newVal,
      emitidoEm: new Date().toISOString(),
      autorizadoPor: String(f.veicAutorizadoPor || currentOriginal?.veicAutorizadoPor || "").trim(),
      placa,
      status: "ativo"
    });

    f[numKey] = nextNum;
    f[histKey] = JSON.stringify(sortCardHistoryDesc(hist));
  }

  return f;
}

// ================= FIM (CONTADOR GLOBAL + HISTÓRICO DE CARTÕES) =======================







const cors = require('cors');
const multer = require('multer');

const app = express();
console.log("[ATS] audit route armed");

console.log("[ATS] SERVER FILE:", __filename, "BOOT:", new Date().toISOString());

// --------------------------- CONSTANTES ------------------------------
const PORT = 3000;
const ROOT_DIR = __dirname;
const DB_DIR = path.join(ROOT_DIR, 'db');
const EMPLOYEES_FILE = path.join(DB_DIR, 'employees.json');
const AUDIT_FILE = path.join(DB_DIR, 'audit.jsonl');

// Garante DB_DIR e audit.jsonl no boot (evita "arquivo inexistente" em runtime)
(function ensureAuditFileOnBoot() {
  try {
    fs.mkdirSync(DB_DIR, { recursive: true });
    if (!fs.existsSync(AUDIT_FILE)) {
      fs.writeFileSync(AUDIT_FILE, "", { flag: "wx" });
    }
  } catch (e) {
    console.warn("[ATS] ensureAuditFileOnBoot falhou:", {
      DB_DIR,
      AUDIT_FILE,
      code: e.code,
      message: e.message,
    });
  }
})();

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');

// --------------------------- AUTH (USUÁRIOS/SESSÃO) ----------------
const USERS_FILE = path.join(DB_DIR, 'users.json');




// --------------------------- BACKUP (ZIP) ---------------------------
const BACKUP_SYSTEM_DIR = path.join(ROOT_DIR, "backup-sistema");
const KEEP_LAST_BACKUPS = 5;

// espelho do backup (2º destino)
const BACKUP_SYSTEM_MIRROR_DIR =
  "/srv/dev-disk-by-uuid-b6585f66-482b-4252-a38e-03a99cd8b399/Administracao/Argos/backup/sistema";


// --------------------------- BACKUP (PDF) ---------------------------
const BACKUP_PDF_DIR = path.join(ROOT_DIR, "backup-pdf");
const BACKUP_PDF_CADASTROS_DIR = path.join(BACKUP_PDF_DIR, "cadastros");
const KEEP_LAST_PDFS = 5;

function cleanupOldPdfs(dir, keep = 5) {
  const files = listFilesSafe(dir)
    .filter((p) => /\.pdf$/i.test(p) && fs.existsSync(p))
    .map((p) => ({ p, t: fs.statSync(p).mtimeMs }))
    .sort((a, b) => b.t - a.t);

  const toDelete = files.slice(keep);
  for (const f of toDelete) { try { fs.unlinkSync(f.p); } catch { } }
}


function pad2(n) {
  return String(n).padStart(2, "0");
}

function tsNow() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const mi = pad2(d.getMinutes());
  return `${yyyy}-${mm}-${dd}_${hh}-${mi}`;
}

function listFilesSafe(dir) {
  try {
    return fs.readdirSync(dir).map((name) => path.join(dir, name));
  } catch {
    return [];
  }
}

function cleanupOldBackups(dir, keep = 5) {
  // mantém os mais recentes por mtime
  const files = listFilesSafe(dir)
    .filter((p) => /\.zip$/i.test(p) && fs.existsSync(p))
    .map((p) => ({ p, t: fs.statSync(p).mtimeMs }))
    .sort((a, b) => b.t - a.t);

  const toDelete = files.slice(keep);
  for (const f of toDelete) {
    try { fs.unlinkSync(f.p); } catch { }
  }
}



// --------------------------- PESQUISAS (append-only) ------------------
const PESQUISAS_FILE = path.join(DB_DIR, 'pesquisas.json');

function readPesquisasSafe() {
  try {
    ensureDir(DB_DIR);
    if (!fs.existsSync(PESQUISAS_FILE)) {
      fs.writeFileSync(PESQUISAS_FILE, "[]", "utf8");
      return [];
    }
    const raw = fs.readFileSync(PESQUISAS_FILE, "utf8");
    const j = JSON.parse(raw || "[]");
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

function writePesquisasSafe(list) {
  try {
    ensureDir(DB_DIR);
    fs.writeFileSync(PESQUISAS_FILE, JSON.stringify(list, null, 2), "utf8");
    return true;
  } catch (e) {
    console.error("[ATS] Falha ao salvar pesquisas.json:", e.message);
    return false;
  }
}


// --------------------------- USERS BOOTSTRAP -------------------------
function ensureDir(p) {
  try { fs.mkdirSync(p, { recursive: true }); } catch { }
}


function mimeFromFilename(name) {
  const ext = String(name || "").toLowerCase().split(".").pop();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  return "application/octet-stream";
}

// Converte emp.foto em dataURL base64 (se for arquivo em public/uploads)
// Se já for data URL, devolve como está
function resolveEmployeePhotoDataUrl(emp) {
  try {
    const v = emp && emp.foto;
    if (!v) return null;

    // já é data url
    if (typeof v === "string" && v.startsWith("data:image/")) return v;

    // nome de arquivo (ex: "130302-3.jpg")
    if (typeof v === "string") {
      const filePath = path.join(__dirname, "public", "uploads", v);
      if (!fs.existsSync(filePath)) return null;
      const buf = fs.readFileSync(filePath);
      const mime = mimeFromFilename(v);
      return `data:${mime};base64,${buf.toString("base64")}`;
    }

    return null;
  } catch {
    return null;
  }
}

function groupEmployeesForPdf(items) {
  // VOLTA AO COMPORTAMENTO ANTIGO: agrupar por rpt (ex.: "Força Tática")
  // fallback: "Sem filtro"
  
  const groups = new Map();
  for (const emp of items || []) {
    const key = (emp && emp.rpt ? String(emp.rpt).trim() : "") || "Sem filtro";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(emp);
  }
  return groups;
}


function buildSectionCover(title, count) {
  return `
    <div class="section-cover">
      <div class="section-inner">

        <div class="section-title">${title}</div>

        <div class="section-count">${count}</div>

        <div class="section-logo">
          <img src="file://${path.join(__dirname,"public/img/argos-logo.png")}" />
        </div>

      </div>
    </div>
  `;
}



function mirrorSystemBackupToArgos(srcZipPath) {
  try {
    // garante destino
    try { fs.mkdirSync(BACKUP_SYSTEM_MIRROR_DIR, { recursive: true }); } catch { }

    const filename = path.basename(srcZipPath);
    const dstZipPath = path.join(BACKUP_SYSTEM_MIRROR_DIR, filename);

    // copia (sobrescreve se existir com mesmo nome — na prática não acontece)
    fs.copyFileSync(srcZipPath, dstZipPath);

    return { ok: true, dstZipPath };
  } catch (e) {
    console.warn("[ATS] mirrorSystemBackupToArgos falhou:", {
      srcZipPath,
      dstDir: BACKUP_SYSTEM_MIRROR_DIR,
      code: e.code,
      message: e.message,
    });
    return { ok: false, error: e.message };
  }
}

// --------------------------- AUDITORIA (JSONL) -------------------------
// 1 evento por linha em db/audit.jsonl
function auditWrite(event) {
  try {
    ensureDir(DB_DIR);

    const out = {
      ts: new Date().toISOString(),
      ...event,
      user: event && event.user ? {
        id: event.user.id,
        username: event.user.username,
        role: event.user.role
      } : null
    };

    fs.appendFileSync(AUDIT_FILE, JSON.stringify(out) + "\n", "utf8");
  } catch (e) {
    // auditoria nunca pode derrubar a API
    console.warn("[ATS] auditWrite falhou:", {
      DB_DIR,
      AUDIT_FILE,
      code: e.code,
      message: e.message,
    });
  }
}


function auditReqMeta(req) {
  try {
    const ip =
      (req.headers["x-forwarded-for"]
        ? String(req.headers["x-forwarded-for"]).split(",")[0].trim()
        : "") ||
      req.socket?.remoteAddress ||
      req.ip ||
      "";

    return {
      ip,
      ua: String(req.headers["user-agent"] || ""),
      path: req.originalUrl || req.url,
      method: req.method
    };
  } catch {
    return {};
  }
}

function diffKeys(beforeObj, afterObj) {
  const before = beforeObj || {};
  const after = afterObj || {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed = [];
  keys.forEach((k) => {
    if (String(before[k] ?? "") !== String(after[k] ?? "")) changed.push(k);
  });
  changed.sort();
  return changed;
}

function employeeAuditLite(emp) {
  try {
    if (!emp) return null;
    return {
      re: String(emp.re || ""),
      nome: String(emp.nome || emp.nomeCompleto || emp["nomeCompleto"] || "").trim(),
      opm: String(emp.opmAtual || emp.opm || emp.rpt || "").trim()
    };
  } catch {
    return null;
  }
}

function readUsersSafe() {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const raw = fs.readFileSync(USERS_FILE, "utf8");
    const j = JSON.parse(raw || "[]");
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

function writeUsersSafe(users) {
  try {
    ensureDir(DB_DIR);
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
    return true;
  } catch (e) {
    console.error("[ATS] Falha ao salvar users.json:", e.message);
    return false;
  }
}

function randomPassword(len = 10) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

// ✅ Garante que exista ao menos 1 admin
function ensureAdminUser() {
  const users = readUsersSafe();

  const hasAdmin = users.some(u => u && u.role === "admin");
  if (hasAdmin) return;

  const tempPass = randomPassword(10);
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(tempPass, salt, 120000, 32, "sha256").toString("hex");

  const admin = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    username: "admin",
    role: "admin",
    pass: { salt, hash, iter: 120000, algo: "pbkdf2-sha256" },
    mustChangePassword: true,
    createdAt: new Date().toISOString()
  };

  users.push(admin);

  if (writeUsersSafe(users)) {
    console.log("========================================");
    console.log("[ATS] ADMIN INICIAL CRIADO");
    console.log("[ATS] usuário: admin");
    console.log("[ATS] senha temporária:", tempPass);
    console.log("========================================");
  } else {
    console.error("[ATS] Não consegui criar users.json (sem admin inicial).");
  }
}

// chama no boot
ensureAdminUser();


const SESSION_SECRET = process.env.ATS_SESSION_SECRET || 'ats-local-dev-secret-change-me';


// --------------------------- MIDDLEWARES -----------------------------
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// --------------------------- SESSÃO (LOGIN) -------------------------
app.use(session({
  name: 'ats.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false, // LAN/HTTP
    maxAge: 1000 * 60 * 60 * 20 // 20 minutos
  }
}));

// --------------------------- AUTH ROUTES -----------------------------
function verifyPassword(plain, passObj) {

  try {
    if (!passObj || !passObj.salt || !passObj.hash) return false;
    const iter = passObj.iter || 120000;
    const algo = "sha256";
    const hash = crypto.pbkdf2Sync(String(plain), passObj.salt, iter, 32, algo).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(passObj.hash, "hex"));
  } catch {
    return false;
  }
}

function setPassword(user, newPlain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const iter = 120000;
  const hash = crypto.pbkdf2Sync(String(newPlain), salt, iter, 32, "sha256").toString("hex");
  user.pass = { salt, hash, iter, algo: "pbkdf2-sha256" };
  user.mustChangePassword = false;
}

// GET /api/auth/me
app.get("/api/auth/me", (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({ error: "not-authenticated" });
  }

  const users = readUsersSafe();
  const u = users.find(x => x.id === req.session.user.id);

  return res.json({
    username: req.session.user.username,
    role: req.session.user.role,
    mustChangePassword: !!u?.mustChangePassword
  });
});


// POST /api/auth/login
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: "missing-credentials" });
  }

  const users = readUsersSafe();

  const u = users.find(
    x => String(x.username).toLowerCase() === String(username).toLowerCase()
  );

  if (!u) {
    return res.status(401).json({ error: "invalid-credentials" });
  }

  if (!verifyPassword(password, u.pass)) {
    return res.status(401).json({ error: "invalid-credentials" });
  }

  // 🚫 bloqueia usuário desativado
  if (u.disabled) {
    return res.status(403).json({ error: "user-disabled" });
  }

  // ✅ cria sessão
  req.session.user = {
    id: u.id,
    username: u.username,
    role: u.role
  };

  // ✅ AUDIT: login ok
  auditWrite({ action: "auth.login", ok: true, target: { username: u.username }, ...auditReqMeta(req), user: req.session.user });

  return res.json({
    ok: true,
    username: u.username,
    role: u.role,
    mustChangePassword: !!u.mustChangePassword
  });
});


// POST /api/auth/logout
app.post("/api/auth/logout", (req, res) => {
  // ✅ AUDIT: logout (best-effort)
  try {
    auditWrite({ action: "auth.logout", ok: true, ...auditReqMeta(req), user: req.session?.user || null });
  } catch { }


  req.session.destroy(() => res.json({ ok: true }));
});

// POST /api/auth/change-password
app.post("/api/auth/change-password", (req, res) => {
  if (!req.session?.user) return res.status(401).json({ error: "not-authenticated" });

  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword) return res.status(400).json({ error: "missing-fields" });
  if (String(newPassword).length < 8) return res.status(400).json({ error: "weak-password" });

  const users = readUsersSafe();
  const idx = users.findIndex(x => x.id === req.session.user.id);
  if (idx < 0) return res.status(401).json({ error: "user-not-found" });

  const u = users[idx];
  if (!verifyPassword(oldPassword, u.pass)) return res.status(401).json({ error: "invalid-credentials" });

  setPassword(u, newPassword);
  users[idx] = u;
  writeUsersSafe(users);

  // ✅ AUDIT: change password
  auditWrite({ action: "auth.change_password", ok: true, ...auditReqMeta(req), user: req.session.user });

  res.json({ ok: true });
});


// --------------------------- AUTH GUARDS -----------------------------
function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: "not-authenticated" });
}

function requireAdmin(req, res, next) {
  if (req.session?.user?.role === "admin") return next();
  return res.status(403).json({ error: "forbidden" });
}

function requireEditor(req, res, next) {
  const role = req.session?.user?.role;
  if (role === "admin" || role === "editor") return next();
  return res.status(403).json({ error: "forbidden" });
}

function normalizeUsername(u) {
  // RE sem dígito (somente números)
  return String(u || "").replace(/\D/g, "");
}

function safeUserView(u) {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    disabled: !!u.disabled,
    mustChangePassword: !!u.mustChangePassword,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt
  };
}


// --------------------------- USERS ROUTES (admin only) ----------------

// LISTAR usuários (sem hash)
app.get("/api/users", requireAuth, requireAdmin, (req, res) => {
  const users = readUsersSafe();
  res.json(users.map(safeUserView));
});

// CRIAR usuário único
// body: { username: "921032", role: "readonly"|"editor"|"admin", password?: "..." }
app.post("/api/users", requireAuth, requireAdmin, (req, res) => {
  const body = req.body || {};
  const username = normalizeUsername(body.username);
  const role = String(body.role || "readonly");

  if (!username) return res.status(400).json({ error: "missing-username" });
  if (!["readonly", "editor", "admin"].includes(role)) {
    return res.status(400).json({ error: "invalid-role" });
  }

  const users = readUsersSafe();
  const exists = users.some(u => normalizeUsername(u.username) === username);
  if (exists) return res.status(409).json({ error: "user-exists" });

  const tempPass = String(body.password || randomPassword(10));

  const u = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    username,
    role,
    disabled: false,
    mustChangePassword: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  setPassword(u, tempPass);      // cria hash/salt
  u.mustChangePassword = true;   // força troca no 1º acesso

  users.push(u);
  writeUsersSafe(users);

  // ⚠️ Retornamos a senha temporária apenas na criação/reset
  res.json({ ok: true, user: safeUserView(u), tempPassword: tempPass });
});

// CRIAR EM LOTE (pré-cadastro)
// body: { usernames: ["921032","103375",...], role?: "readonly"|"editor", defaultPassword?: "..." }
app.post("/api/users/bulk", requireAuth, requireAdmin, (req, res) => {
  const body = req.body || {};
  const role = String(body.role || "readonly");
  if (!["readonly", "editor"].includes(role)) {
    return res.status(400).json({ error: "invalid-role" });
  }

  const list = Array.isArray(body.usernames) ? body.usernames : [];
  if (!list.length) return res.status(400).json({ error: "missing-usernames" });

  const users = readUsersSafe();
  const created = [];
  const skipped = [];

  for (const raw of list) {
    const username = normalizeUsername(raw);
    if (!username) { skipped.push({ raw, reason: "invalid-username" }); continue; }

    const exists = users.some(u => normalizeUsername(u.username) === username);
    if (exists) { skipped.push({ username, reason: "user-exists" }); continue; }

    const tempPass = String(body.defaultPassword || randomPassword(10));

    const u = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(),
      username,
      role,
      disabled: false,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setPassword(u, tempPass);
    u.mustChangePassword = true;

    users.push(u);
    created.push({ user: safeUserView(u), tempPassword: tempPass });
  }

  writeUsersSafe(users);
  res.json({ ok: true, created, skipped });
});

// RESET SENHA (admin only)
// retorna senha temporária nova + força troca
app.post("/api/users/:username/reset-password", requireAuth, requireAdmin, (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: "invalid-username" });

  const users = readUsersSafe();
  const idx = users.findIndex(u => normalizeUsername(u.username) === username);
  if (idx < 0) return res.status(404).json({ error: "user-not-found" });

  const tempPass = randomPassword(10);
  const u = users[idx];

  setPassword(u, tempPass);
  u.mustChangePassword = true;
  u.updatedAt = new Date().toISOString();

  users[idx] = u;
  writeUsersSafe(users);

  res.json({ ok: true, user: safeUserView(u), tempPassword: tempPass });
});


// ==================== USUÁRIOS: DESATIVAR / REATIVAR ====================

// helper: contar admins ativos
function countActiveAdmins(users) {
  return users.filter(u => u.role === "admin" && !u.disabled).length;
}

// Desativar usuário
app.patch("/api/users/:username/disable", requireAuth, requireAdmin, (req, res) => {
  const username = normalizeUsername(req.params.username);
  const users = readUsersSafe();
  const idx = users.findIndex(u => normalizeUsername(u.username) === username);
  if (idx < 0) return res.status(404).json({ error: "user-not-found" });

  // 🔒 trava: não bloquear a si mesmo
  if (normalizeUsername(req.session?.user?.username) === username) {
    return res.status(400).json({ error: "cannot-disable-self" });
  }

  // 🔒 trava: não bloquear o último admin ativo
  const activeAdmins = countActiveAdmins(users);
  if (users[idx].role === "admin" && !users[idx].disabled && activeAdmins <= 1) {
    return res.status(400).json({ error: "cannot-disable-last-admin" });
  }

  users[idx].disabled = true;
  users[idx].updatedAt = new Date().toISOString();
  writeUsersSafe(users);

  res.json({ ok: true, user: safeUserView(users[idx]) });
});

// Reativar usuário
app.patch("/api/users/:username/enable", requireAuth, requireAdmin, (req, res) => {
  const username = normalizeUsername(req.params.username);
  const users = readUsersSafe();
  const idx = users.findIndex(u => normalizeUsername(u.username) === username);
  if (idx < 0) return res.status(404).json({ error: "user-not-found" });

  users[idx].disabled = false;
  users[idx].updatedAt = new Date().toISOString();
  writeUsersSafe(users);

  res.json({ ok: true, user: safeUserView(users[idx]) });
});

// Excluir usuário (admin only)
app.delete("/api/users/:username", requireAuth, requireAdmin, (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: "invalid-username" });

  const me = normalizeUsername(req.session?.user?.username);
  // 🔒 trava: não excluir a si mesmo
  if (me && me === username) {
    return res.status(400).json({ error: "cannot-delete-self" });
  }

  const users = readUsersSafe();
  const idx = users.findIndex(u => normalizeUsername(u.username) === username);
  if (idx < 0) return res.status(404).json({ error: "user-not-found" });

  const target = users[idx];

  // 🔒 trava: não excluir o último admin ativo
  const activeAdmins = countActiveAdmins(users);
  if (target.role === "admin" && !target.disabled && activeAdmins <= 1) {
    return res.status(400).json({ error: "cannot-delete-last-admin" });
  }

  users.splice(idx, 1);
  writeUsersSafe(users);

  return res.json({ ok: true, deleted: username });
});



// ======================= PESQUISAS (ADMIN) ============================
// ⚠️ ESTE BLOCO PRECISA FICAR ANTES DO express.static

function asDateKeyBR(isoOrBr) {
  const s = String(isoOrBr || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

function sortByDateHoraAsc(a, b) {
  const ak = `${asDateKeyBR(a?.data)} ${String(a?.hora || "").trim()}`;
  const bk = `${asDateKeyBR(b?.data)} ${String(b?.hora || "").trim()}`;
  return ak < bk ? -1 : ak > bk ? 1 : 0;
}

// Lista agentes (executantes)
app.get("/api/pesquisas/admin/agents", requireAuth, requireAdmin, (req, res) => {
  const all = readPesquisasSafe();
  const map = new Map();

  all.forEach((p) => {
    const a = normalizeUsername(p?.agent);
    if (!a) return;
    map.set(a, (map.get(a) || 0) + 1);
  });

  const list = Array.from(map.entries())
    .map(([agentRe, count]) => ({ agentRe, count }))
    .sort((x, y) => y.count - x.count);

  res.json(list);
});

// Lista solicitantes
app.get("/api/pesquisas/admin/solicitantes", requireAuth, requireAdmin, (req, res) => {
  const all = readPesquisasSafe();
  const map = new Map();

  all.forEach((p) => {
    const r = normalizeUsername(p?.solicitante?.re);
    if (!r) return;
    map.set(r, (map.get(r) || 0) + 1);
  });

  const list = Array.from(map.entries())
    .map(([solicitanteRe, count]) => ({ solicitanteRe, count }))
    .sort((x, y) => y.count - x.count);

  res.json(list);
});



// GET /api/pesquisas/admin?agentRe=... (ou agent=...) OU ?solicitanteRe=... — admin only
app.get("/api/pesquisas/admin", requireAuth, requireAdmin, (req, res) => {
  try {
    const agentRe = normalizeUsername(req.query.agentRe || req.query.agent);
    const solRe = normalizeUsername(req.query.solicitanteRe);

    let list = readPesquisasSafe();
    if (!Array.isArray(list)) list = [];

    if (agentRe) list = list.filter(p => normalizeUsername(p?.agent) === agentRe);
    if (solRe) list = list.filter(p => normalizeUsername(p?.solicitante?.re) === solRe);

    list.sort((a, b) => {
      const ak = `${a.data || ""} ${a.hora || ""}`;
      const bk = `${b.data || ""} ${b.hora || ""}`;
      return ak < bk ? -1 : ak > bk ? 1 : 0;
    });

    return res.json({ ok: true, items: list });
  } catch (e) {
    console.error("[ATS] /api/pesquisas/admin erro:", e);
    return res.status(500).json({ ok: false, error: "pesquisas-admin-failed" });
  }
});



// --------------------------- PESQUISAS ROUTES ------------------------

// POST /api/pesquisas (append-only) — qualquer usuário logado
app.post("/api/pesquisas", requireAuth, (req, res) => {
  const body = req.body || {};
  const solicitante = body.solicitante || {};
  const solRe = normalizeUsername(solicitante.re);

  if (!solRe) return res.status(400).json({ error: "missing-solicitante" });

  const data = String(body.data || "").trim();
  const hora = String(body.hora || "").trim();
  const motivo = String(body.motivo || "").trim();
  const prisao = String(body.prisao || "").trim();
  const tipo = String(body.tipo || "").trim();

  const sistemas = Array.isArray(body.sistemas) ? body.sistemas.map(x => String(x || "").trim()).filter(Boolean) : [];
  if (!data || !hora || !motivo || !prisao || !tipo) {
    return res.status(400).json({ error: "missing-fields" });
  }
  if (!sistemas.length) return res.status(400).json({ error: "missing-systems" });

  const record = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + "-" + Math.random().toString(16).slice(2),
    createdAt: new Date().toISOString(),

    // ✅ agente executante = usuário logado (RE sem dígito)
    agent: normalizeUsername(req.session?.user?.username),

    // ✅ solicitante = perfil
    solicitante: {
      re: solRe,
      nome: String(solicitante.nome || "").trim(),
      opmAtual: String(solicitante.opmAtual || "").trim(),
    },

    data,
    hora,
    motivo,
    prisao,
    tipo,
    sistemas,

    obs: String(body.obs || "").trim().slice(0, 600),
  };

  // Condicionais
  if (tipo === "Pessoa") {
    const pessoa = body.pessoa || {};
    const nome = String(pessoa.nome || "").trim();
    const docTipo = String(pessoa.docTipo || "").trim();
    const docValor = String(pessoa.docValor || "").trim();
    const resultadoPessoa = String(body.resultadoPessoa || "").trim();

    if (!nome) return res.status(400).json({ error: "missing-pessoa-nome" });
    if (!docTipo || !docValor) return res.status(400).json({ error: "missing-pessoa-doc" });
    if (!resultadoPessoa) return res.status(400).json({ error: "missing-pessoa-resultado" });

    record.pessoa = {
      nome,
      vulgo: String(pessoa.vulgo || "").trim(),
      docTipo,
      docValor,
    };
    record.resultadoPessoa = resultadoPessoa;
  }



  if (tipo === "Veículo") {
    const veiculo = body.veiculo || {};
    const resultadoVeiculo = Array.isArray(body.resultadoVeiculo)
      ? body.resultadoVeiculo.map(x => String(x || "").trim()).filter(Boolean)
      : [];

    if (!resultadoVeiculo.length) {
      return res.status(400).json({ error: "missing-veiculo-resultado" });
    }

    // ✅ agora persiste TUDO que o frontend manda
    record.veiculo = {
      placa: String(veiculo.placa || "").trim(),
      marca: String(veiculo.marca || "").trim(),
      modelo: String(veiculo.modelo || "").trim(),
      cor: String(veiculo.cor || "").trim(),
      chassi: String(veiculo.chassi || "").trim(),
      motor: String(veiculo.motor || "").trim(),
    };

    record.resultadoVeiculo = resultadoVeiculo;
  }


  const all = readPesquisasSafe();
  all.push(record);
  writePesquisasSafe(all);

  return res.json({ ok: true, id: record.id });
});

// GET /api/pesquisas?solicitanteRe=...&limit=50 — qualquer logado (para o perfil)
app.get("/api/pesquisas", requireAuth, (req, res) => {
  const solRe = normalizeUsername(req.query.solicitanteRe);
  const limit = Math.max(1, Math.min(200, Number(req.query.limit || 50)));

  if (!solRe) return res.json([]);

  const all = readPesquisasSafe();

  // filtra por solicitante
  const list = all.filter(p => normalizeUsername(p?.solicitante?.re) === solRe);

  // ordena desc por data/hora (histórico)
  list.sort((a, b) => {
    const ak = `${a.data || ""} ${a.hora || ""}`;
    const bk = `${b.data || ""} ${b.hora || ""}`;
    return ak < bk ? 1 : ak > bk ? -1 : 0;
  });

  res.json(list.slice(0, limit));
});

// GET /api/pesquisas/admin?agentRe=... OU ?solicitanteRe=... — admin only
app.get("/api/pesquisas/admin", requireAuth, requireAdmin, (req, res) => {
  try {
    // 🔒 parâmetros
    const agentRe = normalizeUsername(req.query.agentRe);
    const solRe = normalizeUsername(req.query.solicitanteRe);

    // 🔒 leitura segura
    let list = readPesquisasSafe();
    if (!Array.isArray(list)) list = [];

    // 🔍 filtro por agente executante (campo real: p.agent)
    if (agentRe) {
      list = list.filter(p => normalizeUsername(p?.agent) === agentRe);
    }

    // 🔍 filtro por solicitante
    if (solRe) {
      list = list.filter(p => normalizeUsername(p?.solicitante?.re) === solRe);
    }

    // 📅 ordenação ASC por data + hora
    list.sort((a, b) => {
      const ak = `${a.data || ""} ${a.hora || ""}`;
      const bk = `${b.data || ""} ${b.hora || ""}`;
      return ak < bk ? -1 : ak > bk ? 1 : 0;
    });

    return res.json({ ok: true, items: list });
  } catch (e) {
    console.error("[ATS] /api/pesquisas/admin erro:", e);
    return res.status(500).json({ ok: false, error: "pesquisas-admin-failed" });
  }
});


// GET /api/pesquisas/self?limit=2000 — usuário vê SOMENTE pesquisas executadas por ele (agent = username/RE)
app.get("/api/pesquisas/self", requireAuth, (req, res) => {
  const me = normalizeUsername(req.session?.user?.username);
  if (!me) return res.status(401).json({ error: "unauthorized" });

  const limitRaw = parseInt(String(req.query.limit || "2000"), 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(limitRaw, 5000)) : 2000;

  const all = readPesquisasSafe();
  let items = Array.isArray(all) ? all : [];

  // filtra por agente executante (p.agent)
  items = items.filter((p) => normalizeUsername(p?.agent) === me);

  // ordena ASC por data/hora
  items.sort((a, b) => {
    const ak = `${a?.data || ""} ${a?.hora || ""}`;
    const bk = `${b?.data || ""} ${b?.hora || ""}`;
    return ak < bk ? -1 : ak > bk ? 1 : 0;
  });

  // devolve os últimos N (mantém os mais recentes dentro do limite)
  if (items.length > limit) items = items.slice(items.length - limit);

  return res.json({ ok: true, items });
});


// ✅ pega o agente executante do registro independentemente do nome do campo
const getAgentFromPesquisa = (p) => {
  return normalizeUsername(
    p?.agent ??
    p?.agente ??
    p?.agenteRe ??
    p?.agentRe ??
    p?.executante ??
    p?.executanteRe ??
    ""
  );
};


// ==================== DIAG simples: lista rotas registradas ====================
// (admin only) — útil para confirmar que está rodando o server certo
app.get("/api/_diag/routes", requireAuth, requireAdmin, (req, res) => {
  try {
    // Express pode expor rotas em lugares diferentes dependendo de como foi montado:
    // - app._router.stack (Express "clássico")
    // - app.router.stack (algumas variações)
    // - app.stack (se "app" for um Router em vez de um App)
    const rootStack =
      (app && app._router && app._router.stack) ||
      (app && app.router && app.router.stack) ||
      (app && app.stack) ||
      [];

    const routes = [];

    const pushRoute = (methods, routePath) => {
      const m = (methods || []).map(x => String(x).toUpperCase()).join(",");
      routes.push(`${m} ${routePath}`);
    };

    const walk = (stack, prefix = "") => {
      if (!Array.isArray(stack)) return;

      for (const layer of stack) {
        if (!layer) continue;

        // Rota direta
        if (layer.route && layer.route.path) {
          const methods = Object.keys(layer.route.methods || {}).filter(k => layer.route.methods[k]);
          pushRoute(methods, prefix + layer.route.path);
          continue;
        }

        // Router aninhado
        const sub = layer.handle && layer.handle.stack;
        if (Array.isArray(sub)) {
          // tenta inferir prefix do router montado (nem sempre existe bonitinho)
          // layer.regexp geralmente contém o prefix "compilado". Vamos manter simples:
          // não tenta decodificar regexp pra não quebrar.
          walk(sub, prefix);
        }
      }
    };

    walk(rootStack);

    // ordena e remove duplicatas (se houver)
    const uniq = Array.from(new Set(routes)).sort();

    return res.json({
      ok: true,
      pid: process.pid,
      dirname: __dirname,
      cwd: process.cwd(),
      has_app__router: !!(app && app._router),
      has_app_stack: Array.isArray(app && app.stack),
      count: uniq.length,
      routes: uniq,
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
});


// ==================== AUDITORIA (ADMIN) ====================
// GET /api/audit?limit=200&q=backup.
// - lê db/audit.jsonl (1 JSON por linha)
// - filtra por "q" (busca simples em action / username / path)
// - devolve os últimos N já filtrados
app.get("/api/audit", requireAuth, requireAdmin, (req, res) => {
  try {
    const limitRaw = parseInt(String(req.query.limit || "200"), 10);
    const limit = Number.isFinite(limitRaw)
      ? Math.max(1, Math.min(limitRaw, 2000))
      : 200;

    const q = String(req.query.q || "").trim().toLowerCase();

    if (!fs.existsSync(AUDIT_FILE)) {
      return res.json({ ok: true, items: [] });
    }

    const lines = fs.readFileSync(AUDIT_FILE, "utf8")
      .split("\n")
      .filter(Boolean);

    // pega uma janela maior para filtrar sem “sumir” resultados
    // (se q vazio, só pega os últimos limit mesmo)
    const windowSize = q ? Math.min(lines.length, Math.max(limit * 8, 800)) : limit;
    const windowLines = lines.slice(-windowSize);

    let items = windowLines
      .map((line) => {
        try { return JSON.parse(line); }
        catch { return null; }
      })
      .filter(Boolean);

    if (q) {
      items = items.filter((x) => {
        const action = String(x.action || "").toLowerCase();
        const user = String(x.user?.username || "").toLowerCase();
        const pathv = String(x.path || x.req?.path || "").toLowerCase();
        return action.includes(q) || user.includes(q) || pathv.includes(q);
      });
    }

    // mantém os últimos "limit" após o filtro
    if (items.length > limit) items = items.slice(items.length - limit);

    return res.json({ ok: true, items });
  } catch (e) {
    console.error("[ATS] /api/audit erro:", e);
    return res.status(500).json({ ok: false, error: "audit-read-failed" });
  }
});


// ==================== Protege acesso direto às fotos ====================
// IMPORTANTÍSSIMO: isso precisa vir ANTES de express.static(PUBLIC_DIR)
function requireAuthStatic(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).end();
}

// Protege /uploads
app.use("/uploads", requireAuthStatic, express.static(UPLOADS_DIR));


// ==================== Static ====================
app.get("/api/_ping", (req, res) => res.json({ ok: true, at: "before-static" }));

// ⚠️ Mantém o app web funcionando (index, css, js etc.)
app.use(express.static(PUBLIC_DIR));
app.use(express.static(__dirname)); // se você realmente usa assets na raiz

console.log("✅ [ATS] server.js carregado:", __filename);

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});




// --------------------------- MULTER (UPLOAD) -------------------------
function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureUploadsDir();
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const fileExtension = path.extname(file.originalname || '');
    cb(null, `${file.fieldname}-${uniqueSuffix}${fileExtension}`);
  }
});
const upload = multer({ storage });

// --------------------------- HELPERS (DB) ----------------------------
function readEmployees() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (!fs.existsSync(EMPLOYEES_FILE)) fs.writeFileSync(EMPLOYEES_FILE, '[]', 'utf8');
  const data = fs.readFileSync(EMPLOYEES_FILE, 'utf8');
  return JSON.parse(data);
}
function saveEmployees(employees) {
  fs.writeFileSync(EMPLOYEES_FILE, JSON.stringify(employees, null, 2), 'utf8');
}
function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) {
    console.warn('Não foi possível remover o arquivo:', filePath, e.message);
  }
}

// Remove dos objetos as chaves de coleções dinâmicas (arma, veic, pjmd, social, IR)
function wipeDynamicCollections(obj) {
  const copy = { ...obj };

  // Estes padrões definem quais campos "dinâmicos" (repetíveis por índice) vamos limpar
  // antes de aplicar os novos valores vindos do formulário.
  //
  // Ampliei a regex de veic\d+ para incluir também Cartao*, Validade, etc.,
  // e incluí os campos dinâmicos de IR (ir2025EntregueEm, ir2025RecebidoPor, ir2025Recibo, etc.).
  const patterns = [
    /^arma\d+(Tipo|Calibre|Marca|Numero|Craf)$/,
    /^veic\d+(Marca|Modelo|Cor|Ano|Placa|Lic|CartaoNum|CartaoEstac|CartaoVal|CartaoValidade)$/,
    /^pjmd\d+(Data|Proc|Num|Pun|Resumo|Bopm|Bopc)$/,
    /^social\d+Url$/,
    /^ir\d{4}(EntregueEm|RecebidoPor|Recibo)$/   // <<< LIMPA TODOS OS CAMPOS DE IR DINÂMICO
  ];

  Object.keys(copy).forEach(k => {
    if (patterns.some(rx => rx.test(k))) {
      delete copy[k];
    }
  });

  return copy;
}

// --------------------------- HELPERS (AUTH / NORMALIZE) ----------------
function normalizeUsername(v) {
  // usado para username / RE sem dígito
  return String(v || "").replace(/\D/g, "");
}




// --------------------------- ROTAS -----------------------------------
function markSigiloFlag(emp) {
  // LISTA DE CAMPOS QUE INDICAM QUE EXISTE INFORMAÇÃO CONFIDENCIAL
  // Ajuste esses nomes pra bater com os campos reais que você usa
  const keysSigilo = [
    'infoConfidencial',
    'infoSigilosa',
    'dadosSigilosos',
    'obsSigilosa',
    'obsSigilosa2',
    'observacaoSigilosa',
    'endResidencial',
    'endCompleto',
    'enderecoSigiloso',
    'telefoneSigiloso',
    'contatoEmergenciaSigiloso',
    'contatoSigiloso',
    'cpfConjuge',
    'cpfConjugeSigiloso',
  ];

  // Se QUALQUER um desses campos existir e não for vazio,
  // consideramos que o registro tem informação confidencial.
  const has = keysSigilo.some(k => {
    const v = emp[k];
    return v !== undefined && v !== null && String(v).trim() !== '';
  });

  // devolve o funcionário original + a flag
  return {
    ...emp,
    temSigilo: has,
  };
}



app.get('/api/funcionarios', requireAuth, (req, res) => {
  try {
    // carrega todos do arquivo
    const employees = readEmployees();

    // injeta a flag temSigilo em cada registro
    const withFlags = employees.map(markSigiloFlag);

    // devolve pro front já com temSigilo: true/false
    res.json(withFlags);
  } catch (error) {
    console.error('Erro ao ler funcionários:', error);
    res.status(500).json({ message: 'Erro ao processar a requisição.' });
  }
});



// ===== versão da lista de funcionários (sync leve) =====
app.get("/api/funcionarios/version", requireAuth, (req, res) => {
  res.json({ version: FUNC_VERSION });
});



app.post('/api/funcionarios', requireAuth, requireEditor, upload.single('foto'), (req, res) => {
  const employees = readEmployees();

  const re = (req.body.re || '').trim();
  if (!re) {
    if (req.file) safeUnlink(req.file.path);
    return res.status(400).json({ message: 'Campo RE é obrigatório.' });
  }
  if (employees.find(emp => emp.re === re)) {
    if (req.file) safeUnlink(req.file.path);
    return res.status(409).json({ message: 'RE já cadastrado.' });
  }

  let newFileName = null;
  if (req.file) {
    const ext = path.extname(req.file.originalname || '');
    newFileName = `${re}${ext}`;
    try {
      fs.renameSync(req.file.path, path.join(UPLOADS_DIR, newFileName));
    } catch (e) {
      safeUnlink(req.file.path);
      return res.status(500).json({ message: 'Falha ao salvar a foto.' });
    }
  }


  // atribui números
  req.body = autoAssignParkingNumbers(req.body, employees, null);


  const newEmployee = { ...req.body, re, foto: newFileName };
  employees.push(newEmployee);

  saveEmployees(employees);
  bumpFuncVersion();


  // ✅ IR: se recibo não foi fornecido, padroniza
  Object.keys(newEmployee).forEach((k) => {
    const m = k.match(/^ir(\d{4})Recibo$/);
    if (m) {
      const v = String(newEmployee[k] ?? "").trim();
      if (!v) newEmployee[k] = "Não forneceu";
    }
  });


  // ✅ AUDIT: employee create
  auditWrite({
    action: "employee.create",
    ok: true,
    entity: "employee",
    key: re,
    after: employeeAuditLite(newEmployee),
    changedKeys: Object.keys(req.body || {}).sort(),
    ...auditReqMeta(req),
    user: req.session?.user || null
  });

  // ✅ responde UMA vez só
  return res.status(201).json(newEmployee);
});



// PUT /api/funcionarios/:re (admin)
app.put("/api/funcionarios/:re", requireAuth, requireAdmin, upload.single("foto"), (req, res) => {
  try {
    const re = String(req.params.re || "").trim();

    // ✅ agora req.body vai funcionar com multipart/form-data por causa do multer
    const incoming = req.body || {};

    const employees = readEmployees();
    const idx = employees.findIndex((f) => String(f?.re) === re);

    if (idx === -1) {
      // se veio foto e o RE não existe, evita lixo no uploads
      if (req.file) safeUnlink(req.file.path);
      return res.status(404).json({ ok: false, error: "not-found" });
    }

    const before = employees[idx] || {};

    // ✅ se veio foto nova, usa filename
    if (req.file?.filename) {
      incoming.foto = req.file.filename;

      // opcional e recomendado: remove a foto antiga para não acumular
      if (before.foto && before.foto !== incoming.foto) {
        try {
          const oldPath = path.join(UPLOADS_DIR, before.foto);
          safeUnlink(oldPath);
        } catch { }
      }
    }

    // 1) limpa coleções dinâmicas antigas (arma/veic/pjmd/social/IR) do registro salvo
    //    e só depois aplica os novos valores
    const base = wipeDynamicCollections(before);

    // 2) monta "novo" registro com RE fixo
    let updated = {
      ...base,
      ...incoming,
      re: before.re, // 🔒 não deixa trocar RE
    };

    // ✅ REGRA: se rpt NÃO for "Transferido", zera campos de transferência
    try {
      const norm = (s) =>
        String(s || "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim();

      const rptVal = norm(updated?.rpt);
      const isTransferido = rptVal === "transferido";

      if (!isTransferido) {
        updated.trfInfo = "";
        updated.trfData = "";
      }
    } catch (e) {
      console.warn("[ATS] regra rpt/trf falhou:", e?.message || e);
    }

    // 3) atribui números automáticos (cartões) sem sobrescrever o que já existia
    updated = autoAssignParkingNumbers(updated, employees, before);

    // 4) preserva foto (se existir no registro salvo e não veio nada novo no body)
    //    (se veio req.file, já setamos incoming.foto acima)
    if (before.foto && !updated.foto) {
      updated.foto = before.foto;
    }

    employees[idx] = updated;

    // changedKeys (auditoria)
    const changedKeys = diffKeys(before, updated);

    // ✅ IR: se recibo não foi fornecido, padroniza
      Object.keys(updated).forEach((k) => {
      const m = k.match(/^ir(\d{4})Recibo$/);
      if (m) {
        const v = String(updated[k] ?? "").trim();
        if (!v) updated[k] = "Não forneceu";
      }
    });

    // ✅ persiste
    saveEmployees(employees);
    bumpFuncVersion();

    // ✅ AUDIT: employee.update
    auditWrite({
      action: "employee.update",
      ok: true,
      entity: "employee",
      key: re,
      before: employeeAuditLite(before),
      after: employeeAuditLite(updated),
      changedKeys,
      ...auditReqMeta(req),
      user: req.session?.user,
    });

    // AUTO BACKUP (system zip) em background
    scheduleAutoSystemBackup(req, "employee.update");

    return res.json({ ok: true, item: updated, changedKeys });
  } catch (e) {
    console.error("[ATS] PUT /api/funcionarios/:re FALHOU:", e);
    return res.status(500).json({
      ok: false,
      error: "update-failed",
      message: String(e?.message || e),
    });
  }
});



app.delete('/api/funcionarios/:re', requireAuth, requireEditor, (req, res) => {
  try {
    const reParam = (req.params.re || '').trim();
    if (!reParam) {
      return res.status(400).json({ message: 'RE inválido.' });
    }

    // carrega todos os funcionários
    const employees = readEmployees();

    // encontra o índice do funcionário a excluir
    const idx = employees.findIndex(e => String(e.re) === String(reParam));
    if (idx === -1) {
      return res.status(404).json({ message: 'Funcionário não encontrado.' });
    }

    const toDelete = employees[idx];

    // remove foto desse funcionário se existir
    if (toDelete.foto) {
      const fotoPath = path.join(UPLOADS_DIR, toDelete.foto);
      safeUnlink(fotoPath);
    }

    // remove do array
    employees.splice(idx, 1);

    // salva a nova lista
    saveEmployees(employees);
    bumpFuncVersion();

    // ✅ AUDIT: employee delete
    auditWrite({
      action: "employee.delete",
      ok: true,
      entity: "employee",
      key: String(reParam),
      before: employeeAuditLite(toDelete),
      ...auditReqMeta(req),
      user: req.session?.user || null
    });

    // responde sucesso
    return res.status(200).json({ ok: true });

  } catch (err) {
    console.error('[DELETE /api/funcionarios/:re] Erro interno:', err);
    return res.status(500).json({ message: 'Erro interno ao excluir.' });
  }
});



// POST /api/pesquisas (append-only) — qualquer usuário logado
console.log("✅ [ATS] Rotas /api/pesquisas armadas");

app.post("/api/pesquisas", requireAuth, (req, res) => {
  const body = req.body || {};
  const solicitante = body.solicitante || {};
  const solRe = normalizeUsername(solicitante.re);

  if (!solRe) return res.status(400).json({ error: "missing-solicitante" });

  const data = String(body.data || "").trim();
  const hora = String(body.hora || "").trim();
  const motivo = String(body.motivo || "").trim();
  const prisao = String(body.prisao || "").trim();
  const tipo = String(body.tipo || "").trim();

  const sistemas = Array.isArray(body.sistemas)
    ? body.sistemas.map((x) => String(x || "").trim()).filter(Boolean)
    : [];

  if (!data || !hora || !motivo || !prisao || !tipo) {
    return res.status(400).json({ error: "missing-fields" });
  }
  if (!sistemas.length) return res.status(400).json({ error: "missing-systems" });

  const record = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + "-" + Math.random().toString(16).slice(2),
    createdAt: new Date().toISOString(),
    agent: normalizeUsername(req.session?.user?.username),
    solicitante: {
      re: solRe,
      nome: String(solicitante.nome || "").trim(),
      opmAtual: String(solicitante.opmAtual || "").trim(),
    },
    data,
    hora,
    motivo,
    prisao,
    tipo,
    sistemas,
    obs: String(body.obs || "").trim().slice(0, 600),
  };

  if (tipo === "Pessoa") {
    const pessoa = body.pessoa || {};
    const nome = String(pessoa.nome || "").trim();
    const docTipo = String(pessoa.docTipo || "").trim();
    const docValor = String(pessoa.docValor || "").trim();
    const resultadoPessoa = String(body.resultadoPessoa || "").trim();

    if (!nome) return res.status(400).json({ error: "missing-pessoa-nome" });
    if (!docTipo || !docValor) return res.status(400).json({ error: "missing-pessoa-doc" });
    if (!resultadoPessoa) return res.status(400).json({ error: "missing-pessoa-resultado" });

    record.pessoa = {
      nome,
      vulgo: String(pessoa.vulgo || "").trim(),
      docTipo,
      docValor,
    };
    record.resultadoPessoa = resultadoPessoa;
  }


  if (tipo === "Veículo") {
    const veiculo = body.veiculo || {};
    const resultadoVeiculo = Array.isArray(body.resultadoVeiculo)
      ? body.resultadoVeiculo.map(x => String(x || "").trim()).filter(Boolean)
      : [];

    if (!resultadoVeiculo.length) {
      return res.status(400).json({ error: "missing-veiculo-resultado" });
    }

    record.veiculo = {
      placa: String(veiculo.placa || "").trim(),
      chassi: String(veiculo.chassi || "").trim(),
      motor: String(veiculo.motor || "").trim(),

      // ✅ NOVO: persistir marca/modelo/cor no arquivo
      marca: String(veiculo.marca || "").trim(),
      modelo: String(veiculo.modelo || "").trim(),
      cor: String(veiculo.cor || "").trim(),
    };

    record.resultadoVeiculo = resultadoVeiculo;
  }




  const all = readPesquisasSafe();
  all.push(record);
  writePesquisasSafe(all);

  return res.json({ ok: true, id: record.id });
});

// GET /api/pesquisas?solicitanteRe=...&limit=50
app.get("/api/pesquisas", requireAuth, (req, res) => {
  const solRe = normalizeUsername(req.query.solicitanteRe);
  const limit = Math.max(1, Math.min(200, Number(req.query.limit || 50)));
  if (!solRe) return res.json([]);

  const all = readPesquisasSafe();
  const list = all.filter((p) => normalizeUsername(p?.solicitante?.re) === solRe);

  list.sort((a, b) => {
    const ak = `${a.data || ""} ${a.hora || ""}`;
    const bk = `${b.data || ""} ${b.hora || ""}`;
    return ak < bk ? 1 : ak > bk ? -1 : 0;
  });

  res.json(list.slice(0, limit));
});




// ==================== AUTO BACKUP (SYSTEM ZIP) ====================
// Dispara um backup ZIP automaticamente após alterações (ex: employee.update)
// - roda em background (não bloqueia a resposta do PUT)
// - tem throttle para não gerar 50 zips em sequência
// - escreve auditoria "backup.system.auto"

const AUTO_BACKUP_SYSTEM_ENABLED =
  String(process.env.AUTO_BACKUP_SYSTEM_ENABLED || "1") !== "0";

// intervalo mínimo entre backups automáticos (padrão: 5 minutos)
const AUTO_BACKUP_SYSTEM_MIN_MS = (() => {
  const n = Number(process.env.AUTO_BACKUP_SYSTEM_MIN_MS || "");
  return Number.isFinite(n) && n > 0 ? n : 5 * 60 * 1000;
})();

let _autoSystemBackupRunning = false;
let _autoSystemBackupLastAt = 0;

function scheduleAutoSystemBackup(req, reason = "employee.update") {
  try {
    if (!AUTO_BACKUP_SYSTEM_ENABLED) return;

    const now = Date.now();
    if (_autoSystemBackupRunning) return;
    if (now - _autoSystemBackupLastAt < AUTO_BACKUP_SYSTEM_MIN_MS) return;

    _autoSystemBackupRunning = true;
    _autoSystemBackupLastAt = now;

    // roda fora do ciclo da request (não trava o PUT)
    setImmediate(async () => {
      try {
        const result = await createSystemBackupZipAuto();
        // AUDIT (auto)
        try {
          auditWrite({
            action: "backup.system.auto",
            ok: true,
            target: {
              filename: result.filename,
              bytes: result.bytes,
              reason,
            },
            ...auditReqMeta(req),
            user: req.session?.user,
          });
        } catch { }
      } catch (e) {
        console.warn("[ATS] AUTO backup.system falhou:", e?.message || e);
        // AUDIT (auto fail)
        try {
          auditWrite({
            action: "backup.system.auto",
            ok: false,
            target: { reason, error: String(e?.message || e) },
            ...auditReqMeta(req),
            user: req.session?.user,
          });
        } catch { }
      } finally {
        _autoSystemBackupRunning = false;
      }
    });
  } catch {
    // nunca deixe isso derrubar a request
  }
}

function createSystemBackupZipAuto() {
  return new Promise((resolve, reject) => {
    try {
      ensureDir(BACKUP_SYSTEM_DIR);

      const filename = `backup-sistema-${tsNow()}.zip`;
      const outPath = path.join(BACKUP_SYSTEM_DIR, filename);

      // limpa antigos antes de criar
      cleanupOldBackups(BACKUP_SYSTEM_DIR, KEEP_LAST_BACKUPS);

      const output = fs.createWriteStream(outPath);
      const archive = archiver("zip", { zlib: { level: 9 } });

      let done = false;
      const fail = (err) => {
        if (done) return;
        done = true;
        try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch { }
        reject(err || new Error("auto-backup-failed"));
      };

      output.on("close", () => {
        if (done) return;
        done = true;

        // pós-limpeza
        try { cleanupOldBackups(BACKUP_SYSTEM_DIR, KEEP_LAST_BACKUPS); } catch { }

        let bytes = 0;
        try { bytes = fs.statSync(outPath).size; } catch { }

        resolve({ filename, outPath, bytes });
      });

      output.on("error", fail);
      archive.on("error", fail);

      archive.pipe(output);

      // 1) inclui JSON da pasta db
      if (fs.existsSync(DB_DIR)) {
        const jsons = fs.readdirSync(DB_DIR).filter((n) => n.toLowerCase().endsWith(".json"));
        for (const n of jsons) {
          const p = path.join(DB_DIR, n);
          if (fs.existsSync(p)) archive.file(p, { name: path.join("db", n) });
        }
      }

      // 2) inclui uploads (se existir)
      if (fs.existsSync(UPLOADS_DIR)) {
        archive.directory(UPLOADS_DIR, path.join("public", "uploads"));
      }

      archive.finalize();
    } catch (err) {
      reject(err);
    }
  });
}



// ZIP do sistema (db/*.json + uploads/)
app.post("/api/backup/system", requireAuth, requireAdmin, (req, res) => {
  try {
    ensureDir(BACKUP_SYSTEM_DIR);

    const filename = `backup-sistema-${tsNow()}.zip`;
    const outPath = path.join(BACKUP_SYSTEM_DIR, filename);

    // limpa antigos antes de criar
    cleanupOldBackups(BACKUP_SYSTEM_DIR, KEEP_LAST_BACKUPS);

    const output = fs.createWriteStream(outPath);
    const archive = archiver("zip", { zlib: { level: 9 } });

    let finished = false;
    const fail = (err) => {
      if (finished) return;
      finished = true;
      console.error("[ATS] Backup ZIP falhou:", err?.message || err);
      try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch { }
      return res.status(500).json({ error: "backup-failed" });
    };

    output.on("close", () => {
      // ZIP pronto no disco (outPath existe)
      mirrorSystemBackupToArgos(outPath);

      if (finished) return;
      finished = true;

      // pós-limpeza
      cleanupOldBackups(BACKUP_SYSTEM_DIR, KEEP_LAST_BACKUPS);

      // ✅ modo debug/automação: retorna JSON em vez de download
      const mode = (() => {
        try {
          const u = new URL(req.originalUrl || req.url || "", "http://localhost");
          return String(u.searchParams.get("mode") || "").toLowerCase();
        } catch {
          return "";
        }
      })();

      // bytes do arquivo gerado
      let bytes = 0;
      try { bytes = fs.statSync(outPath).size; } catch { }

      // ✅ AUDIT: backup system (log temporário para diagnosticar)
      try {
        auditWrite({
          action: "backup.system",
          ok: true,
          target: { filename, bytes },
          ...auditReqMeta(req),
          user: req.session?.user
        });
        console.log("[ATS] AUDIT backup.system OK:", filename, bytes);
      } catch (e) {
        console.warn("[ATS] AUDIT backup.system FALHOU:", e);
      }

      if (mode === "json") {
        return res.json({ ok: true, filename, bytes, path: outPath });
      }

      // padrão: baixa o zip
      return res.download(outPath, filename);
    });




    output.on("error", fail);
    archive.on("error", fail);

    archive.pipe(output);

    // 1) inclui todos os JSON da pasta db
    if (fs.existsSync(DB_DIR)) {
      const jsons = fs.readdirSync(DB_DIR).filter((n) => n.toLowerCase().endsWith(".json"));
      for (const n of jsons) {
        const p = path.join(DB_DIR, n);
        if (fs.existsSync(p)) archive.file(p, { name: path.join("db", n) });
      }
    }

    // 2) inclui uploads (se existir)
    if (fs.existsSync(UPLOADS_DIR)) {
      archive.directory(UPLOADS_DIR, path.join("public", "uploads"));
    }

    archive.finalize();
  } catch (err) {
    console.error("[ATS] Erro inesperado /api/backup/system:", err);
    return res.status(500).json({ error: "backup-failed" });
  }
});


// =================== BUILDER: HTML Backup Cadastros (SAFE) ===================
function buildBackupCadastrosHTML(employees, opts = {}) {
  const escapeHtml = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const generatedAt =
    opts.generatedAt ||
    new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

  const list = Array.isArray(employees) ? employees.slice() : [];

  
  const v = (obj, ...keys) => {
  for (const key of keys) {
    const val = obj?.[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
};



  const esc = (s) => escapeHtml(String(s ?? ""));

  const fmtDate = (s) => {
    const t = String(s || "").trim();
    if (!t) return "";
    let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) return t;
    return t;
  };

  const fmtMonth = (s) => {
    const t = String(s || "").trim();
    if (!t) return "";
    const meses = [
      "janeiro", "fevereiro", "março", "abril", "maio", "junho",
      "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
    ];
    let m = t.match(/^(\d{4})-(\d{2})$/);
    if (m) return `${meses[Number(m[2]) - 1]} de ${m[1]}`;
    m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${meses[Number(m[2]) - 1]} de ${m[1]}`;
    return t;
  };

  const fmtIrRecibo = (s) => {
    const digits = String(s || "").replace(/\D/g, "");
    if (digits.length !== 14) return String(s || "").trim();
    return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}.${digits.slice(8, 10)}-${digits.slice(10)}`;
  };

  const blank = (s) => {
    const t = String(s || "").trim();
    return t ? esc(t) : "—";
  };

  function fotoDataUriOrEmpty(f) {
    try {
      const rel = String(f?.foto || "").trim();
      if (!rel) return "";
      const abs = path.join(UPLOADS_DIR, rel);
      if (!fs.existsSync(abs)) return "";
      const buf = fs.readFileSync(abs);
      const ext = (path.extname(rel).toLowerCase() || ".jpg").replace(".", "");
      const mime = ext === "png" ? "image/png" : "image/jpeg";
      return `data:${mime};base64,${buf.toString("base64")}`;
    } catch {
      return "";
    }
  }

  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[º°]/g, "")
      .replace(/[\.\-–—_/]/g, " ")
      .replace(/\s+/g, " ")
      .toLowerCase()
      .trim();

  function groupLabel(f) {
  const trf = String(f?.trfInfo || f?.transferido || "").trim();
  const opm = String(f?.opmAtual || f?.opm || f?.rpt || f?.status || "").trim();

  const trfNorm = norm(trf);
  const opmNorm = norm(opm);

  if (trfNorm && trfNorm !== "em") return "Transferido";

  if (opmNorm.includes("forca tatica") || opmNorm === "ft") return "Força Tática";
  if (opmNorm.includes("1 cia") || opmNorm.includes("1 a cia") || opmNorm.includes("1ª cia")) return "1ª Cia";
  if (opmNorm.includes("2 cia") || opmNorm.includes("2 a cia") || opmNorm.includes("2ª cia")) return "2ª Cia";
  if (opmNorm.includes("3 cia") || opmNorm.includes("3 a cia") || opmNorm.includes("3ª cia")) return "3ª Cia";
  if (opmNorm === "em" || opmNorm.startsWith("em ")) return "EM";

  return opm ? String(opm).trim() : "Outros";
}

  

const GROUP_ORDER = ["EM", "Força Tática", "1ª Cia", "2ª Cia", "3ª Cia", "Transferido", "Outros"];

function parsePromoKey(f) {
  const raw =
    f.ultimaPromocao ||
    f.dataUltimaPromocao ||
    f.dataUltimaPromo ||
    f.dtUltPromocao ||
    f.dataPromocao ||
    "";

  if (!raw) return null;

  const s = String(raw).trim();

  let m = s.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})$/);
  if (m) return Number(`${m[1]}${m[2]}${m[3]}`);

  m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
  if (m) return Number(`${m[3]}${m[2]}${m[1]}`);

  return null;
}

function getReChronoKey(f) {
  const raw = String(f.re || "").replace(/\D/g, "");
  if (!raw) return Number.MAX_SAFE_INTEGER;

  const p2 = parseInt(raw.slice(0, 2), 10);

  if (!Number.isNaN(p2) && p2 >= 70 && p2 <= 99) {
    const suffix = parseInt(raw.slice(2), 10) || 0;
    return (1900 + p2) * 1_000_000 + suffix;
  }

  const p3 = parseInt(raw.slice(0, 3), 10);
  if (!Number.isNaN(p3)) {
    const suffix = parseInt(raw.slice(3), 10) || 0;
    return (1900 + p3) * 1_000_000 + suffix;
  }

  return parseInt(raw, 10) || Number.MAX_SAFE_INTEGER;
}

function getRankWeight(f) {
  const p = String(
    f.posto ||
    f.postoGrad ||
    f.posto_graduacao ||
    f.postoGraduacao ||
    f.graduacao ||
    f.grad ||
    ""
  )
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[º°]/g, "")
    .replace(/[\.\-–—_/]/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();

  if (p.includes("coronel") || p === "cel") return 1;
  if (p.includes("ten cel") || p === "tc") return 2;
  if (p.includes("major")) return 3;
  if (p.includes("capitao") || p === "cap") return 4;
  if (p.includes("1 tenente") || p.includes("1 ten")) return 5;
  if (p.includes("2 tenente") || p.includes("2 ten")) return 6;
  if (p.includes("asp")) return 7;
  if (p.includes("subten")) return 8;
  if (p.includes("1 sarg")) return 9;
  if (p.includes("2 sarg")) return 10;
  if (p.includes("3 sarg")) return 11;
  if (p.includes("cabo") || p === "cb") return 12;
  if (p.includes("soldado") || p === "sd") return 13;

  return 99;
}

function sortGroupRecords(arr) {
  return (arr || []).slice().sort((a, b) => {
    const ra = getRankWeight(a);
    const rb = getRankWeight(b);
    if (ra !== rb) return ra - rb;

    const da = parsePromoKey(a);
    const db = parsePromoKey(b);

    if (da && db && da !== db) return da - db;
    if (da && !db) return -1;
    if (!da && db) return 1;

    return getReChronoKey(a) - getReChronoKey(b);
  });
}

const groups = new Map();

for (const f of list) {
  const g = groupLabel(f);
  if (!groups.has(g)) groups.set(g, []);
  groups.get(g).push(f);
}

for (const [g, items] of groups.entries()) {
  groups.set(g, sortGroupRecords(items));
}

const orderedGroupNames = [
  ...GROUP_ORDER.filter((g) => groups.has(g) && g !== "Outros"),
  ...Array.from(groups.keys()).filter((g) => !GROUP_ORDER.includes(g) && g !== "Outros")
];

const sumarioRows = orderedGroupNames
  .map((g, i) => {
    const arr = groups.get(g) || [];
    return `
      <tr>
        <td>${i + 1}</td>
        <td>${esc(g)}</td>
        <td style="text-align:right">${arr.length}</td>
      </tr>
    `;
  })
  .join("");



  const kv = (label, value) => `
    <div class="kv">
      <div class="k">${esc(label)}</div>
      <div class="v">${blank(value)}</div>
    </div>
  `;

  const section = (title, body) => `
    <div class="sec">
      <div class="sec-title">${esc(title)}</div>
      ${body}
    </div>
  `;

  function renderArmasParticulares(f) {
    const idxs = new Set();
    Object.keys(f || {}).forEach((k) => {
      const m = k.match(/^arma(\d+)(Tipo|Calibre|Marca|Numero|Craf)$/);
      if (m) idxs.add(Number(m[1]));
    });

    const rows = [...idxs]
      .sort((a, b) => a - b)
      .map((i) => {
        const tipo = f[`arma${i}Tipo`] || "";
        const calibre = f[`arma${i}Calibre`] || "";
        const marca = f[`arma${i}Marca`] || "";
        const numero = f[`arma${i}Numero`] || "";
        const craf = f[`arma${i}Craf`] || "";

        if (!tipo && !calibre && !marca && !numero && !craf) return "";

        return `
          <div class="mini-card">
            <div class="mini-title">Arma ${i}</div>
            <div class="mini-grid">
              ${kv("Tipo", tipo)}
              ${kv("Calibre", calibre)}
              ${kv("Marca", marca)}
              ${kv("Número", numero)}
              ${kv("CRAF nº", craf)}
            </div>
          </div>
        `;
      })
      .filter(Boolean)
      .join("");

    return rows || `<div class="empty-sec">Nenhum cadastro de arma particular.</div>`;
  }

  function renderVeiculos(f) {
    const idxs = new Set();
    Object.keys(f || {}).forEach((k) => {
      const m = k.match(/^veic(\d+)(Marca|Modelo|Cor|Ano|Placa|Lic|CartaoEstac|CartaoVal|CartaoNum)$/);
      if (m) idxs.add(Number(m[1]));
    });

    const rows = [...idxs]
      .sort((a, b) => a - b)
      .map((i) => {
        const marca = f[`veic${i}Marca`] || "";
        const modelo = f[`veic${i}Modelo`] || "";
        const cor = f[`veic${i}Cor`] || "";
        const ano = f[`veic${i}Ano`] || "";
        const placa = f[`veic${i}Placa`] || "";
        const lic = fmtMonth(f[`veic${i}Lic`] || "");
        const cartaoNum = f[`veic${i}CartaoNum`] || "";
        const cartaoVal = fmtDate(f[`veic${i}CartaoVal`] || "");
        const cartaoEstac = f[`veic${i}CartaoEstac`] || "";
        const autorizadoPor = f[`veic${i}AutorizadoPor`] || "";


        if (!marca && !modelo && !cor && !ano && !placa && !lic && !cartaoNum && !cartaoVal && !cartaoEstac && !autorizadoPor) return "";

        return `
         <div class="mini-grid">
          ${autorizadoPor ? kv("Autorizado por", autorizadoPor) : ""}
          ${cartaoEstac ? kv("Cartão de estacionamento", cartaoEstac) : ""}
          ${cartaoVal ? kv("Cartão/Validade", cartaoVal) : ""}
          ${cartaoNum ? kv("Nº do cartão", cartaoNum) : ""}
          ${marca ? kv("Marca", marca) : ""}
          ${modelo ? kv("Modelo", modelo) : ""}
          ${cor ? kv("Cor", cor) : ""}
          ${ano ? kv("Ano", ano) : ""}
          ${placa ? kv("Placa", placa) : ""}
          ${lic ? kv("Licenciamento", lic) : ""}
        </div>
        `;
      })
      .filter(Boolean)
      .join("");

    return rows || `<div class="empty-sec">Nenhum veículo cadastrado.</div>`;
  }

  function renderIr(f) {
    const years = [];
    Object.keys(f || {}).forEach((k) => {
      const m = k.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
      if (m) years.push(m[1]);
    });

    const uniq = [...new Set(years)].sort((a, b) => Number(b) - Number(a));

    const rows = uniq.map((y) => {
      const entregueEm = fmtDate(f[`ir${y}EntregueEm`] || "");
      const recebidoPor = f[`ir${y}RecebidoPor`] || "";
      const recibo = fmtIrRecibo(f[`ir${y}Recibo`] || "");

      if (!entregueEm && !recebidoPor && !recibo) return "";

      return `
        <div class="mini-card">
          <div class="mini-title">IR ${esc(y)}</div>
          <div class="mini-grid mini-grid-3">
            ${kv("Entregue em", entregueEm)}
            ${kv("Recebido por", recebidoPor)}
            ${kv("Recibo", recibo)}
          </div>
        </div>
      `;
    }).filter(Boolean).join("");

    if (rows) return rows;

    const ent = fmtDate(f.irEntregueEm || "");
    const rec = f.irRecebidoPor || "";
    const rcb = fmtIrRecibo(f.irRecibo || "");

    if (!ent && !rec && !rcb) {
      return `<div class="empty-sec">Nenhum IR cadastrado.</div>`;
    }

    return `
      <div class="mini-card">
        <div class="mini-title">IR</div>
        <div class="mini-grid mini-grid-3">
          ${kv("Entregue em", ent)}
          ${kv("Recebido por", rec)}
          ${kv("Recibo", rcb)}
        </div>
      </div>
    `;
  }

  function renderPjmd(f) {
    const idxs = new Set();
    Object.keys(f || {}).forEach((k) => {
      const m = k.match(/^pjmd(\d+)(Data|Proc|Num|Pun|Resumo|Bopm|Bopc)$/);
      if (m) idxs.add(Number(m[1]));
    });

    const rows = [...idxs]
      .sort((a, b) => a - b)
      .map((i) => {
        const proc = f[`pjmd${i}Proc`] || "";
        const num = f[`pjmd${i}Num`] || "";
        const bopm = f[`pjmd${i}Bopm`] || "";
        const bopc = f[`pjmd${i}Bopc`] || "";
        const pun = f[`pjmd${i}Pun`] || "";
        const data = fmtDate(f[`pjmd${i}Data`] || "");
        const resumo = f[`pjmd${i}Resumo`] || "";

        if (!proc && !num && !bopm && !bopc && !pun && !data && !resumo) return "";

        return `
          <div class="mini-card">
            <div class="mini-title">Registro ${i}</div>
            <div class="mini-grid">
              ${kv("Procedimento", proc)}
              ${kv("Nº", num)}
              ${kv("BOPM nº", bopm)}
              ${kv("BOPC nº", bopc)}
              ${kv("Punição", pun)}
              ${kv("Data", data)}
              <div class="kv span-3">
                <div class="k">Resumo</div>
                <div class="v">${blank(resumo)}</div>
              </div>
            </div>
          </div>
        `;
      })
      .filter(Boolean)
      .join("");

    return rows || `<div class="empty-sec">Nenhum registro.</div>`;
  }

  function renderCard(f, idx) {
    const foto = fotoDataUriOrEmpty(f);
    const nome = v(f, "nomeCompleto") || v(f, "nome");
    const guerra = v(f, "nomeGuerra");
    const posto = v(f, "posto") || v(f, "graduacao") || v(f, "graduação");
    const re = v(f, "re");

    return `
      <div class="card">
        <div class="head">
          <div class="idx">${idx}</div>
          <div class="avatar">
            ${foto ? `<img src="${foto}" />` : `<div class="avatar-fallback">?</div>`}
          </div>
          <div class="title">
            <div class="nome">
              ${esc(nome)}
              ${guerra ? ` <span class="guerra">(${esc(guerra)})</span>` : ""}
            </div>
            <div class="meta">${esc(posto)} • RE ${esc(re)}</div>
          </div>
        </div>

        <div class="grid-3">
          ${kv("CPF", v(f, "cpf"))}
          ${kv("Láurea", v(f, "laurea"))}
          ${kv("Nascimento", fmtDate(v(f, "nascimento")))}
          ${kv("Opm atual", v(f, "opmAtual", "rpt", "opm"))}
          ${kv("Transferido/RPT", v(f, "trfInfo", "transferido"))}
          ${kv("Data da transferência", fmtDate(v(f, "trfData")))}
          ${kv("Apresentado no 29.BPM/I", fmtDate(v(f, "data-inclusao")))}
          ${kv("OPM anterior", v(f, "opm-origem", "opmOrigem"))}
          ${kv("Última promoção", fmtDate(v(f, "ultimaPromocao")))}
          ${kv("SAT", v(f, "sat"))}
          ${kv("Idade", v(f, "idade"))}
          ${kv("Nome do cônjuge", v(f, "conjugeNome"))}
          ${kv("Órgão público", v(f, "orgaoPublico"))}
          ${kv("Endereço", v(f, "endereco"))}
          ${kv("Bairro", v(f, "bairro"))}
          ${kv("Cidade", v(f, "cidade"))}
          ${kv("Telefone #", v(f, "telefone1"))}
          ${kv("Contato #", v(f, "telefone2"))}
          ${kv("Email PM", v(f, "emailPm", "emailPM"))}
          ${kv("Email particular", v(f, "emailParticular"))}
        </div>

        ${section("Documentos", `
          <div class="grid-4">
            ${kv("Validade CNH", fmtMonth(v(f, "cnhValidade", "validadeCnh")))}
            ${kv("Categoria", v(f, "categoriaCnh", "cnhCategoria"))}
            ${kv("Registro nº", v(f, "registro", "registroNumero"))}
            ${kv("CPF", v(f, "cpf"))}
          </div>
        `)}

        ${(() => {
          const armaPmesp = v(f, "armaPMESP");
          const algema = v(f, "algema");
          const colete = v(f, "colete");
          const armasPartHtml = renderArmasParticulares(f);
          const hasMaterialBase = !!(armaPmesp || algema || colete);
          const hasArmaParticular = !/Nenhum cadastro de arma particular\./i.test(armasPartHtml);

          if (!hasMaterialBase && !hasArmaParticular) {
            return section("Material bélico", `<div class="empty-sec">Nenhum material bélico cadastrado.</div>`);
          }

          return section("Material bélico", `
            ${hasMaterialBase ? `
              <div class="grid-3">
                ${kv("Arma PMESP", armaPmesp)}
                ${kv("Algema", algema)}
                ${kv("Colete", colete)}
              </div>
            ` : ""}
            ${hasArmaParticular ? `
              <div class="subsec-title">Cadastro de arma particular</div>
              ${armasPartHtml}
            ` : ""}
          `);
        })()}

        ${(() => {
          const autorizadoPor = v(f, "veicAutorizadoPor");
          const veiculosHtml = renderVeiculos(f);
          const hasVeiculos = !/Nenhum veículo cadastrado\./i.test(veiculosHtml);

          if (!autorizadoPor && !hasVeiculos) {
            return section("Veículos", `<div class="empty-sec">Nenhum veículo cadastrado.</div>`);
          }

          return section("Veículos", `
            ${autorizadoPor ? `
              <div class="grid-3">
                ${kv("Autorizado por", autorizadoPor)}
              </div>
            ` : ""}
            ${hasVeiculos ? veiculosHtml : ""}
          `);
        })()}

        ${section("Imposto de renda", renderIr(f))}
        ${(() => {
        const pjmdHtml = renderPjmd(f);
        const hasPjmd = !/Nenhum registro\./i.test(pjmdHtml);

        return section(
          "Justiça e Disciplina",
          hasPjmd ? pjmdHtml : `<div class="empty-sec">Nenhum registro de justiça e disciplina.</div>`
        );
      })()}
      </div>
    `;
  }

  const sectionsHtml = orderedGroupNames
    .map((gname, gi) => {
      const arr = sortGroupRecords(groups.get(gname) || []);
      const cards = arr
  .map((f, i) => `<div class="record-page">${renderCard(f, i + 1)}</div>`)
  .join("");
      const breakClass = gi === 0 ? "" : "page-break";

      return `
        ${buildSectionCover(esc(gname), arr.length)}

        <section class="group ${breakClass}">
          ${cards}
        </section>
      `;
    })
    .join("");

  const html = `
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Backup Cadastros</title>
<style>
  @page { size: A4; margin: 8mm 10mm 8mm 10mm; }

  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }

 body {
  font-family: Arial, sans-serif;

  .section-cover{
  display:flex;
  align-items:center;
  justify-content:center;
  height:100vh;
  page-break-after:always;
}

.section-inner{
  text-align:center;
}

.section-title{
  font-size:90px;
  font-weight:800;
  letter-spacing:4px;
}

.section-count{
  font-size:46px;
  margin-top:6px;
  color:#6b7280;
}

.section-logo{
  margin-top:30px;
  opacity:0.08;
}

.section-logo img{
  width:260px;
}


  font-size: 12px;
  color: #111827;
  background: #fff;
  counter-reset: page;
  padding-bottom: 0;
}

  .report-page {
    position: relative;
    min-height: calc(297mm - 28mm);
  }

  .secret-stamp {
    position: fixed;
    right: 2mm;
    top: 50%;
    transform: translateY(-50%) rotate(180deg);
    writing-mode: vertical-rl;
    letter-spacing: 4px;
    font-size: 18px;
    font-weight: 900;
    color: #d74b42;
    opacity: .95;
    z-index: 20;
  }

 .footer-left,
.footer-center,
.footer-right {
  position: fixed;
  bottom: 1mm;
  font-size: 10px;
  font-weight: 700;
  color: #111827;
  z-index: 999;
  line-height: 1;
  white-space: nowrap;
}

  .footer-left { left: 2mm; }
.footer-center { left: 50%; transform: translateX(-50%); width: max-content; }
.footer-right { right: 2mm; }

  .page-number::after { content: counter(page); }
  .page-count::after { content: counter(pages); }

  .cover {
    page-break-after: always;
    min-height: 250mm;
    position: relative;
    padding-top: 4mm;
  }

  .cover-top {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 12px;
  }

  .cover-badge {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    background: #eef2f7;
    border: 1px solid #d7dee8;
    color: #5b6472;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 900;
  }

  .cover-app {
    font-size: 18px;
    font-weight: 800;
    line-height: 1.1;
  }

  .cover-sub {
    font-size: 12px;
    color: #334155;
    font-weight: 700;
  }

  h1 {
    margin: 10px 0 4px;
    font-size: 36px;
    line-height: 1.05;
  }

  .cover-desc {
    color: #475569;
    margin-bottom: 14px;
  }

  .pill-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }

  .pill {
    border: 1px solid #d1d5db;
    border-radius: 999px;
    background: #f8fafc;
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 800;
  }

  .summary-title {
    font-size: 22px;
    font-weight: 900;
    margin: 22px 0 4px;
  }

  .summary-sub {
    color: #6b7280;
    margin-bottom: 10px;
  }

  table.summary {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  table.summary th,
  table.summary td {
    border: 1px solid #d1d5db;
    padding: 6px 8px;
    text-align: left;
  }

  table.summary th {
    background: #f3f4f6;
    font-weight: 900;
  }

  .page-break {
    page-break-before: always;
    break-before: page;
  }

  .group {
    margin-bottom: 20px;
  }

  .group-title {
    background: #f3f4f6;
    border: 1px solid #d1d5db;
    border-radius: 12px;
    padding: 10px 14px;
    font-size: 24px;
    font-weight: 900;
    margin: 0 0 12px;
  }

  .group-count {
    color: #6b7280;
    font-weight: 900;
  }

  .record-page {
  page-break-before: always;
  break-before: page;
  page-break-inside: avoid;
  break-inside: avoid;
  min-height: calc(297mm - 30mm);
  padding-bottom: 12mm;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}

.group .record-page:first-of-type {
  page-break-before: auto;
  break-before: auto;
}

  .card {
  border: 1px solid #d1d5db;
  border-radius: 14px;
  padding: 12px;
  margin-bottom: 0;
  page-break-inside: avoid;
  break-inside: avoid;
  background: #fff;
  overflow: hidden;
}

  .head {
    display: flex;
    gap: 12px;
    align-items: center;
    padding-bottom: 10px;
    border-bottom: 1px solid #e5e7eb;
    margin-bottom: 10px;
  }

  .idx {
    min-width: 34px;
    height: 34px;
    border-radius: 10px;
    background: #0f172a;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 900;
  }

  .avatar {
    width: 58px;
    height: 58px;
    border-radius: 10px;
    background: #e5e7eb;
    overflow: hidden;
    border: 1px solid #cbd5e1;
  }

  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-weight: 900;
    color: #475569;
  }

  .title { flex: 1; min-width: 0; }
  .nome {
    font-size: 18px;
    font-weight: 900;
    line-height: 1.15;
  }

  .guerra {
    color: #64748b;
    font-size: 14px;
    font-weight: 800;
  }

  .meta {
    margin-top: 4px;
    font-size: 14px;
    color: #374151;
    font-weight: 800;
  }

  .grid-3,
  .grid-4,
  .mini-grid {
    display: grid;
    gap: 8px 10px;
  }

  .grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .grid-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .mini-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .mini-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }

  .kv {
    border: 1px solid #d8dee6;
    border-radius: 10px;
    padding: 8px 10px;
    background: #fafafa;
    min-width: 0;
  }

  .k {
    font-size: 11px;
    color: #64748b;
    font-weight: 900;
    margin-bottom: 4px;
  }

  .v {
    font-size: 12px;
    font-weight: 800;
    color: #0f172a;
    word-break: break-word;
    white-space: pre-wrap;
  }

  .sec {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #e5e7eb;
  page-break-inside: avoid;
  break-inside: avoid;
  overflow: hidden;
}

  .sec-title {
    font-size: 13px;
    font-weight: 900;
    color: #0f172a;
    text-transform: uppercase;
    margin-bottom: 8px;
  }

  .subsec-title {
    margin: 10px 0 6px;
    font-size: 12px;
    font-weight: 900;
    color: #475569;
  }

  .mini-card {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 8px;
  margin-top: 8px;
  background: #fcfcfc;
  page-break-inside: avoid;
  break-inside: avoid;
  overflow: hidden;
}

  .mini-title {
    font-size: 12px;
    font-weight: 900;
    color: #0f172a;
    margin-bottom: 6px;
  }

  .empty-sec {
    color: #6b7280;
    font-style: italic;
    padding: 2px 0;
  }

  .span-3 { grid-column: 1 / -1; }
</style>
</head>
<body>
  <div class="secret-stamp">SECRETO</div>
  <div class="footer-left">Uso interno • Secreto</div>
  <div class="footer-center">Página <span class="page-number"></span> de <span class="page-count"></span></div>
  <div class="footer-right">Projeto-Argos</div>

  <section class="cover">
    <div class="cover-top">
      <div class="cover-badge">A</div>
      <div>
        <div class="cover-app">Projeto-Argos</div>
        <div class="cover-sub">Backup de Cadastros (foto do estado)</div>
      </div>
    </div>

    <h1>Backup de cadastros</h1>
    <div class="cover-desc">Relatório completo agrupado por filtro institucional.</div>

    <div class="pill-row">
      <div class="pill">Total: ${list.length}</div>
      <div class="pill">Gerado em: ${esc(generatedAt)}</div>
    </div>

    <div class="summary-title">Sumário por filtro</div>
    <div class="summary-sub">Cada seção inicia em uma nova página.</div>

    <table class="summary">
      <thead>
        <tr>
          <th style="width:50px">#</th>
          <th>Filtro</th>
          <th style="width:90px;text-align:right">Qtd.</th>
        </tr>
      </thead>
      <tbody>
        ${sumarioRows}
      </tbody>
    </table>
  </section>

  ${sectionsHtml}
</body>
</html>
`;
  return html;
}





// PDF único com todos os cadastros (backup) — admin
app.post("/api/backup/pdf/cadastros", requireAuth, requireAdmin, async (req, res) => {
  let browser = null;

  try {
    ensureDir(BACKUP_PDF_DIR);
    ensureDir(BACKUP_PDF_CADASTROS_DIR);

    cleanupOldPdfs(BACKUP_PDF_CADASTROS_DIR, KEEP_LAST_PDFS);

    const filename = `backup-cadastros-${tsNow()}.pdf`;
    const outPath = path.join(BACKUP_PDF_CADASTROS_DIR, filename);

    const employees = readEmployees();

    const html =
      typeof buildBackupCadastrosHTML === "function"
        ? buildBackupCadastrosHTML(employees)
        : `<!doctype html>
           <html><head><meta charset="utf-8"><title>Backup</title></head>
           <body><pre>${JSON.stringify(employees, null, 2)}</pre></body></html>`;

    // ======================= DIAG / HTML MODE =======================
    const mode = String(req.query.mode || "").toLowerCase();

    if (mode === "html") {
      res.setHeader("content-type", "text/html; charset=utf-8");
      return res.status(200).send(html);
    }

    // ======================= GERA PDF =======================
    const guessChrome = () => {
      const cands = [
        process.env.PUPPETEER_EXECUTABLE_PATH,
        process.env.CHROME_BIN,
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
      ].filter(Boolean);

      for (const p of cands) {
        try { if (fs.existsSync(p)) return p; } catch { }
      }
      return null;
    };

    const executablePath = guessChrome();

    const launchOpts = {
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    };

    if (executablePath) launchOpts.executablePath = executablePath;

    browser = await puppeteer.launch(launchOpts);

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });

    try { await page.emulateMediaType("print"); } catch { }

    await page.pdf({
      path: outPath,
      format: "A4",
      printBackground: true,
      margin: { top: "10mm", right: "10mm", bottom: "14mm", left: "10mm" },
    });

    try { await browser.close(); } catch { }
    browser = null;

    // AUDIT
    try {
      let bytes = 0;
      try { bytes = fs.statSync(outPath).size; } catch { }
      auditWrite({
        action: "backup.pdf.cadastros",
        ok: true,
        target: { filename, bytes },
        ...auditReqMeta(req),
        user: req.session?.user,
      });
    } catch { }

    return res.download(outPath, filename);

  } catch (err) {
    console.error("[ATS] Backup PDF cadastros falhou:", err);
    return res.status(500).json({
      error: "backup-pdf-failed",
      detail: String(err?.message || err),
    });
  } finally {
    try { if (browser) await browser.close(); } catch { }
    browser = null;
  }
});




// --------------------------- START SERVER ----------------------------
const os = require("os");

const HOST = process.env.HOST || "0.0.0.0"; // ✅ aceita LAN
app.listen(PORT, HOST, () => {
  const nets = os.networkInterfaces();
  const ips = [];

  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      // ignora IPv6 e internos
      if (net.family !== "IPv4" || net.internal) continue;
      ips.push(net.address);
    }
  }

  console.log(`Servidor rodando em http://${HOST === "0.0.0.0" ? "0.0.0.0" : HOST}:${PORT}`);
  if (ips.length) {
    console.log("[ATS] Acessos LAN possíveis:");
    ips.forEach((ip) => console.log(` - http://${ip}:${PORT}`));
  } else {
    console.log("[ATS] Nenhum IPv4 LAN detectado (somente localhost?)");
  }

  console.log("[ATS] __dirname =", __dirname);
  console.log("[ATS] cwd      =", process.cwd());
  console.log("[ATS] pid      =", process.pid);
  console.log("[ATS] backup route armed?  POST /api/backup/system");
});