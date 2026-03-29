const { readUsers } = require("../repositories/users.repo");
const { createUser } = require("../services/auth.service");

function ensureAdminUser() {
  const users = readUsers();

  if (users.length > 0) return;

  const tempPassword = "Admin@123";

  const admin = createUser({
    username: "admin",
    password: tempPassword,
    role: "admin",
    mustChangePassword: true,
  });

  console.log("[RESGATE] Usuário admin inicial criado.");
  console.log("[RESGATE] username: admin");
  console.log(`[RESGATE] senha temporária: ${tempPassword}`);

  return admin;
}

module.exports = {
  ensureAdminUser,
};