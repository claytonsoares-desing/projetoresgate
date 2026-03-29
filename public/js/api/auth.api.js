import { apiFetch } from "./client.js";

export function login(payload) {
  return apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getSession() {
  return apiFetch("/api/auth/me");
}

export function logout() {
  return apiFetch("/api/auth/logout", {
    method: "POST",
  });
}