import { bindAuthUI, handleMe, renderSession } from "./ui/auth.js";
import { bindFuncionariosUI, renderFuncionarios } from "./ui/funcionarios.js";
import { subscribe } from "./state/store.js";

function bootstrap() {
  bindAuthUI();
  bindFuncionariosUI();

  subscribe((state) => {
    renderSession(state.sessionUser);
    renderFuncionarios(state.funcionarios);
  });

  renderSession(null);
  renderFuncionarios([]);
  handleMe();
}

window.addEventListener("DOMContentLoaded", bootstrap);