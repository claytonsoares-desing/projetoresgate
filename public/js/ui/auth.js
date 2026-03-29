import { login, getSession, logout } from "../api/auth.api.js";
import { setState } from "../state/store.js";

function outputEl() {
  return document.getElementById("output");
}

function sessionBadgeEl() {
  return document.getElementById("sessionBadge");
}

function usernameEl() {
  return document.getElementById("username");
}

function passwordEl() {
  return document.getElementById("password");
}

function showOutput(data) {
  outputEl().textContent = JSON.stringify(data, null, 2);
}

export function renderSession(user) {
  sessionBadgeEl().textContent = user
    ? `${user.username} (${user.role})`
    : "Não autenticado";
}

export async function handleLogin() {
  try {
    const data = await login({
      username: usernameEl().value,
      password: passwordEl().value,
    });

    setState({ sessionUser: data.user });
    renderSession(data.user);
    showOutput(data);
  } catch (err) {
    showOutput({ error: err.message });
  }
}

export async function handleMe() {
  try {
    const data = await getSession();
    setState({ sessionUser: data.user });
    renderSession(data.user);
    showOutput(data);
  } catch (err) {
    setState({ sessionUser: null });
    renderSession(null);
    showOutput({ error: err.message });
  }
}

export async function handleLogout() {
  try {
    const data = await logout();
    setState({ sessionUser: null, funcionarios: [] });
    renderSession(null);
    showOutput(data);

    const listEl = document.getElementById("funcionariosList");
    if (listEl) listEl.innerHTML = "";
  } catch (err) {
    showOutput({ error: err.message });
  }
}

export function bindAuthUI() {
  document.getElementById("loginBtn")?.addEventListener("click", handleLogin);
  document.getElementById("meBtn")?.addEventListener("click", handleMe);
  document.getElementById("logoutBtn")?.addEventListener("click", handleLogout);
}