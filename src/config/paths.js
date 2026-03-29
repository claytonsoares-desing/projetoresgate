const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "../..");
const DB_DIR = path.join(ROOT_DIR, "db");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

const EMPLOYEES_FILE = path.join(DB_DIR, "employees.json");
const USERS_FILE = path.join(DB_DIR, "users.json");

module.exports = {
  ROOT_DIR,
  DB_DIR,
  PUBLIC_DIR,
  EMPLOYEES_FILE,
  USERS_FILE,
};