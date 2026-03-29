function requireAdmin(req, res, next) {
  const user = req.session?.user;

  if (!user) {
    return res.status(401).json({
      error: "Não autenticado.",
    });
  }

  if (user.role !== "admin") {
    return res.status(403).json({
      error: "Acesso negado.",
    });
  }

  next();
}

module.exports = {
  requireAdmin,
};