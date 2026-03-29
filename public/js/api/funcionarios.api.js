import { apiFetch } from "./client.js";

export function listFuncionarios() {
  return apiFetch("/api/funcionarios");
}

export function createFuncionario(payload) {
  return apiFetch("/api/funcionarios", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}