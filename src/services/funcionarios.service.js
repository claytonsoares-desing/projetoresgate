const {
  readEmployees,
  saveEmployees,
} = require("../repositories/employees.repo");

function listFuncionarios() {
  return readEmployees();
}

function getFuncionarioByRe(re) {
  const list = readEmployees();
  return list.find((item) => String(item.re || "").trim() === String(re || "").trim()) || null;
}

function createFuncionario(payload) {
  const list = readEmployees();

  const novo = {
    ...payload,
    re: String(payload?.re || "").trim(),
  };

  if (!novo.re) {
    const err = new Error("R.E. é obrigatório.");
    err.status = 400;
    throw err;
  }

  const jaExiste = list.some((item) => String(item.re || "").trim() === novo.re);
  if (jaExiste) {
    const err = new Error("Já existe um funcionário com este R.E.");
    err.status = 409;
    throw err;
  }

  list.push(novo);
  saveEmployees(list);
  return novo;
}

function updateFuncionario(re, payload) {
  const list = readEmployees();
  const idx = list.findIndex((item) => String(item.re || "").trim() === String(re || "").trim());

  if (idx === -1) {
    const err = new Error("Funcionário não encontrado.");
    err.status = 404;
    throw err;
  }

  const atual = list[idx];
  const atualizado = {
    ...atual,
    ...payload,
    re: atual.re,
  };

  list[idx] = atualizado;
  saveEmployees(list);
  return atualizado;
}

function deleteFuncionario(re) {
  const list = readEmployees();
  const idx = list.findIndex((item) => String(item.re || "").trim() === String(re || "").trim());

  if (idx === -1) {
    const err = new Error("Funcionário não encontrado.");
    err.status = 404;
    throw err;
  }

  const removido = list[idx];
  list.splice(idx, 1);
  saveEmployees(list);
  return removido;
}

module.exports = {
  listFuncionarios,
  getFuncionarioByRe,
  createFuncionario,
  updateFuncionario,
  deleteFuncionario,
};