const { appendAudit } = require("../repositories/audit.repo");

function logAction({ req, action, target = null }) {
  try {
    const user = req.session?.user;

    const entry = {
      timestamp: new Date().toISOString(),
      user: user?.username || "unknown",
      role: user?.role || "unknown",
      action,
      target,
      ip: req.ip || req.headers["x-forwarded-for"] || "unknown",
    };

    appendAudit(entry);
  } catch (err) {
    console.error("[AUDIT] erro ao registrar:", err.message);
  }
}

module.exports = {
  logAction,
};