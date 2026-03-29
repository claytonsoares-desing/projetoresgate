const express = require("express");
const {
  listFuncionarios,
  getFuncionarioByRe,
  createFuncionario,
  updateFuncionario,
  deleteFuncionario,
} = require("../services/funcionarios.service");
const { requireAuth } = require("../middleware/auth");
const { requireAdmin } = require("../middleware/requireAdmin");
const { logAction } = require("../services/audit.service");

const router = express.Router();

router.get("/", requireAuth, (req, res) => {
  const data = listFuncionarios();

  logAction({
    req,
    action: "LIST_FUNCIONARIOS",
  });

  res.json(data);
});

router.get("/:re", requireAuth, (req, res) => {
  const item = getFuncionarioByRe(req.params.re);

  if (!item) {
    return res.status(404).json({ error: "Funcionário não encontrado." });
  }

  logAction({
    req,
    action: "GET_FUNCIONARIO",
    target: req.params.re,
  });

  res.json(item);
});

router.post("/", requireAdmin, (req, res) => {
  try {
    const created = createFuncionario(req.body);

    logAction({
      req,
      action: "CREATE_FUNCIONARIO",
      target: created.re,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(err.status || 500).json({
      error: err.message || "Erro ao criar funcionário.",
    });
  }
});

router.put("/:re", requireAdmin, (req, res) => {
  try {
    const updated = updateFuncionario(req.params.re, req.body);

    logAction({
      req,
      action: "UPDATE_FUNCIONARIO",
      target: req.params.re,
    });

    res.json(updated);
  } catch (err) {
    res.status(err.status || 500).json({
      error: err.message || "Erro ao atualizar funcionário.",
    });
  }
});

router.delete("/:re", requireAdmin, (req, res) => {
  try {
    const removed = deleteFuncionario(req.params.re);

    logAction({
      req,
      action: "DELETE_FUNCIONARIO",
      target: req.params.re,
    });

    res.json({
      ok: true,
      removed,
    });
  } catch (err) {
    res.status(err.status || 500).json({
      error: err.message || "Erro ao excluir funcionário.",
    });
  }
});

module.exports = router;