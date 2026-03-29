import {
  listFuncionarios,
  createFuncionario,
} from "../api/funcionarios.api.js";
import { setState, getState } from "../state/store.js";

function outputEl() {
  return document.getElementById("output");
}

function listEl() {
  return document.getElementById("funcionariosList");
}

function showOutput(data) {
  outputEl().textContent = JSON.stringify(data, null, 2);
}

export function renderFuncionarios(items = []) {
  const el = listEl();
  if (!el) return;

  if (!Array.isArray(items) || items.length === 0) {
    el.innerHTML = `<li>Nenhum funcionário cadastrado.</li>`;
    return;
  }

  el.innerHTML = items
    .map(
      (item) => `
        <li>
          <strong>${item.nome || "(Sem nome)"}</strong><br />
          <span>R.E.: ${item.re || "-"}</span>
        </li>
      `
    )
    .join("");
}

export async function handleListFuncionarios() {
  try {
    const data = await listFuncionarios();
    setState({ funcionarios: data });
    renderFuncionarios(data);
    showOutput(data);
  } catch (err) {
    showOutput({ error: err.message });
  }
}

export async function handleCreateFuncionario() {
  try {
    const now = Date.now().toString().slice(-6);
    const payload = {
      re: `${now}-X`,
      nome: `Teste ${now}`,
    };

    const data = await createFuncionario(payload);
    showOutput(data);

    const current = getState().funcionarios || [];
    const next = [...current, data];
    setState({ funcionarios: next });
    renderFuncionarios(next);
  } catch (err) {
    showOutput({ error: err.message });
  }
}

export function bindFuncionariosUI() {
  document
    .getElementById("listBtn")
    ?.addEventListener("click", handleListFuncionarios);

  document
    .getElementById("createBtn")
    ?.addEventListener("click", handleCreateFuncionario);
}