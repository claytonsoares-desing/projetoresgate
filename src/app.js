const express = require("express");
const path = require("path");
const session = require("express-session");

const authRoutes = require("./routes/auth.routes");
const funcionariosRoutes = require("./routes/funcionarios.routes");
const { ensureAdminUser } = require("./bootstrap/ensureAdminUser");

const app = express();

ensureAdminUser();

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    name: "resgate.sid",
    secret: process.env.SESSION_SECRET || "resgate-dev-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

app.use(express.static(path.resolve(__dirname, "../public")));

app.use("/api/auth", authRoutes);
app.use("/api/funcionarios", funcionariosRoutes);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "Projeto Resgate",
    timestamp: new Date().toISOString(),
  });
});

module.exports = app;