const fs = require("fs");
const path = require("path");
const { DB_DIR, USERS_FILE } = require("../config/paths");

function ensureDbDir() {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
}

function ensureUsersFile() {
  ensureDbDir();

  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, "[]", "utf8");
  }
}

function readUsers() {
  ensureUsersFile();

  const raw = fs.readFileSync(USERS_FILE, "utf8").trim();
  if (!raw) return [];

  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error("[RESGATE] Erro ao ler users.json:", err.message);
    return [];
  }
}

function saveUsers(list) {
  ensureUsersFile();

  const safeList = Array.isArray(list) ? list : [];
  fs.writeFileSync(USERS_FILE, JSON.stringify(safeList, null, 2), "utf8");
  return safeList;
}

module.exports = {
  readUsers,
  saveUsers,
};