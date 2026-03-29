const express = require("express");
const {
  authenticate,
  changePassword,
} = require("../services/auth.service");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/login", (req, res) => {
  try {
    const { username, password } = req.body || {};
    const user = authenticate(username, password);

    req.session.user = user;

    res.json({
      ok: true,
      user,
    });
  } catch (err) {
    res.status(err.status || 500).json({
      error: err.message || "Erro ao fazer login.",
    });
  }
});

router.post("/logout", (req, res) => {
  if (!req.session) {
    return res.json({ ok: true });
  }

  req.session.destroy(() => {
    res.clearCookie("resgate.sid");
    res.json({ ok: true });
  });
});

router.get("/me", (req, res) => {
  const user = req.session?.user || null;

  if (!user) {
    return res.status(401).json({
      error: "Não autenticado.",
    });
  }

  res.json({
    ok: true,
    user,
  });
});

router.post("/change-password", requireAuth, (req, res) => {
  try {
    const currentUser = req.session.user;
    const { newPassword } = req.body || {};

    const updatedUser = changePassword(currentUser.username, newPassword);
    req.session.user = updatedUser;

    res.json({
      ok: true,
      user: updatedUser,
    });
  } catch (err) {
    res.status(err.status || 500).json({
      error: err.message || "Erro ao alterar senha.",
    });
  }
});

module.exports = router;