const fs = require("fs");
const { EMPLOYEES_FILE } = require("../config/paths");

function ensureEmployeesFile() {
  if (!fs.existsSync(EMPLOYEES_FILE)) {
    fs.writeFileSync(EMPLOYEES_FILE, "[]", "utf8");
  }
}

function readEmployees() {
  ensureEmployeesFile();

  const raw = fs.readFileSync(EMPLOYEES_FILE, "utf8").trim();
  if (!raw) return [];

  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error("[RESGATE] Erro ao ler employees.json:", err.message);
    return [];
  }
}

function saveEmployees(list) {
  const safeList = Array.isArray(list) ? list : [];
  fs.writeFileSync(EMPLOYEES_FILE, JSON.stringify(safeList, null, 2), "utf8");
  return safeList;
}

module.exports = {
  readEmployees,
  saveEmployees,
};