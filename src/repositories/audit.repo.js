const fs = require("fs");
const { DB_DIR } = require("../config/paths");
const path = require("path");

const AUDIT_FILE = path.join(DB_DIR, "resgate-audit.jsonl");

function ensureAuditFile() {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  if (!fs.existsSync(AUDIT_FILE)) {
    fs.writeFileSync(AUDIT_FILE, "", "utf8");
  }
}

function appendAudit(entry) {
  ensureAuditFile();

  const line = JSON.stringify(entry) + "\n";
  fs.appendFileSync(AUDIT_FILE, line, "utf8");
}

module.exports = {
  appendAudit,
};