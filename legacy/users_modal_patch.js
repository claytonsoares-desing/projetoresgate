// users_modal_patch.js
(function () {
  if (window.__ATS_USERS_PATCH__) return;
  window.__ATS_USERS_PATCH__ = true;

  function isAdmin() {
    return window.__ATS_AUTH?.ok && window.__ATS_AUTH?.role === "admin";
  }

  function qs(sel, root = document) {
    return root.querySelector(sel);
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (m) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m]));
  }

  // fetch com cookie + parse seguro + mensagem útil
  async function apiFetch(url, options = {}) {
    const opt = {
      credentials: "include", // 👈 garante cookie de sessão
      cache: "no-store",
      ...options,
      headers: {
        ...(options.headers || {}),
      },
    };

    // se tiver body em objeto, transforma em JSON automaticamente
    if (opt.body && typeof opt.body === "object" && !(opt.body instanceof FormData)) {
      opt.headers["Content-Type"] = opt.headers["Content-Type"] || "application/json";
      opt.body = JSON.stringify(opt.body);
    }

    const r = await fetch(url, opt);
    const raw = await r.text();

    let data = {};
    try { data = JSON.parse(raw); } catch { }

    return { r, data, raw, status: r.status, ok: r.ok };
  }

  function openUsersModal() {
    if (document.getElementById("atsUsersOverlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "atsUsersOverlay";
    overlay.style.cssText =
      "position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:99999;";

    const box = document.createElement("div");
    box.style.cssText =
  "width:min(900px,92vw);max-height:85vh;border-radius:14px;padding:14px;overflow:auto;";
    box.classList.add("ats-users-box");
    overlay.classList.add("ats-users-overlay");

    box.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="font-weight:900;font-size:16px;">👥 Usuários do sistema</div>
        <button id="atsUsersClose" type="button"
          style="padding:6px 10px;border-radius:10px;border:1px solid var(--border,#ddd);cursor:pointer;">
          Fechar
        </button>
      </div>

      <div style="margin-top:8px;font-size:12px;">
        Logado como <b>${esc(window.__ATS_AUTH?.username || "?")}</b> (${esc(window.__ATS_AUTH?.role || "?")})
        <span id="atsUsersSess" style="margin-left:8px; opacity:.8;"></span>
      </div>

      <div style="margin-top:12px; padding:12px; border:1px solid var(--border,#ddd); border-radius:12px;">
        <div style="font-weight:900; margin-bottom:8px;">Criar usuário</div>
        <div style="display:grid; grid-template-columns: 1fr 180px 1fr 140px; gap:10px; align-items:end;">
          <div>
            <label style="display:block;font-size:12px;font-weight:800;margin-bottom:4px;">Username (RE)</label>
            <input id="atsNewUser" class="input" placeholder="Somente números (RE)" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:800;margin-bottom:4px;">Role</label>
            <select id="atsNewRole" class="input">
              <option value="readonly">readonly</option>
              <option value="admin">admin</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:800;margin-bottom:4px;">Senha (opcional)</label>
            <input id="atsNewPass" class="input" placeholder="vazio = gera temporária" />
          </div>
          <div>
            <button id="atsCreateUser" type="button"
              style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--border,#ddd);cursor:pointer;font-weight:900;">
              Criar
            </button>
          </div>
        </div>
        <div id="atsCreateUserMsg" style="margin-top:8px;font-size:12px;"></div>
      </div>

      <div style="margin-top:12px; display:flex; align-items:center; justify-content:space-between;">
        <div style="font-weight:900;">Lista de usuários</div>
        <button id="atsRefreshUsers" type="button"
          style="padding:6px 10px;border-radius:10px;border:1px solid var(--border,#ddd);background:#fff;cursor:pointer;">
          Atualizar
        </button>
      </div>

      <div id="atsUsersTableWrap" style="margin-top:10px;">Carregando...</div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    qs("#atsUsersClose", box).addEventListener("click", close);

    qs("#atsRefreshUsers", box).addEventListener("click", () => loadUsersIntoModal(box));

    qs("#atsCreateUser", box).addEventListener("click", async () => {
      const msg = qs("#atsCreateUserMsg", box);
      msg.textContent = "";

      const username = (qs("#atsNewUser", box).value || "").trim();
      const role = (qs("#atsNewRole", box).value || "readonly").trim();
      const password = (qs("#atsNewPass", box).value || "").trim();

      if (!username) {
        msg.textContent = "⚠️ Informe o username (RE).";
        return;
      }

      try {
        const payload = { username, role };
        if (password) payload.password = password;

        const { r, data, raw } = await apiFetch("/api/users", {
          method: "POST",
          body: payload,
        });

        if (!r.ok) throw new Error(data?.error || raw || `HTTP ${r.status}`);

        if (data?.tempPassword) {
          msg.textContent = `✅ Criado. Senha temporária: ${data.tempPassword}`;
        } else {
          msg.textContent = "✅ Criado.";
        }

        qs("#atsNewPass", box).value = "";
        await loadUsersIntoModal(box);
      } catch (e) {
        msg.textContent = `❌ ${e.message || e}`;
      }
    });

    // ping de sessão (ajuda debug: se der 401 aqui, reativar/excluir também vai dar)
    (async () => {
      try {
        const { r } = await apiFetch("/api/auth/me", { method: "GET" });
        const sess = qs("#atsUsersSess", box);
        if (sess) sess.textContent = r.ok ? "🟢 sessão OK" : `🔴 sessão ${r.status}`;
      } catch {
        const sess = qs("#atsUsersSess", box);
        if (sess) sess.textContent = "🔴 sessão erro";
      }
    })();

    loadUsersIntoModal(box);
  }

  async function loadUsersIntoModal(box) {
    const wrap = qs("#atsUsersTableWrap", box);
    wrap.innerHTML = "Carregando...";

    try {
      const { r, data, raw } = await apiFetch("/api/users", { method: "GET" });
      if (!r.ok) throw new Error(data?.error || raw || `HTTP ${r.status}`);

      const rows = Array.isArray(data) ? data : (Array.isArray(data?.users) ? data.users : []);

      wrap.innerHTML = `
  <table style="width:100%; border-collapse: collapse; font-size: 13px;">
    <thead>
      <tr>
        <th style="text-align:left;padding:8px;border-bottom:1px solid var(--border,#ddd);">User</th>
        <th style="text-align:left;padding:8px;border-bottom:1px solid var(--border,#ddd);">Role</th>
        <th style="text-align:left;padding:8px;border-bottom:1px solid var(--border,#ddd);">Status</th>
        <th style="text-align:right;padding:8px;border-bottom:1px solid var(--border,#ddd);">Ações</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(u => {
        const user = esc(u.username || "");
        const role = esc(u.role || "");
        const disabled = !!u.disabled;

        return `
          <tr data-u="${user}" data-disabled="${disabled ? "1" : "0"}">
            <td style="padding:8px;border-bottom:1px solid #eee;font-weight:900;">
              ${user}
            </td>

            <td style="padding:8px;border-bottom:1px solid #eee;">
              ${role}
            </td>

            <td style="padding:8px;border-bottom:1px solid #eee;">
              ${disabled ? "🔒 bloqueado" : "✅ ativo"}
            </td>

            <td style="padding:8px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap;display:flex;gap:6px;justify-content:flex-end;">

              
              <!-- 🔍 Pesquisas (ADMIN) -->
                    <button
                      type="button"
                      data-user-pesquisas="${user}"
                      title="Relatório de pesquisas deste usuário"
                      style="padding:6px 8px;border-radius:10px;border:1px solid var(--border,#ddd);cursor:pointer;font-weight:600;">
                      Pesquisas
                    </button>

                    <!-- 📄 Auditoria (ADMIN) -->
                    <div style="display:inline-flex;gap:6px;align-items:center;">
                          <button
                            type="button"
                            data-user-audit="${user}"
                            data-audit-days="0"
                            title="Relatório completo de auditoria deste usuário"
                            style="padding:6px 8px;border-radius:10px;border:1px solid var(--border,#ddd);cursor:pointer;font-weight:600;">
                            Auditoria
                          </button>

                          <button
                            type="button"
                            data-user-audit="${user}"
                            data-audit-days="7"
                            title="Auditoria dos últimos 7 dias"
                            style="padding:6px 8px;border-radius:10px;border:1px solid var(--border,#ddd);cursor:pointer;font-weight:600;">
                            7 dias
                          </button>
                        </div>



              <button class="atsBtnReset" type="button"
                style="padding:6px 8px;border-radius:10px;border:1px solid var(--border,#ddd);cursor:pointer;">
                Reset senha
              </button>

              <button class="atsBtnToggle" type="button"
                style="padding:6px 8px;border-radius:10px;border:1px solid var(--border,#ddd);cursor:pointer;">
                ${disabled ? "Reativar" : "Bloquear"}
              </button>

              <button class="atsBtnDelete" type="button"
                style="padding:6px 8px;border-radius:10px;border:1px solid var(--border,#ddd);cursor:pointer;">
                Excluir
              </button>

            </td>
          </tr>
        `;
      }).join("")}
    </tbody>
  </table>
`;


      wrap.querySelectorAll("tr[data-u]").forEach((tr) => {
        const username = tr.getAttribute("data-u");
        const disabled = tr.getAttribute("data-disabled") === "1";

        const btnReset = tr.querySelector(".atsBtnReset");
        const btnToggle = tr.querySelector(".atsBtnToggle");
        const btnDelete = tr.querySelector(".atsBtnDelete");
        const btnPesq = tr.querySelector('[data-user-pesquisas]');
        const btnAudit = tr.querySelector('[data-user-audit]');


        btnReset.addEventListener("click", async () => {
          try {
            const { r: r2, data: d2, raw: raw2 } = await apiFetch(
              `/api/users/${encodeURIComponent(username)}/reset-password`,
              { method: "POST" }
            );
            if (!r2.ok) throw new Error(d2?.error || raw2 || `HTTP ${r2.status}`);
            alert(`Senha temporária de ${username}: ${d2.tempPassword || "(não retornou)"}`);
          } catch (e) {
            alert(`Erro: ${e.message || e}`);
          }
        });

        btnToggle.addEventListener("click", async () => {
          try {
            if (disabled) {
              const { r: r3, data: d3, raw: raw3 } = await apiFetch(
                `/api/users/${encodeURIComponent(username)}/enable`,
                { method: "PATCH" }
              );
              if (!r3.ok) throw new Error(d3?.error || raw3 || `HTTP ${r3.status}`);
              await loadUsersIntoModal(box);
            } else {
              const { r: r3, data: d3, raw: raw3 } = await apiFetch(
                `/api/users/${encodeURIComponent(username)}/disable`,
                { method: "PATCH" }
              );
              if (!r3.ok) throw new Error(d3?.error || raw3 || `HTTP ${r3.status}`);
              await loadUsersIntoModal(box);
            }
          } catch (e) {
            alert(`Erro: ${e.message || e}`);
          }
        });


        if (btnPesq) {
          btnPesq.addEventListener("click", async () => {
            try {
              // username no sistema = RE sem dígito (seu padrão)
              const agentRe = String(username || "").replace(/\D/g, "");
              if (!agentRe) {
                alert("Usuário inválido para relatório.");
                return;
              }

              // abre relatório em nova aba (print)
              if (typeof window.openAdminPesquisasReport === "function") {
                await window.openAdminPesquisasReport({ agentRe });
              } else {
                alert("Função openAdminPesquisasReport não encontrada no scripts.js");
              }
            } catch (e) {
              console.error("[ATS] abrir relatório admin pesquisas falhou:", e);
              alert(`Erro: ${e.message || e}`);
            }
          });
        }


        btnDelete.addEventListener("click", async () => {
          try {
            if (!confirm(`Excluir o usuário ${username}? Essa ação não pode ser desfeita.`)) return;

            const { r: r5, data: d5, raw: raw5 } = await apiFetch(
              `/api/users/${encodeURIComponent(username)}`,
              { method: "DELETE" }
            );

            if (!r5.ok) throw new Error(d5?.error || raw5 || `HTTP ${r5.status}`);
            await loadUsersIntoModal(box);
          } catch (e) {
            alert(`Erro: ${e.message || e}`);
          }
        });
      });

    } catch (e) {
      wrap.innerHTML = `❌ ${esc(e.message || e)}`;
    }
  }

  // ===================== BOTÃO USUÁRIOS (ADMIN) — delegação global =====================
  // expõe para debug (opcional, mas ajuda)
  try { window.openUsersModal = openUsersModal; } catch { }

  // delegação única (não quebra com rerender da topbar)
  (function armUsersButtonDelegation() {
    if (window.__ATS_ARM_USERS_BTN__) return;
    window.__ATS_ARM_USERS_BTN__ = true;

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("#btnUsers");
      if (!btn) return;

      // só admin abre
      if (!isAdmin()) return;

      // trava anti-duplo clique / multi-dispatch
      if (btn.__busy) return;
      btn.__busy = true;

      try {
        openUsersModal();
      } finally {
        setTimeout(() => { try { btn.__busy = false; } catch { } }, 300);
      }
    }, true);
  })();

  // controla visibilidade do botão conforme role (reavalia por alguns segundos)
  (function ensureUsersBtnVisibility() {
    let ticks = 0;
    const apply = () => {
      const btn = document.getElementById("btnUsers");
      if (!btn) return;
      btn.style.display = isAdmin() ? "" : "none";
    };

    try { apply(); } catch { }

    const t = setInterval(() => {
      ticks++;
      try { apply(); } catch { }
      if (ticks >= 40) clearInterval(t); // ~10s
    }, 250);

    // se DOM mudar, reaplica display
    try {
      const mo = new MutationObserver(() => { try { apply(); } catch { } });
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch { }
  })();
})();
