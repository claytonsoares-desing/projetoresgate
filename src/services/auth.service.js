const crypto = require("crypto");
const { readUsers, saveUsers } = require("../repositories/users.repo");

function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password || "")).digest("hex");
}

function sanitizeUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    username: user.username,
    role: user.role || "readonly",
    mustChangePassword: !!user.mustChangePassword,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
  };
}

function findUserByUsername(username) {
  const users = readUsers();
  const key = String(username || "").trim().toLowerCase();

  return users.find((u) => String(u.username || "").trim().toLowerCase() === key) || null;
}

function authenticate(username, password) {
  const user = findUserByUsername(username);

  if (!user) {
    const err = new Error("Usuário ou senha inválidos.");
    err.status = 401;
    throw err;
  }

  const incomingHash = hashPassword(password);
  if (user.passwordHash !== incomingHash) {
    const err = new Error("Usuário ou senha inválidos.");
    err.status = 401;
    throw err;
  }

  return sanitizeUser(user);
}

function createUser({ username, password, role = "readonly", mustChangePassword = false }) {
  const users = readUsers();

  const normalizedUsername = String(username || "").trim().toLowerCase();
  const plainPassword = String(password || "").trim();

  if (!normalizedUsername) {
    const err = new Error("Username é obrigatório.");
    err.status = 400;
    throw err;
  }

  if (!plainPassword) {
    const err = new Error("Senha é obrigatória.");
    err.status = 400;
    throw err;
  }

  const exists = users.some(
    (u) => String(u.username || "").trim().toLowerCase() === normalizedUsername
  );

  if (exists) {
    const err = new Error("Já existe um usuário com esse username.");
    err.status = 409;
    throw err;
  }

  const now = new Date().toISOString();

  const newUser = {
    id: Date.now().toString(),
    username: normalizedUsername,
    passwordHash: hashPassword(plainPassword),
    role: role === "admin" ? "admin" : "readonly",
    mustChangePassword: !!mustChangePassword,
    createdAt: now,
    updatedAt: now,
  };

  users.push(newUser);
  saveUsers(users);

  return sanitizeUser(newUser);
}

function changePassword(username, newPassword) {
  const users = readUsers();
  const normalizedUsername = String(username || "").trim().toLowerCase();
  const idx = users.findIndex(
    (u) => String(u.username || "").trim().toLowerCase() === normalizedUsername
  );

  if (idx === -1) {
    const err = new Error("Usuário não encontrado.");
    err.status = 404;
    throw err;
  }

  const plainPassword = String(newPassword || "").trim();
  if (!plainPassword) {
    const err = new Error("Nova senha inválida.");
    err.status = 400;
    throw err;
  }

  users[idx].passwordHash = hashPassword(plainPassword);
  users[idx].mustChangePassword = false;
  users[idx].updatedAt = new Date().toISOString();

  saveUsers(users);

  return sanitizeUser(users[idx]);
}

module.exports = {
  hashPassword,
  sanitizeUser,
  findUserByUsername,
  authenticate,
  createUser,
  changePassword,
};