/* =====================================================================
   PAINEL UNIFICADO — scripts.js (ATUALIZADO + HOTFIXS)
   ==================================================================== */

// Toast simples (fallback) – evita erro "toast is not defined"
window.toast = window.toast || function toast(msg, tipo = "info") {
  try {
    if (tipo === "erro" || tipo === "error") console.error("[TOAST]", msg);
    else if (tipo === "sucesso" || tipo === "success") console.log("[TOAST]", msg);
    else console.log("[TOAST]", msg);

    const el = document.getElementById("toast");
    if (el) {
      el.textContent = msg;
      el.style.display = "block";
      setTimeout(() => (el.style.display = "none"), 4000);
    }
  } catch (e) {
    console.warn("Falha ao exibir toast:", e);
  }
};


// ================================ SELEÇÃO GLOBAL (fonte única) ====================================

// ===== Seleção atual na lista (fonte-da-verdade) =====
window.onlyDigits = window.onlyDigits || ((s) => String(s || "").replace(/\D/g, ""));

// ✅ NÃO sobrescreve getSelectedRe se já existir (compat com patches)
window.getSelectedRe =
  window.getSelectedRe ||
  function getSelectedRe() {
    return window.__ATS_SELECTED_RE || "";
  };

// ✅ EXPÕE setSelectedRe global e mantém compat com código antigo
function setSelectedRe(raw) {
  const v = String(raw || "").trim();
  window.__ATS_SELECTED_RE = v;

  // compat antigos
  window.selectedRe = v;
  window.ATSSELECTEDRE = v;

  // ✅ NOVO: sincroniza com State Manager
  try {
    if (window.ATS && typeof window.ATS.setState === "function") {
      // evita loop: só seta se realmente mudou
      if (String(window.ATS.state?.selectedRe || "") !== v) {
        window.ATS.setState({ selectedRe: v }, { src: "setSelectedRe:compat" });
      }
    }
  } catch { }

  try { if (typeof updateActionIcons === "function") updateActionIcons(); } catch { }
  try { if (typeof updateProfileSecretFlag === "function") updateProfileSecretFlag(); } catch { }

  return v;
}


// ==================== [PESQUISAS ADMIN] abrir relatório (print) ====================
window.openAdminPesquisasReport = window.openAdminPesquisasReport || async function openAdminPesquisasReport(opts) {
  const agentRe = (opts?.agentRe || "").toString().replace(/\D/g, "");
  const solicitanteRe = (opts?.solicitanteRe || "").toString().replace(/\D/g, "");

  const qs = new URLSearchParams();
  if (agentRe) qs.set("agentRe", agentRe);
  if (solicitanteRe) qs.set("solicitanteRe", solicitanteRe);
  qs.set("limit", "1000");

  const r = await fetch(`/api/pesquisas/admin?${qs.toString()}`, {
    credentials: "include",
    cache: "no-store",
  });

  if (!r.ok) {
    const t = await r.text().catch(() => "");
    console.error("[ATS] admin pesquisas falhou:", r.status, t);
    alert("Falha ao carregar pesquisas (admin).");
    return;
  }

  const j = await r.json().catch(() => null);

  // ✅ aceita backend antigo (array direto)
  // ✅ aceita backend novo ({ ok:true, items:[...] })
  const list = Array.isArray(j)
    ? j
    : (Array.isArray(j?.items) ? j.items : []);

  // 🔎 DEBUG SEGURO (pode remover depois)
  console.log("[ATS][ADMIN PESQUISAS] filtro aplicado:", {
    agentRe,
    solicitanteRe,
    total: list.length
  });

  const byDate = new Map();

  (list || []).forEach((p) => {



    const key = String(p.data || "").trim() || "Sem data";
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(p);
  });

  const asKey = (d) => {
    const s = String(d || "").trim();
    const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return s;
  };

  const dates = Array.from(byDate.keys()).sort((a, b) => (asKey(a) < asKey(b) ? -1 : asKey(a) > asKey(b) ? 1 : 0));

  const title = agentRe
    ? `Pesquisas — Agente ${agentRe}`
    : (solicitanteRe ? `Pesquisas — Solicitante ${solicitanteRe}` : "Pesquisas");

  const rowsHtml = dates.map((d) => {
    const items = byDate.get(d) || [];
    items.sort((x, y) => String(x.hora || "").localeCompare(String(y.hora || "")));

    const trs = items.map((p) => {
      const sistemas = (p.sistemas || []).join(", ");
      const solicit = p.solicitante?.re ? `${p.solicitante.re}${p.solicitante?.nome ? " — " + p.solicitante.nome : ""}` : "—";
      const opm = p.solicitante?.opmAtual || "—";

      let alvo = "—";
      let resultado = "—";

      if (p.tipo === "Pessoa") {
        const nome = p.pessoa?.nome || "";
        const vulgo = p.pessoa?.vulgo ? ` (vulgo: ${p.pessoa.vulgo})` : "";
        const doc = (p.pessoa?.docTipo && p.pessoa?.docValor) ? ` — ${p.pessoa.docTipo}: ${p.pessoa.docValor}` : "";
        alvo = `${nome}${vulgo}${doc}`.trim() || "Pessoa";
        resultado = p.resultadoPessoa || "—";
      } else if (p.tipo === "Veículo") {
        const placa = p.veiculo?.placa ? `Placa: ${p.veiculo.placa}` : "";
        const chassi = p.veiculo?.chassi ? ` Chassi: ${p.veiculo.chassi}` : "";
        const motor = p.veiculo?.motor ? ` Motor: ${p.veiculo.motor}` : "";
        const modelo = p.veiculo?.modelo ? ` Modelo: ${p.veiculo.modelo}` : "";
        const cor = p.veiculo?.cor ? ` Cor: ${p.veiculo.cor}` : "";
        alvo = `${placa}${chassi}${motor}${modelo}${cor}`.trim() || "Veículo";
        resultado = (p.resultadoVeiculo || []).join(", ") || "—";
      } else {
        alvo = p.tipo || "—";
      }

      const agent = p.agent || "—";
      const obs = (p.obs || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      return `
        <tr>
          <td>${p.hora || ""}</td>
          <td>${sistemas}</td>
          <td>${p.tipo || ""}</td>
          <td>${alvo}</td>
          <td>${resultado}</td>
          <td>${p.motivo || ""}</td>
          <td>${p.prisao || ""}</td>
          <td>${opm}</td>
          <td>${solicit}</td>
          <td>${agent}</td>
          <td>${obs}</td>
        </tr>
      `;
    }).join("");

    return `
      <h3 style="margin:18px 0 8px; font-size:14px;">Data: ${d}</h3>
      <table class="tbl">
        <thead>
          <tr>
            <th>Hora</th><th>Sistemas</th><th>Tipo</th><th>Alvo</th><th>Resultado</th>
            <th>Motivo</th><th>Prisão</th><th>OPM</th><th>Solicitante</th><th>Agente</th><th>Obs</th>
          </tr>
        </thead>
        <tbody>${trs || `<tr><td colspan="11">Sem registros.</td></tr>`}</tbody>
      </table>
    `;
  }).join("");

  const html = `<!doctype html><html lang="pt-BR"><head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>${title}</title>
    <style>
      @page{ size:A4; margin:6mm; }
      body{ font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial; margin:6mm; color:#111827; }
      .toolbar{ position:sticky; top:0; display:flex; justify-content:flex-end; padding:8px 0 10px; border-bottom:1px solid #e5e7eb; }
      .btn{ border:1px solid #111827; background:#111827; color:#fff; padding:6px 12px; border-radius:999px; font-size:12px; }
      h1{ font-size:18px; margin:0 0 4px; text-align:center; }
      h2{ font-size:12px; margin:0 0 10px; text-align:center; color:#4b5563; }
      table{ border-collapse:collapse; width:100%; }
      th,td{ border:1px solid #e5e7eb; padding:4px 6px; font-size:11px; vertical-align:top; }
      th{ background:#f3f4f6; }
      @media print{ .toolbar{ display:none; } }
    </style>
  </head><body>
    <div class="toolbar"><button class="btn" onclick="window.print()">Imprimir / Salvar PDF</button></div>
    <h1>${title}</h1>
    <h2>Agrupado por data • Ordenado por hora</h2>
    ${rowsHtml || "<div>Sem registros.</div>"}
  </body></html>`;

  const w = window.open("", "_blank");
  if (!w) { alert("O navegador bloqueou a nova aba."); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
};


window.openAdminAuditReport = window.openAdminAuditReport || async function openAdminAuditReport(opts) {
  const username = String(opts?.username || "").trim().replace(/\D/g, "");
const limit = Math.max(50, Math.min(Number(opts?.limit || 1000), 2000));
const days = Math.max(0, Number(opts?.days || 0));

  const r = await fetch(`/api/audit?limit=${limit}`, {
    credentials: "include",
    cache: "no-store",
  });

  if (!r.ok) {
    const t = await r.text().catch(() => "");
    console.error("[ATS] auditoria falhou:", r.status, t);
    alert("Falha ao carregar auditoria.");
    return;
  }

  const j = await r.json().catch(() => null);
  const src = Array.isArray(j?.items) ? j.items : [];

  const nowMs = Date.now();
const daysMs = days > 0 ? days * 24 * 60 * 60 * 1000 : 0;

const items = src
  .filter((x) => {
    const u = String(x?.user?.username || "").replace(/\D/g, "");
    if (username && u !== username) return false;

    if (daysMs > 0) {
      const tsMs = new Date(String(x?.ts || "")).getTime();
      if (!Number.isFinite(tsMs)) return false;
      if ((nowMs - tsMs) > daysMs) return false;
    }

    return true;
  })
  .sort((a, b) => {
    const ak = String(a?.ts || "");
    const bk = String(b?.ts || "");
    return ak < bk ? 1 : ak > bk ? -1 : 0;
  });

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const fmtDateTime = (iso) => {
    try {
      if (!iso) return "—";
      const d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      const pad = (n) => String(n).padStart(2, "0");
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
      return String(iso || "—");
    }
  };



  const FIELD_LABELS = {
  nome: "Nome completo",
  nomeCompleto: "Nome completo",
  nomeGuerra: "Nome de guerra",
  re: "R.E.",
  posto: "Posto/Graduação",
  graduacao: "Posto/Graduação",
  opm: "OPM",
  opmAtual: "OPM atual",
  lotacao: "Lotação",
  unidade: "Unidade",
  status: "Status",
  rpt: "Situação/RPT",
  trfInfo: "Transferido/RPT",
  trfData: "Data da transferência",
  email: "Email",
  emailPm: "Email PMESP",
  emailParticular: "Email particular",
  telefone: "Telefone",
  celular: "Celular",
  endereco: "Endereço",
  bairro: "Bairro",
  cidade: "Cidade",
  estado: "Estado",
  cep: "CEP",
  foto: "Foto",
};




  const humanAction = (x) => {
    const action = String(x?.action || "").trim();
    const before = x?.before || {};
    const after = x?.after || {};
    const changedKeys = Array.isArray(x?.changedKeys) ? x.changedKeys : [];
    const targetUser = String(x?.target?.username || "").trim();
    const filename = String(x?.target?.filename || "").trim();
    const reason = String(x?.target?.reason || "").trim();

    if (action === "auth.login") {
      return `fez login no sistema`;
    }

    if (action === "auth.logout") {
      return `fez logout do sistema`;
    }

    if (action === "auth.change_password") {
      return `alterou a própria senha`;
    }

    if (action === "employee.create") {
      const nome = after?.nome || x?.after?.nome || x?.target?.nome || "cadastro sem nome";
      const re = after?.re || x?.key || "—";
      return `criou novo cadastro de <b>${esc(nome)}</b> (RE ${esc(re)})`;
    }

    if (action === "employee.update") {
      const nome = after?.nome || before?.nome || "cadastro sem nome";
      const re = after?.re || before?.re || x?.key || "—";

      
      const campos = changedKeys.length
  ? ` — campos alterados: ${changedKeys
      .map((k) => FIELD_LABELS[k] || k)
      .map((c) => `<b>${esc(c)}</b>`)
      .join(", ")}`
  : "";




      return `editou cadastro de <b>${esc(nome)}</b> (RE ${esc(re)})${campos}`;
    }

    if (action === "employee.delete") {
      const nome = before?.nome || x?.target?.nome || "cadastro sem nome";
      const re = before?.re || x?.key || "—";
      return `excluiu cadastro de <b>${esc(nome)}</b> (RE ${esc(re)})`;
    }

    if (action === "backup.system.auto") {
      return `gerou backup automático do sistema${filename ? ` — arquivo: ${esc(filename)}` : ""}${reason ? ` — motivo: ${esc(reason)}` : ""}`;
    }

    if (action === "backup.pdf.cadastros") {
      return `gerou PDF de backup de cadastros${filename ? ` — arquivo: ${esc(filename)}` : ""}`;
    }

    if (action === "backup.system.manual" || action === "backup.system") {
      return `gerou backup manual do sistema${filename ? ` — arquivo: ${esc(filename)}` : ""}`;
    }

    if (action.startsWith("user.") || action.startsWith("users.")) {
      return `${esc(action)}${targetUser ? ` — alvo: ${esc(targetUser)}` : ""}`;
    }

    return esc(action || "ação não identificada");
  };



  const getAuditTypeMeta = (x) => {
  const action = String(x?.action || "").trim();

  if (action.startsWith("auth.")) {
    return { label: "Acesso", cls: "audit-access" };
  }

  if (action.startsWith("employee.")) {
    return { label: "Cadastro", cls: "audit-employee" };
  }

  if (action.startsWith("backup.")) {
    return { label: "Backup", cls: "audit-backup" };
  }

  if (action.startsWith("user.") || action.startsWith("users.")) {
    return { label: "Usuários", cls: "audit-users" };
  }

  return { label: "Sistema", cls: "audit-system" };
};



const getDateOnlyBR = (iso) => {
  try {
    if (!iso) return "Sem data";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "Sem data";
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  } catch {
    return "Sem data";
  }
};

const grouped = new Map();

items.forEach((x) => {
  const key = getDateOnlyBR(x?.ts);
  if (!grouped.has(key)) grouped.set(key, []);
  grouped.get(key).push(x);
});

const orderedDates = Array.from(grouped.keys()).sort((a, b) => {
  const pa = a.split("/").reverse().join("-");
  const pb = b.split("/").reverse().join("-");
  return pa < pb ? 1 : pa > pb ? -1 : 0;
});

let rowIndex = 0;

const rowsHtml = orderedDates.map((dateKey) => {
  const dayItems = grouped.get(dateKey) || [];

  const dayRows = dayItems.map((x) => {
    rowIndex += 1;

    const when = fmtDateTime(x?.ts);
    const who = esc(x?.user?.username || "—");
    const role = esc(x?.user?.role || "—");
    const ip = esc(x?.ip || "—");
    const desc = humanAction(x);
    const meta = getAuditTypeMeta(x);

    const hora = String(when).includes(" ")
      ? when.split(" ")[1]
      : when;

    return `
      <tr>
        <td>${rowIndex}</td>
        <td>${hora}</td>
        <td>${who}</td>
        <td>${role}</td>
        <td><span class="audit-chip ${meta.cls}">${meta.label}</span></td>
        <td>${desc}</td>
        <td>${ip}</td>
      </tr>
    `;
  }).join("");

  return `
    <div class="audit-day-block">
      <div class="audit-day-title">${dateKey}</div>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Hora</th>
            <th>Usuário</th>
            <th>Perfil</th>
            <th>Tipo</th>
            <th>Ação</th>
            <th>IP</th>
          </tr>
        </thead>
        <tbody>
          ${dayRows}
        </tbody>
      </table>
    </div>
  `;
}).join("");

  

  const title = username
    ? `Auditoria do usuário ${username}`
    : "Auditoria do sistema";


    const countByType = items.reduce((acc, x) => {
  const meta = getAuditTypeMeta(x);
  acc[meta.label] = (acc[meta.label] || 0) + 1;
  return acc;
}, {});

const countAcesso = countByType["Acesso"] || 0;
const countCadastro = countByType["Cadastro"] || 0;
const countBackup = countByType["Backup"] || 0;
const countUsuarios = countByType["Usuários"] || 0;


  const html = `<!doctype html>
  <html lang="pt-BR">
  <head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>${title}</title>
    <style>
      @page{ size:A4; margin:8mm; }
      *{ box-sizing:border-box; }
      body{
        margin:8mm;
        font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;
        color:#0f172a;
        background:#f8fafc;
      }
      .toolbar{
        position:sticky;
        top:0;
        display:flex;
        justify-content:flex-end;
        padding:8px 0 12px;
        margin-bottom:16px;
        background:#f8fafc;
        border-bottom:1px solid #e2e8f0;
      }
      .btn{
        display:inline-flex;
        align-items:center;
        gap:8px;
        padding:8px 14px;
        border:0;
        border-radius:999px;
        background:#0f172a;
        color:#fff;
        font-size:12px;
        font-weight:700;
        cursor:pointer;
        box-shadow:0 10px 24px rgba(15,23,42,.18);
      }
      .hero{
        background:linear-gradient(135deg,#0f172a 0%, #1e293b 100%);
        color:#fff;
        border-radius:18px;
        padding:18px 20px;
        margin-bottom:16px;
        box-shadow:0 18px 40px rgba(15,23,42,.18);
      }
      .hero h1{
        margin:0 0 4px;
        font-size:22px;
      }
      .hero p{
        margin:0;
        font-size:13px;
        color:rgba(255,255,255,.82);
      }

      .summary{
        display:grid;
        grid-template-columns:repeat(6, minmax(0, 1fr));
        gap:12px;
        margin:14px 0 18px;
      }

      .sum-card{
        background:#fff;
        border:1px solid #e2e8f0;
        border-radius:16px;
        padding:14px;
        box-shadow:0 8px 22px rgba(15,23,42,.06);
      }
      .sum-label{
        font-size:12px;
        color:#64748b;
        font-weight:700;
        margin-bottom:4px;
      }
      .sum-value{
        font-size:20px;
        font-weight:800;
        color:#0f172a;
      }

      .audit-day-block{
  margin-bottom:18px;
}

.audit-day-title{
  display:inline-flex;
  align-items:center;
  margin:0 0 8px;
  padding:6px 12px;
  border-radius:999px;
  background:#0f172a;
  color:#fff;
  font-size:12px;
  font-weight:800;
  letter-spacing:.2px;
  box-shadow:0 8px 18px rgba(15,23,42,.14);
}

      table{
        width:100%;
        border-collapse:collapse;
        background:#fff;
        border-radius:16px;
        overflow:hidden;
        box-shadow:0 8px 22px rgba(15,23,42,.06);
      }
      th,td{
        border:1px solid #e2e8f0;
        padding:8px 10px;
        text-align:left;
        vertical-align:top;
        font-size:12px;
      }
      th{
        background:#eaf1fb;
        color:#0f172a;
        font-weight:800;
      }
      tbody tr:nth-child(even){
        background:#f8fafc;
      }


      .audit-chip{
      display:inline-flex;
      align-items:center;
      justify-content:center;
      min-width:78px;
      padding:4px 10px;
      border-radius:999px;
      font-size:11px;
      font-weight:800;
      line-height:1;
      border:1px solid transparent;
    }

    .audit-access{
      background:#dbeafe;
      color:#1e3a8a;
      border-color:#bfdbfe;
    }

    .audit-employee{
      background:#dcfce7;
      color:#166534;
      border-color:#bbf7d0;
    }

    .audit-backup{
      background:#fef3c7;
      color:#92400e;
      border-color:#fde68a;
    }

    .audit-users{
      background:#ede9fe;
      color:#5b21b6;
      border-color:#ddd6fe;
    }

    .audit-system{
      background:#e2e8f0;
      color:#334155;
      border-color:#cbd5e1;
    }


      .empty{
        background:#fff;
        border:1px solid #e2e8f0;
        border-radius:16px;
        padding:24px;
        text-align:center;
        color:#64748b;
        font-weight:700;
      }
      @media print{
        body{ background:#fff; }
        .toolbar{ display:none; }
        .sum-card, table, .hero{ box-shadow:none; }
      }
    </style>
  </head>
  <body>
    <div class="toolbar">
      <button class="btn" onclick="window.print()">🖨 Imprimir / salvar PDF</button>
    </div>

    <div class="hero">
      <h1>${title}</h1>
      <p>Relatório amigável de auditoria do sistema</p>
    </div>

    <div class="summary">
  <div class="sum-card">
    <div class="sum-label">Usuário</div>
    <div class="sum-value">${username || "Todos"}</div>
  </div>
  <div class="sum-card">
    <div class="sum-label">Registros</div>
    <div class="sum-value">${items.length}</div>
  </div>
  <div class="sum-card">
    <div class="sum-label">Período</div>
<div class="sum-value" style="font-size:14px">
  ${days > 0
    ? `Últimos ${days} dias`
    : (items.length
        ? `${getDateOnlyBR(items[items.length - 1]?.ts)} → ${getDateOnlyBR(items[0]?.ts)}`
        : "Completo")}
</div>
  </div>
  <div class="sum-card">
    <div class="sum-label">Acesso</div>
    <div class="sum-value">${countAcesso}</div>
  </div>
  <div class="sum-card">
    <div class="sum-label">Cadastros</div>
    <div class="sum-value">${countCadastro}</div>
  </div>
  <div class="sum-card">
    <div class="sum-label">Backup</div>
    <div class="sum-value">${countBackup}</div>
  </div>
</div>

   ${
  items.length
    ? rowsHtml
    : `<div class="empty">Nenhum registro encontrado para este usuário.</div>`
}

  </body>
  </html>`;

  const w = window.open("", "_blank");
  if (!w) {
    alert("O navegador bloqueou a nova aba.");
    return;
  }

  w.document.open();
  w.document.write(html);
  w.document.close();
};



// Delegação: abrir relatório de pesquisas pelo usuário (admin)
(function armAdminPesquisasButton() {
  if (window.__ATS_ARM_ADMIN_PESQ__) return;
  window.__ATS_ARM_ADMIN_PESQ__ = true;

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-user-pesquisas]");
    if (!btn) return;

    // username no sistema = RE sem dígito (seu padrão)
    const userRe = String(btn.getAttribute("data-user-pesquisas") || "").replace(/\D/g, "");
    if (!userRe) return;

    try {
      await window.openAdminPesquisasReport({ agentRe: userRe });
    } catch (err) {
      console.error("[ATS] abrir relatório admin pesquisas falhou:", err);
      alert("Não foi possível abrir o relatório de pesquisas.");
    }
  });

})();


(function armAdminAuditButton() {
  if (window.__ATS_ARM_ADMIN_AUDIT__) return;
  window.__ATS_ARM_ADMIN_AUDIT__ = true;

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-user-audit]");
    if (!btn) return;

    const userRe = String(btn.getAttribute("data-user-audit") || "").replace(/\D/g, "");
    const days = Number(btn.getAttribute("data-audit-days") || "0");
    if (!userRe) return;

    try {
      await window.openAdminAuditReport({ username: userRe, limit: 1000, days });
    } catch (err) {

      console.error("[ATS] abrir relatório admin auditoria falhou:", err);
      alert("Não foi possível abrir o relatório de auditoria.");
    }
  });
})();




// ================== DEBUG CONTROLADO (SEM QUEBRAR): watcher window.all ==================
(function safeAllWatch() {
  if (window.__ATS_ALL_WATCH__) return;
  window.__ATS_ALL_WATCH__ = true;

  try {
    const desc = Object.getOwnPropertyDescriptor(window, "all");

    // Se já existe e não é configurável, NÃO tenta redefinir (evita o erro)
    if (desc && desc.configurable === false) return;

    let _all = window.all || [];
    Object.defineProperty(window, "all", {
      get() {
        return _all;
      },
      set(v) {
        _all = v;
      },
      configurable: true,
    });
  } catch {
    // não deixa isso quebrar o app
  }
})();

// ================== BOOT DOM ==================
document.addEventListener("DOMContentLoaded", () => {
  console.log("[ATS] DOM pronto");
  

  // Cartão Estac → sincroniza validade e arma o listener (se a função existir)
  try {
    const __ceSel = document.getElementById("veicCartaoEstac");
    if (__ceSel && typeof veicSyncCartaoValField === "function") {
      veicSyncCartaoValField();
      __ceSel.removeEventListener("change", veicSyncCartaoValField);
      __ceSel.addEventListener("change", veicSyncCartaoValField);
    }
  } catch { }

  // desativa validação nativa para não travar submit em abas ocultas
  try {
    const __form = document.getElementById("register-form");
    if (__form) __form.setAttribute("novalidate", "novalidate");
  } catch { }

  // Nome de Guerra opcional (garante que não fique "forçado" como obrigatório)
  try {
    const nomeGuerra = document.getElementById("nomeGuerra");
    if (nomeGuerra) nomeGuerra.removeAttribute("required");
  } catch { }

  // ✅ Clique na lista (APENAS UMA VEZ): marca seleção e guarda o RE
  document.getElementById("list")?.addEventListener("click", (ev) => {
    const item = ev.target.closest(".member-item, .list-item, [data-re]");
    if (!item) return;

    document
      .querySelectorAll("#list .selected")
      .forEach((el) => el.classList.remove("selected"));
    item.classList.add("selected");

    const re =
      item.dataset.re ||
      item.getAttribute("data-re") ||
      item.querySelector("[data-re]")?.dataset.re ||
      "";

    if (re) window.setSelectedRe(re);
  });

  // ✅ garante __ATS_CURRENT_PROFILE imediatamente (evita nome vazio por timing)
  try {
    const list = Array.isArray(window.all) ? window.all : [];
    const rd = String(re || "").replace(/\D/g, "");
    const f = list.find(x => String(x?.re || "").replace(/\D/g, "") === rd);
    if (f) window.__ATS_CURRENT_PROFILE = f;
  } catch { }


  // ✅ garante __ATS_CURRENT_PROFILE imediatamente (evita ir_getNomeAtual() vazio por timing)
  try {
    const list = Array.isArray(window.all) ? window.all : [];
    const rd = String(re || "").replace(/\D/g, "");
    const f = list.find(x => String(x?.re || "").replace(/\D/g, "") === rd);
    if (f) window.__ATS_CURRENT_PROFILE = f;
  } catch { }




  // Atualiza UI quando o sigilo mudar (inclusão/edição/remoção no HUB/Editor)
  window.addEventListener("secret-changed", () => {
    try {
      if (window.sigiloCache && typeof window.sigiloCache.clear === "function") {
        window.sigiloCache.clear();
      }

      if (typeof render === "function") render();

      if (typeof updateProfileSecretFlag === "function") {
        updateProfileSecretFlag();
      } else {
        // fallback: reabre detalhes do selecionado
        const reSel =
          typeof window.getSelectedRe === "function"
            ? window.getSelectedRe()
            : window.__ATS_SELECTED_RE || "";

        if (reSel && Array.isArray(window.all)) {
          const f = window.all.find((x) => String(x?.re) === String(reSel));
          if (f && typeof openDetails === "function") openDetails(f);
        }
      }
    } catch (e) {
      console.warn("[secret] falha ao atualizar UI:", e);
    }
  });
});

// ======= FIM DO BLOCO 1 =============


// ============= ✅ Garante que o botão admin (Usuários) existe na topbar e não foi “substituído” ================
(function ensureAdminUsersButtonInTopbar() {
  if (window.__ATS_ENSURE_BTN_USERS__) return;
  window.__ATS_ENSURE_BTN_USERS__ = true;

  function ensure() {
    const topbar = document.querySelector(".topbar-right");
    if (!topbar) return;

    // Se já existe, não mexe
    if (document.getElementById("btnUsers")) return;

    const btn = document.createElement("button");
    btn.id = "btnUsers";
    btn.className = "icon-btn";
    btn.type = "button";
    btn.title = "Usuários do sistema";
    btn.style.display = "none";
    btn.innerHTML = `<i class="fa-solid fa-users-gear"></i>`;

    const addBtn = document.getElementById("add-member-btn");
    if (addBtn && addBtn.parentElement === topbar) topbar.insertBefore(btn, addBtn);
    else topbar.appendChild(btn);
  }

  try { ensure(); } catch { }

  // garante também após DOM pronto (em alguns loads a topbar nasce depois)
  try { document.addEventListener("DOMContentLoaded", () => { try { ensure(); } catch { } }); } catch { }

  try {
    const mo = new MutationObserver(() => { try { ensure(); } catch { } });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch { }
})();



// ============= ✅ Garante que o botão admin (Backup PDF Cadastros) existe na topbar ================
(function ensureBackupCadastrosPdfButtonInTopbar() {
  if (window.__ATS_ENSURE_BTN_BACKUP_PDF__) return;
  window.__ATS_ENSURE_BTN_BACKUP_PDF__ = true;

  function ensure() {
    const topbar = document.querySelector(".topbar-right");
    if (!topbar) return;

    let btn = document.getElementById("btnBackupCadastrosPdf");

    // cria se não existir
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "btnBackupCadastrosPdf";
      btn.className = "icon-btn";
      btn.type = "button";
      btn.title = "Backup em PDF (todos os cadastros) — Admin";
      btn.style.display = "none";
      btn.innerHTML = `<i class="fa-solid fa-file-pdf"></i>`;

      const addBtn = document.getElementById("add-member-btn");
      if (addBtn && addBtn.parentElement === topbar) topbar.insertBefore(btn, addBtn);
      else topbar.appendChild(btn);
    }

    // ✅ sempre reaplica visibilidade conforme role
    const isAdmin = window.__ATS_AUTH?.ok && window.__ATS_AUTH?.role === "admin";
    btn.style.display = isAdmin ? "inline-flex" : "none";
  }

  try { ensure(); } catch { }

  // garante também após DOM pronto
  try { document.addEventListener("DOMContentLoaded", () => { try { ensure(); } catch { } }); } catch { }

  // ✅ garante também após o login ter preenchido __ATS_AUTH (timing)
  try { setTimeout(() => { try { ensure(); } catch { } }, 800); } catch { }
  try { setTimeout(() => { try { ensure(); } catch { } }, 2000); } catch { }

  try {
    const mo = new MutationObserver(() => { try { ensure(); } catch { } });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch { }
})();



// ====================================================================
// [SEÇÃO] TOPBAR (Busca e Ações)
//   - arma Editar/Excluir uma única vez (.__armed)
//   - usa getSelectedRe() como fonte única da seleção
// ====================================================================
function armTopbarActionsOnce() {


  const btnEditCard = document.getElementById("btnEditCard");       // card
  const btnDeleteCard = document.getElementById("btnDeleteCard");   // card



  // --- CARD: Editar ---
  if (btnEditCard && !btnEditCard.__armed) {
    btnEditCard.addEventListener("click", (ev) => {
      ev.preventDefault?.();

      if (btnEditCard.classList.contains("disabled")) return;

      if (typeof window.handleEdit === "function") return window.handleEdit();
      if (typeof handleEdit === "function") return handleEdit();

      console.warn("[ATS] handleEdit não encontrado");
    });
    btnEditCard.__armed = true;
  }

  // --- CARD: Excluir ---
  if (btnDeleteCard && !btnDeleteCard.__armed) {
    btnDeleteCard.addEventListener("click", (ev) => {
      ev.preventDefault?.();

      if (btnDeleteCard.classList.contains("disabled")) return;

      if (typeof window.handleDelete === "function") return window.handleDelete();
      if (typeof handleDelete === "function") return handleDelete();

      console.warn("[ATS] handleDelete não encontrado");
    });
    btnDeleteCard.__armed = true;
  }



  const btnBackup = document.getElementById("btnBackupSystem");

  function isAdmin() {
    return window.__ATS_AUTH?.ok && window.__ATS_AUTH?.role === "admin";
  }

  function toastOk(msg) {
    try { window.toast?.(msg); return; } catch { }
    try { window.showToast?.(msg); return; } catch { }
    alert(msg);
  }

  function toastErr(msg) {
    try { window.toast?.(msg, "error"); return; } catch { }
    try { window.showToast?.(msg, "error"); return; } catch { }
    alert(msg);
  }

  // mostra/oculta botão conforme role
  try { window.applyBackupButtonVisibility(); } catch { }

  function ensureBackupPdfProgressUi(btn) {
  if (!btn) return { wrap: null, prog: null, bar: null };

  let wrap = btn.parentElement;

  if (!wrap || !wrap.classList.contains("backup-pdf-wrap")) {
    wrap = document.createElement("div");
    wrap.className = "backup-pdf-wrap";

    // mantém posição original na topbar
    btn.parentNode.insertBefore(wrap, btn);
    wrap.appendChild(btn);
  }

  let prog = wrap.querySelector(".backup-pdf-progress");
  if (!prog) {
    prog = document.createElement("div");
    prog.className = "backup-pdf-progress";
    prog.hidden = true;
    prog.innerHTML = `<div class="backup-pdf-progress-bar"></div>`;
    wrap.appendChild(prog);
  }

  return {
    wrap,
    prog,
    bar: prog.querySelector(".backup-pdf-progress-bar"),
  };
}

function setBackupPdfProgress(ui, pct, visible = true) {
  if (!ui?.prog || !ui?.bar) return;
  ui.prog.hidden = !visible;
  ui.prog.classList.toggle("is-visible", !!visible);
  ui.bar.style.width = `${Math.max(6, Math.min(100, Number(pct) || 0))}%`;
}

function startBackupPdfFakeProgress(btn) {
  const ui = ensureBackupPdfProgressUi(btn);
  let pct = 8;

  btn?.classList.add("is-busy");
  setBackupPdfProgress(ui, pct, true);

  const timer = setInterval(() => {
    if (pct < 28) pct += 7;
    else if (pct < 52) pct += 5;
    else if (pct < 72) pct += 3;
    else if (pct < 84) pct += 1;

    setBackupPdfProgress(ui, pct, true);
  }, 320);

  return {
    ui,
    set(p) {
      pct = p;
      setBackupPdfProgress(ui, pct, true);
    },
    done() {
      clearInterval(timer);
      setBackupPdfProgress(ui, 100, true);
      btn?.classList.remove("is-busy");
      setTimeout(() => {
        setBackupPdfProgress(ui, 0, false);
      }, 500);
    },
    fail() {
      clearInterval(timer);
      btn?.classList.remove("is-busy");
      setTimeout(() => {
        setBackupPdfProgress(ui, 0, false);
      }, 300);
    },
  };
}

  const btnBackupPdf = document.getElementById("btnBackupCadastrosPdf");

  // mostra/oculta botão conforme role
if (btnBackupPdf) {
  const ui = ensureBackupPdfProgressUi(btnBackupPdf);
  const show = isAdmin();

  btnBackupPdf.style.display = show ? "inline-flex" : "none";
  btnBackupPdf.hidden = !show;

  if (ui.wrap) {
    ui.wrap.hidden = !show;
    ui.wrap.style.display = show ? "inline-flex" : "";
    ui.wrap.style.verticalAlign = "middle";
  }
}

  // BACKUP PDF (cadastros)
  if (btnBackupPdf && !btnBackupPdf.__armed) {
  btnBackupPdf.addEventListener("click", async (ev) => {
    ev.preventDefault();

    if (!isAdmin()) {
      toastErr("Apenas admin pode gerar o PDF de backup.");
      return;
    }

    btnBackupPdf.disabled = false;
    const progress = startBackupPdfFakeProgress(btnBackupPdf);

    try {
      progress.set(14);

      const r = await fetch("/api/backup/pdf/cadastros", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });

      progress.set(88);

      if (!r.ok) {
        const t = await r.text().catch(() => "");
        throw new Error(t || ("HTTP " + r.status));
      }

      const blob = await r.blob();
      progress.set(96);

      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");

      const a = document.createElement("a");
      a.href = url;

      const cd = r.headers.get("content-disposition") || "";
      const m = cd.match(/filename="([^"]+)"/i);
      a.download = (m && m[1]) ? m[1] : "backup-cadastros.pdf";

      document.body.appendChild(a);
      a.click();
      a.remove();

      progress.done();
      toastOk("PDF de backup gerado.");
    } catch (e) {
      progress.fail();
      console.error("[ATS] Backup PDF falhou:", e);
      toastErr("Falha ao gerar PDF: " + (e?.message || e));
    } finally {
      btnBackupPdf.disabled = false;
    }
  });

  btnBackupPdf.__armed = true;
}


  //if (btnBackup) {
  //  btnBackup.style.display = isAdmin() ? "inline-flex" : "none";
  //}

  // ================= BACKUP DO SISTEMA (delegação, robusto) =================
  if (!document.__atsBackupDelegated) {
    document.__atsBackupDelegated = true;

    document.addEventListener("click", async (ev) => {
      const btn = ev.target?.closest?.("#btnBackupSystem");
      if (!btn) return;

      ev.preventDefault();

      const admin = window.__ATS_AUTH?.ok && window.__ATS_AUTH?.role === "admin";
      if (!admin) {
        toastErr("Apenas admin pode gerar backup.");
        return;
      }

      btn.disabled = true;

      try {
        const r = await fetch("/api/backup/system", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
        });

        if (!r.ok) {
          const t = await r.text().catch(() => "");
          throw new Error(t || ("HTTP " + r.status));
        }

        const blob = await r.blob();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);

        const cd = r.headers.get("content-disposition") || "";
        const m = cd.match(/filename="([^"]+)"/i);
        a.download = (m && m[1]) ? m[1] : "backup-sistema.zip";

        document.body.appendChild(a);
        a.click();
        a.remove();

        toastOk("Backup gerado e baixado.");
      } catch (e) {
        console.error("[ATS] Backup falhou:", e);
        toastErr("Falha ao gerar backup: " + (e?.message || e));
      } finally {
        btn.disabled = false;
      }
    }, true);
  }


  // EDITAR
  if (btnEdit && !btnEdit.__armed) {
    btnEdit.classList.remove("disabled");
    btnEdit.removeAttribute("disabled");
    btnEdit.setAttribute("aria-disabled", "false");

    btnEdit.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (btnEdit.classList.contains("disabled")) return;

      const re = typeof window.getSelectedRe === "function" ? window.getSelectedRe() : window.__ATS_SELECTED_RE || "";
      if (!re) { alert("Selecione um funcionário primeiro."); return; }

      const list = Array.isArray(window.all) ? window.all : (Array.isArray(all) ? all : []);
      const func = list.find((x) => String(x.re) === String(re));
      if (!func) { alert("Não encontrei o funcionário selecionado."); return; }

      if (typeof window.handleEdit === "function") window.handleEdit(func);
      else if (typeof handleEdit === "function") handleEdit(func);
      else console.warn("[ATS] handleEdit não está disponível");
    });

    btnEdit.__armed = true;
  }

  // EXCLUIR
  if (btnDelete && !btnDelete.__armed) {
    btnDelete.classList.remove("disabled");
    btnDelete.removeAttribute("disabled");
    btnDelete.setAttribute("aria-disabled", "false");

    btnDelete.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btnDelete.classList.contains("disabled")) return;

      const re = typeof window.getSelectedRe === "function" ? window.getSelectedRe() : window.ATSSELECTEDRE;
      if (!re) { alert("Selecione um funcionário primeiro."); return; }

      if (!confirm(`Excluir o cadastro de ${re}?`)) return;

      try {
        const resp = await fetch(`/api/funcionarios/${encodeURIComponent(re)}`, { method: "DELETE" });
        const result = await resp.json();
        if (!resp.ok) throw new Error(result.message || "Erro no servidor");

        all = all.filter(p => String(p.re || "").replace(/\D/g, "") !== String(re || "").replace(/\D/g, ""));

        render();

        document.querySelectorAll("#list .selected").forEach(el => el.classList.remove("selected"));
        document.getElementById("details").innerHTML = '<div class="empty">Selecione um funcionário na lista esquerda.</div>';
        window.setSelectedRe("");

        alert("Funcionário excluído com sucesso!");
        console.log("✅ Excluído:", result);
      } catch (err) {
        console.error("❌ Erro:", err);
        alert("Erro: " + err.message);
      }
    });

    btnDelete.__armed = true;
  }
}


// --------------------------- ROLE UI: BACKUP BUTTON ---------------------------
window.applyBackupButtonVisibility = window.applyBackupButtonVisibility || function applyBackupButtonVisibility() {
  const btn = document.getElementById("btnBackupSystem");
  if (!btn) return;

  const isAdmin = window.__ATS_AUTH?.ok && window.__ATS_AUTH?.role === "admin";
  btn.style.display = isAdmin ? "inline-flex" : "none";
};

// tenta aplicar agora e sempre que o DOM mudar (topbar pode re-renderizar)
try { window.applyBackupButtonVisibility(); } catch { }
try {
  const mo2 = new MutationObserver(() => { try { window.applyBackupButtonVisibility(); } catch { } });
  mo2.observe(document.documentElement, { childList: true, subtree: true });
} catch { }




/* ================= FINAL DO <<< BLOCO 1 >>> =======================

  /* =================================================================================
     ÍNDICE RÁPIDO (mapa do arquivo — navegação por “achar” texto) - <<< BLOCO 2 >>>
     ---------------------------------------------------------------------------------
     [Helpers comuns] ............. procure por: "Helpers comuns"
     [IR PRINT utilidades] ........ procure por: "IR PRINT: utilidades"
     [Datalists/Marcas/Modelos] ... procure por: "Listas BR (Marcas/Modelos/Cores)"
     [Busca global] ............... procure por: "Busca global (indexação leve)"
     [Redes sociais] .............. procure por: "Redes sociais (fallback completo)"
     [Máscaras/Formatadores] ...... procure por: "CPF / Fones / Recibo / PJMD Nº"
     [Render da lista] ............ procure: "function render("
         └─ Montagem do item ...... procure dentro por: "item.innerHTML = `"
     [Abrir detalhes] ............. procure: "function openDetails("
     [Normalizar profile] ......... procure: "normalizeProfileFields"
     [Ações Editar/Excluir] ....... procure: "updateActionIcons"
     ---------------------------------------------------------------
     Dica: use Ctrl+F e cole um destes marcadores para ir direto.
  ================================================================= */

// helper seguro (pega elemento por id)
const el = (id) => document.getElementById(id);

try {
  if (!document.getElementById("add-member-btn"))
    console.warn("[ATS] add-member-btn não encontrado");
  if (!document.getElementById("add-member-modal"))
    console.warn("[ATS] add-member-modal não encontrado");
} catch (e) {
  console.error("[ATS] sanity check", e);
}

// ====================================================================
// [BLOCO AUTH] - IIFE independente (fora do DOMContentLoaded)
// ====================================================================
(function () {
  // ====================================================================
  // [SEÇÃO] CONSTANTES / ELEMENTOS RAIZ
  // API: endpoint do backend Express (CRUD + upload de foto)
  // ====================================================================
  window.API = window.API || "/api/funcionarios";
  const API = window.API;

  // ====================================================================
  // [AUTH] Login + Roles (admin / readonly)
  // ====================================================================
  window.__ATS_AUTH = window.__ATS_AUTH || {
    ok: false,
    role: null,
    username: null,
    mustChangePassword: false
  };

  function applyRoleUI() {
    const role = window.__ATS_AUTH?.role || "readonly";
    const isAdmin = role === "admin";
    const canWrite = role === "admin" || role === "editor";

    // badge (se existir)
    try {
      if (typeof ensureAuthBadge === "function") ensureAuthBadge();
    } catch { }

    // ===== TOPBAR =====
    const btnEditTop = document.getElementById("btnEdit");
    const btnDeleteTop = document.getElementById("btnDelete");

    if (btnEditTop) {
      btnEditTop.classList.toggle("disabled", !isAdmin);
      btnEditTop.setAttribute("aria-disabled", String(!isAdmin));
      btnEditTop.style.pointerEvents = isAdmin ? "" : "none";
      btnEditTop.style.opacity = isAdmin ? "" : "0.45";
    }

    if (btnDeleteTop) {
      btnDeleteTop.classList.toggle("disabled", !isAdmin);
      btnDeleteTop.setAttribute("aria-disabled", String(!isAdmin));
      btnDeleteTop.style.pointerEvents = isAdmin ? "" : "none";
      btnDeleteTop.style.opacity = isAdmin ? "" : "0.45";
    }

    // ===== NOVO CADASTRO (topbar) =====
    const btnAdd = document.getElementById("add-member-btn");
    if (btnAdd) {
      btnAdd.classList.toggle("disabled", !canWrite);
      btnAdd.setAttribute("aria-disabled", String(!canWrite));
      btnAdd.style.pointerEvents = canWrite ? "" : "none";
      btnAdd.style.opacity = canWrite ? "" : "0.45";
    }



    const btnSaveModal = document.querySelector("#add-member-modal .btn-save");
    const editActions = document.querySelector("#add-member-modal .edit-actions");

    if (btnSaveModal) btnSaveModal.disabled = !isAdmin;

    // readonly: nunca mostrar caixa de salvar/cancelar
    if (editActions && !isAdmin) editActions.style.display = "none";

    // mostra/oculta botão Sair conforme auth
    const btnLogout = document.getElementById("btnLogout");
    if (btnLogout) btnLogout.style.display = window.__ATS_AUTH?.ok ? "" : "none";


    // "Minhas Pesquisas" → APENAS para usuários readonly
    (function ensureMyPesqBtnVisibility() {
      const apply = () => {
        const ok = !!window.__ATS_AUTH?.ok;
        const role = String(window.__ATS_AUTH?.role || "");

        document.querySelectorAll("#btnMyPesqReport").forEach((btn) => {
          const ok = !!window.__ATS_AUTH?.ok;
          const isAdmin = (window.__ATS_AUTH?.role === "admin");
          btn.style.display = (ok && !isAdmin) ? "" : "none";
        });

      };

      try { apply(); } catch { }

      // auth pode chegar depois
      try {
        let ticks = 0;
        const t = setInterval(() => {
          ticks++;
          try { apply(); } catch { }
          if (ticks >= 40) clearInterval(t);
        }, 250);
      } catch { }

      // DOM pode re-renderizar (topbar/profile)
      try {
        const mo = new MutationObserver(() => {
          try { apply(); } catch { }
        });
        mo.observe(document.documentElement, { childList: true, subtree: true });
      } catch { }
    })();


    // Recalcula ícones/ações em cards/lista
    try {
      if (typeof updateActionIcons === "function") updateActionIcons();
    } catch { }
  }

  // ✅ expõe para o resto do arquivo (evita "applyRoleUI undefined")
  window.applyRoleUI = window.applyRoleUI || applyRoleUI;

  function ensureLoginOverlay() {
    if (document.getElementById("ats-login-overlay")) return;

    // ✅ Esconde a UI do app enquanto não autenticar
    document.documentElement.classList.add("ats-auth-lock");

    const wrap = document.createElement("div");
    wrap.id = "ats-login-overlay";
    wrap.style.cssText = `
      position:fixed; inset:0; background:rgba(0,0,0,.55);
      display:flex; align-items:center; justify-content:center;
      z-index:99999;
    `;

    wrap.innerHTML = `
      <div style="width:360px; background:#fff; border-radius:12px; padding:16px; box-shadow:0 10px 30px rgba(0,0,0,.25); font-family:system-ui;">
        <div style="font-size:16px; font-weight:700; margin-bottom:10px;">Argos</div>

        <form id="ats-login-form" style="display:grid; gap:10px;">
          <input id="ats-login-user"
                 placeholder="Usuário"
                 autocomplete="username"
                 required
                 style="padding:10px; border:1px solid #ddd; border-radius:10px;">

          <input id="ats-login-pass"
                 placeholder="Senha"
                 type="password"
                 autocomplete="current-password"
                 required
                 style="padding:10px; border:1px solid #ddd; border-radius:10px;">

          <button id="ats-login-btn"
                  type="submit"
                  style="padding:10px; border:0; border-radius:10px; cursor:pointer; font-weight:700;">
            Entrar
          </button>

          <div id="ats-login-err" style="color:#b91c1c; font-size:12px; min-height:16px;"></div>
        </form>
      </div>
    `;

    document.body.appendChild(wrap);

    // ✅ Enter funciona porque agora é submit de <form>
    const form = document.getElementById("ats-login-form");
    if (form && !form.__armedSubmit) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault(); // 🔒 evita reload

        // ✅ evita duplo submit (Enter rápido + clique)
        if (form.__busy) return;
        form.__busy = true;

        const btnLogin = document.getElementById("ats-login-btn");
        const btnOldText = btnLogin ? btnLogin.textContent : "Entrar";

        if (btnLogin) {
          btnLogin.disabled = true;
          btnLogin.style.opacity = "0.7";
          btnLogin.style.cursor = "not-allowed";
          btnLogin.textContent = "Entrando...";
        }

        try {
          const u = document.getElementById("ats-login-user")?.value?.trim() || "";
          const p = document.getElementById("ats-login-pass")?.value || "";

          const errEl = document.getElementById("ats-login-err");
          if (errEl) errEl.textContent = "";

          if (!u || !p) {
            if (errEl) errEl.textContent = "Informe usuário e senha.";
            return;
          }

          const r = await fetch("/api/auth/login", {
            method: "POST",
            credentials: "include",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: u, password: p })
          });

          const txt = await r.text().catch(() => "");
          let j = {};
          try { j = JSON.parse(txt || "{}"); } catch { }

          if (!r.ok) {
            if (errEl) errEl.textContent = j?.error || j?.message || `Falha no login (${r.status}).`;
            return;
          }

          // ✅ sucesso (o /login já retorna role + mustChangePassword)
          window.__ATS_AUTH = {
            ok: true,
            username: j.username,
            role: j.role,
            mustChangePassword: !!j.mustChangePassword
          };

          try { window.applyRoleUI?.(); } catch { }
          try { window.ensureAuthBadge?.(); } catch { }

          // fecha overlay
          document.getElementById("ats-login-overlay")?.remove();

          // 🔒 Se precisa trocar senha, mantém lock e abre modal
          if (window.__ATS_AUTH.mustChangePassword) {
            document.documentElement.classList.add("ats-auth-lock");
            try { window.showChangePasswordModal?.(); } catch (e2) {
              console.error("[ATS] showChangePasswordModal falhou:", e2);
            }
            return;
          }

          // ✅ caso normal: libera e carrega SEM reload
          document.documentElement.classList.remove("ats-auth-lock");

          try { await window.loadList?.(); } catch (e3) {
            console.warn("[ATS] loadList falhou após login:", e3);
          }

        } catch (e4) {
          console.error("[ATS] Erro no login:", e4);
          const errEl = document.getElementById("ats-login-err");
          if (errEl) errEl.textContent = "Erro de rede ao tentar login.";
        } finally {
          // ✅ libera SEMPRE (mesmo com return no meio)
          form.__busy = false;

          const btn = document.getElementById("ats-login-btn");
          if (btn) {
            btn.disabled = false;
            btn.style.opacity = "";
            btn.style.cursor = "";
            btn.textContent = btnOldText || "Entrar";
          }
        }
      });

      form.__armedSubmit = true;
    }
  }

  // ✅ expõe se outros blocos chamarem
  window.ensureLoginOverlay = window.ensureLoginOverlay || ensureLoginOverlay;
})();



// ================================ FIM DO BLOCO 2 ==========================================


// ==================== MODAL: Trocar Senha (1º acesso) ====================
function ensureChangePasswordModal() {
  if (document.getElementById("ats-change-pass-overlay")) return;

  const ov = document.createElement("div");
  ov.id = "ats-change-pass-overlay";
  ov.style.cssText = `
      position: fixed; inset: 0; z-index: 99999;
      background: rgba(0,0,0,.55);
      display: none;
      align-items: center; justify-content: center;
      padding: 18px;
    `;

  ov.innerHTML = `
      <div style="
        width: min(420px, 96vw);
        background: #fff;
        border-radius: 16px;
        padding: 16px;
        box-shadow: 0 20px 60px rgba(0,0,0,.25);
        border: 1px solid rgba(0,0,0,.08);
      ">
        <div style="font-weight:800; font-size:16px; margin-bottom:6px;">
          Trocar senha (primeiro acesso)
        </div>
        <div style="font-size:13px; color:#555; margin-bottom:12px;">
          Por segurança, você precisa definir uma nova senha para continuar.
        </div>

        <div style="display:flex; flex-direction:column; gap:10px;">
          <label style="font-size:12px; font-weight:700;">
            Senha atual
            <input id="atsOldPass" type="password" autocomplete="current-password"
              style="width:100%; margin-top:6px; padding:10px; border:1px solid #ddd; border-radius:10px;">
          </label>

          <label style="font-size:12px; font-weight:700;">
            Nova senha
            <input id="atsNewPass" type="password" autocomplete="new-password"
              style="width:100%; margin-top:6px; padding:10px; border:1px solid #ddd; border-radius:10px;">
          </label>

          <label style="font-size:12px; font-weight:700;">
            Confirmar nova senha
            <input id="atsNewPass2" type="password" autocomplete="new-password"
              style="width:100%; margin-top:6px; padding:10px; border:1px solid #ddd; border-radius:10px;">
          </label>

          <div id="atsChangePassErr" style="color:#b91c1c; font-weight:700; font-size:12px; min-height:16px;"></div>

          <button id="atsChangePassBtn" type="button" style="
            width:100%;
            padding:10px 12px;
            border:none;
            border-radius:12px;
            background:#111827;
            color:#fff;
            font-weight:800;
            cursor:pointer;
          ">Salvar nova senha</button>
        </div>
      </div>
    `;

  document.body.appendChild(ov);

  const btn = ov.querySelector("#atsChangePassBtn");
  btn.addEventListener("click", async () => {
    const err = ov.querySelector("#atsChangePassErr");
    if (err) err.textContent = "";

    const oldPassword = ov.querySelector("#atsOldPass")?.value || "";
    const newPassword = ov.querySelector("#atsNewPass")?.value || "";
    const newPassword2 = ov.querySelector("#atsNewPass2")?.value || "";

    if (!oldPassword || !newPassword || !newPassword2) {
      if (err) err.textContent = "Preencha todos os campos.";
      return;
    }
    if (newPassword.length < 8) {
      if (err) err.textContent = "A nova senha deve ter pelo menos 8 caracteres.";
      return;
    }
    if (newPassword !== newPassword2) {
      if (err) err.textContent = "A confirmação não confere.";
      return;
    }

    btn.disabled = true;
    btn.style.opacity = "0.7";

    try {
      const r = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword, newPassword })
      });

      const txt = await r.text().catch(() => "");
      if (!r.ok) {
        let msg = "Não foi possível trocar a senha.";
        try {
          const j = JSON.parse(txt || "{}");
          msg = j?.error || j?.message || msg;
        } catch {
          if (txt) msg = txt;
        }
        if (err) err.textContent = msg;
        return;
      }

      // ✅ sucesso: atualiza estado e libera o sistema
      if (!window.__ATS_AUTH) window.__ATS_AUTH = { ok: true };
      window.__ATS_AUTH.mustChangePassword = false;

      hideChangePasswordModal();
      document.documentElement.classList.remove("ats-auth-lock");

      try { window.applyRoleUI?.(); } catch { }
      try { window.ensureAuthBadge?.(); } catch { }

      // se a lista ainda não carregou, tenta agora
      try { await window.loadList?.(); } catch { }


    } catch (e) {
      if (err) err.textContent = "Erro de rede. Tente novamente.";
    } finally {
      btn.disabled = false;
      btn.style.opacity = "1";
    }
  });
}

function showChangePasswordModal() {
  ensureChangePasswordModal();
  const ov = document.getElementById("ats-change-pass-overlay");
  if (ov) {
    ov.style.display = "flex";
    ov.style.visibility = "visible";
    ov.style.opacity = "1";
    ov.style.zIndex = "999999";
  }
  document.documentElement.classList.add("ats-auth-lock");
  setTimeout(() => document.getElementById("atsOldPass")?.focus(), 50);
}

function hideChangePasswordModal() {
  const ov = document.getElementById("ats-change-pass-overlay");
  if (ov) ov.style.display = "none";
}

async function initAuth() {
  // trava para evitar múltiplas chamadas simultâneas
  if (window.__ATS_INITAUTH_INFLIGHT__) return window.__ATS_INITAUTH_INFLIGHT__;

  window.__ATS_INITAUTH_INFLIGHT__ = (async () => {
    try {
      const r = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });

      // ✅ 401 é esperado quando ainda não logou: não é erro
      if (r.status === 401) {
        window.__ATS_AUTH = { ok: false, role: null, username: null, mustChangePassword: false };
        document.documentElement.classList.add("ats-auth-lock");
        try { window.ensureLoginOverlay?.(); } catch { }
        return null;
      }

      if (!r.ok) {
        console.warn("[ATS] /api/auth/me HTTP:", r.status);
        window.__ATS_AUTH = { ok: false, role: null, username: null, mustChangePassword: false };
        document.documentElement.classList.add("ats-auth-lock");
        try { window.ensureLoginOverlay?.(); } catch { }
        return null;
      }

      const me = await r.json().catch(() => ({}));

      window.__ATS_AUTH = {
        ok: true,
        role: me.role,
        username: me.username,
        mustChangePassword: !!me.mustChangePassword
      };

      try { window.applyRoleUI?.(); } catch { }

      // ✅ se precisa trocar senha, mantém lock e abre modal
      if (window.__ATS_AUTH.mustChangePassword) {
        document.documentElement.classList.add("ats-auth-lock");
        try { window.showChangePasswordModal?.(); } catch { }
      } else {
        // ✅ autenticado e sem troca pendente: libera UI
        document.documentElement.classList.remove("ats-auth-lock");
      }

      return me;

    } catch (e) {
      // aqui sim é erro real (rede, exceção etc.)
      console.warn("[ATS] initAuth falhou:", e);
      window.__ATS_AUTH = { ok: false, role: null, username: null, mustChangePassword: false };
      document.documentElement.classList.add("ats-auth-lock");
      try { window.ensureLoginOverlay?.(); } catch { }
      return null;
    } finally {
      window.__ATS_INITAUTH_INFLIGHT__ = null;
    }
  })();

  return window.__ATS_INITAUTH_INFLIGHT__;
}


// ============================= FIM DO BLOCO 3 =================================


// ======== BLOCO 4 - EXPÕE GLOBAL + BOOT (sem auth automática) ===========

(function atsExposeAndBoot() {
  // expõe (mantém compatibilidade, sem ReferenceError)
  try { if (typeof window.applyRoleUI === "function") window.applyRoleUI = window.applyRoleUI; } catch { }
  try { if (typeof window.ensureLoginOverlay === "function") window.ensureLoginOverlay = window.ensureLoginOverlay; } catch { }
  try { if (typeof window.initAuth === "function") window.initAuth = window.initAuth; } catch { }

  try { if (typeof window.ensureChangePasswordModal === "function") window.ensureChangePasswordModal = window.ensureChangePasswordModal; } catch { }
  try { if (typeof window.showChangePasswordModal === "function") window.showChangePasswordModal = window.showChangePasswordModal; } catch { }
  try { if (typeof window.hideChangePasswordModal === "function") window.hideChangePasswordModal = window.hideChangePasswordModal; } catch { }

  // ✅ BOOT ÚNICO: NÃO chama /api/auth/me
  const boot = () => {
    if (window.__ATS_BOOTED__) return;
    window.__ATS_BOOTED__ = true;

    // apenas mostra o overlay de login
    try {
      window.ensureLoginOverlay?.();
    } catch (e) {
      console.warn("[ATS] ensureLoginOverlay falhou:", e);
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { boot(); }, { once: true });
  } else {
    boot();
  }
})();



// -------------------------------------------------------------------
// Daqui pra baixo, (listEl/detailsEl etc)
// -------------------------------------------------------------------


// ====================================================================
// STATE MANAGER (fonte única da verdade)
// ====================================================================

(function ATS_STATE_MANAGER() {
  if (window.ATS && window.ATS.state && window.ATS.setState) return;

  const listeners = new Set();

  // estado inicial (puxa o que já existe no seu arquivo)
  const state = {
    auth: window.__ATS_AUTH || null,
    activeStatus: window.activeStatus || "all",
    irPendingOnly: !!window.irFilterPendingOn,
    searchText: window.searchText || "",
    selectedRe: (typeof window.getSelectedRe === "function" && window.getSelectedRe()) || window.selectedRe || "",
    // dados
    all: Array.isArray(window.all) ? window.all : [],
    lastRenderedList: Array.isArray(window.atsLastRenderedList) ? window.atsLastRenderedList : [],
  };

  function getState() { return state; }

  function setState(patch = {}, meta = {}) {
    const prev = { ...state };
    Object.assign(state, patch);

    // compat com o que já existe hoje (só espelha campos alterados)
    try { if ("activeStatus" in patch) window.activeStatus = state.activeStatus; } catch { }
    try { if ("irPendingOnly" in patch) window.irFilterPendingOn = state.irPendingOnly; } catch { }
    try { if ("searchText" in patch) window.searchText = state.searchText; } catch { }
    try { if ("selectedRe" in patch) window.selectedRe = state.selectedRe; } catch { }
    try { if ("all" in patch) window.all = state.all; } catch { }
    try { if ("lastRenderedList" in patch) window.atsLastRenderedList = state.lastRenderedList; } catch { }


    // notifica
    listeners.forEach((fn) => {
      try { fn(state, prev, meta); } catch (e) { console.warn("[ATS] state listener err:", e); }
    });
  }

  function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  // namespace único
  window.ATS = window.ATS || {};
  window.ATS.state = state;
  window.ATS.getState = getState;
  window.ATS.setState = setState;
  window.ATS.subscribe = subscribe;
})();


// ====================================================================
// BLOCO 2: Render automático quando o estado muda
// ====================================================================
ATS.subscribe((s, prev, meta) => {
  // 1) quando muda filtro/busca/dados → re-renderiza lista
  const mustRerender =
    s.activeStatus !== prev.activeStatus ||
    s.irPendingOnly !== prev.irPendingOnly ||
    s.searchText !== prev.searchText ||
    s.all !== prev.all;


  if (mustRerender) {
    try {
      // ✅ dedupe: no máximo 1 re-render por frame (evita duplicidade leve)
      if (window.__ATS_RERENDER_LOCK__) return;
      window.__ATS_RERENDER_LOCK__ = true;

      requestAnimationFrame(() => {
        window.__ATS_RERENDER_LOCK__ = false;

        try {
          if (typeof window.rerenderMainList === "function") window.rerenderMainList();
          else if (typeof window.render === "function") window.render();
        } catch (e) {
          console.warn("[ATS] rerender falhou:", e);
        }
      });
    } catch (e) {
      console.warn("[ATS] rerender falhou:", e);
    }
  }


  // 1b) se mudou searchText e existe detalhe aberto → atualiza só o highlight (sem re-render do detalhe)
  if (s.searchText !== prev.searchText && s.selectedRe) {
    try {
      window.atsScheduleDetailsHighlight?.(String(s.searchText || ""));
    } catch (e) {
      console.warn("[ATS] update highlight details falhou:", e);
    }
  }


  // 2) quando muda seleção → ou volta “vazia”, ou abre detalhes
  if (s.selectedRe !== prev.selectedRe) {
    try {
      const det = document.getElementById("details");

      // 2a) seleção vazia → tela padrão
      if (!s.selectedRe) {
        if (det) det.innerHTML = `<div class="empty">Selecione um funcionário na lista.</div>`;
        return;
      }

      // 2b) seleção preenchida → abre detalhes pelo RE (fonte: state.all)
      const reSel = String(s.selectedRe || "").replace(/\D/g, "");
      const list = Array.isArray(ATS.state.all)
        ? ATS.state.all
        : (Array.isArray(window.all) ? window.all : []);

      const f = list.find((x) => String(x?.re || "").replace(/\D/g, "") === reSel);

      if (f && typeof window.openDetails === "function") {
        window.openDetails(f);

        // ✅ reaplica highlight (pós-render) se houver busca ativa
        try {
          window.atsScheduleDetailsHighlight?.(String(s.searchText || ""));
        } catch { }

      }
    } catch (e) {
      console.warn("[ATS] seleção → detalhes falhou:", e);
    }
  }
});

// ✅ disjuntor: quando subscribe está ativo, evitamos renders duplicados em outros lugares
window.__ATS_RENDER_VIA_SUBSCRIBE = true;


const listEl = document.getElementById("list");
const detailsEl = document.getElementById("details");


// 🔧 expõe refs para patches antigos que usam detailsEl/listEl como global
window.listEl = listEl;
window.detailsEl = detailsEl;


// ==================== THEME (claro/escuro) ====================
(function armThemeToggle() {
  if (window.__ATS_THEME_ARMED__) return;
  window.__ATS_THEME_ARMED__ = true;

  const KEY = "ats-theme"; // "light" | "dark"

  function applyTheme(mode) {
    const wantsDark = mode === "dark";

    // 🚫 Não aplicar tema na tela de login / lock
    const locked = document.documentElement.classList.contains("ats-auth-lock");
    const loginOn = !!document.getElementById("ats-login-overlay");

    const canApply = !locked && !loginOn;

    document.documentElement.classList.toggle("theme-dark", wantsDark && canApply);

    const btn = document.getElementById("btnTheme");
    if (btn) {
      const isDarkNow = document.documentElement.classList.contains("theme-dark");
      btn.setAttribute("aria-pressed", isDarkNow ? "true" : "false");

      const ico = btn.querySelector(".theme-toggle-ico");
      if (ico) ico.textContent = isDarkNow ? "🌙" : "☀️";

      btn.title = isDarkNow
        ? "Tema escuro (clique para claro)"
        : "Tema claro (clique para escuro)";
    }
  }

  function getInitialTheme() {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved;
    // fallback: preferência do SO
    try {
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        return "dark";
      }
    } catch { }
    return "light";
  }

  function toggleTheme() {
    const cur = document.documentElement.classList.contains("theme-dark") ? "dark" : "light";
    const next = cur === "dark" ? "light" : "dark";
    localStorage.setItem(KEY, next);
    applyTheme(next);
  }

  function bind() {
    const btn = document.getElementById("btnTheme");
    if (!btn || btn.__armed) return;
    btn.addEventListener("click", toggleTheme);
    btn.__armed = true;
    applyTheme(getInitialTheme());
  }

  // primeira tentativa
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind, { once: true });
  } else {
    bind();
  }

  // reaplica quando lock/login mudarem (sem travar)
  try {
    let lastLock = null;
    let lastLogin = null;

    const mo = new MutationObserver(() => {
      const lockedNow = document.documentElement.classList.contains("ats-auth-lock");
      const loginNow = !!document.getElementById("ats-login-overlay");

      if (lockedNow === lastLock && loginNow === lastLogin) return;
      lastLock = lockedNow;
      lastLogin = loginNow;

      applyTheme(getInitialTheme());
    });

    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    mo.observe(document.body, { childList: true }); // ✅ SEM subtree
  } catch { }

  // re-bind se a topbar for alterada (você já usa observer na topbar)
  try {
    const topbar = document.querySelector(".topbar");
    if (topbar) {
      const mo = new MutationObserver(() => bind());
      mo.observe(topbar, { childList: true });
    }
  } catch { }
})();



// Aba/OPM ativa (Todos, EM, FT, cias, RPT, Transferidos)
let activeStatus = "em";
window.activeStatus = "em";

if (window.ATS && window.ATS.state) {
  window.ATS.state.activeStatus = "em";
}


// ====================================================================
// BLOCO 4: ALERTAS (CNH / Aniversário / Licenciamento) + Botão 🔔 + Modal
// ====================================================================
(function ATS_ALERTS_ENGINE() {
  if (window.__ATS_ALERTS_ENGINE__) return;
  window.__ATS_ALERTS_ENGINE__ = true;

  const DAY = 24 * 60 * 60 * 1000;

  // ------------------ utils ------------------
  function onlyDigits(s) { return String(s || "").replace(/\D/g, ""); }

  function parseBRorISODate(s) {
    if (!s) return null;
    const str = String(s).trim();
    if (!str) return null;

    // tenta ISO / Date nativo
    const d1 = new Date(str);
    if (!Number.isNaN(d1.getTime())) return d1;

    // dd/mm/yyyy
    const m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) return new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00`);

    return null;
  }

  function fmtDate(d) {
    if (!d || !(d instanceof Date) || Number.isNaN(d.getTime())) return "—";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yy = d.getFullYear();
    return `${dd}/${mm}/${yy}`;
  }

  function getFieldFirst(f, keys) {
    for (const k of keys) {
      const v = f?.[k];
      if (v !== undefined && v !== null && String(v).trim() !== "") return v;
    }
    return "";
  }

  // ------------------ getters (com fallbacks) ------------------
  function getCnhValDate(f) {
    const raw = getFieldFirst(f, [
      "cnhValidade", "validadeCnh", "docCnhValidade", "doc-cnh-validade",
      "doc_cnh_validade", "cnh_validade", "cnhVal", "cnhVenc"
    ]);
    return parseBRorISODate(raw);
  }

  function getNascimentoDate(f) {
    const raw = getFieldFirst(f, ["nascimento", "dataNascimento", "data_nascimento", "dn"]);
    return parseBRorISODate(raw);
  }

  function getLicDate(f) {
    const raw = getFieldFirst(f, [
      "veicLicenciamento", "licenciamento", "licenciamentoValidade", "lic_val",
      "veicLicVal", "veicLicVenc", "licVenc"
    ]);
    return parseBRorISODate(raw);
  }

  function getRe(f) {
    return onlyDigits(getFieldFirst(f, ["re", "RE", "username", "id", "matricula"]));
  }

  function getNome(f) {
    return String(getFieldFirst(f, ["nomeCompleto", "nome", "nome completo", "nomeCompleto", "nomeGuerra"]) || "—");
  }

  // ------------------ compute ------------------
  function computeAlerts(list) {
    const now = new Date();
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekEnd = new Date(today0.getTime() + 7 * DAY);

    const cnhExpired = [];
    const licExpired = [];
    const bdayToday = [];
    const bdayWeek = [];

    for (const f of list || []) {
      const re = getRe(f);
      const nome = getNome(f);

      // CNH vencida
      const cnh = getCnhValDate(f);
      if (cnh && cnh < today0) {
        cnhExpired.push({ re, nome, date: cnh });
      }

      // Licenciamento vencido
      const lic = getLicDate(f);
      if (lic && lic < today0) {
        licExpired.push({ re, nome, date: lic });
      }

      // Aniversário: hoje e na semana
      const dn = getNascimentoDate(f);
      if (dn) {
        // próximo aniversário
        const next = new Date(today0.getFullYear(), dn.getMonth(), dn.getDate());
        if (next < today0) next.setFullYear(next.getFullYear() + 1);

        if (next.getTime() === today0.getTime()) {
          bdayToday.push({ re, nome, when: next });
        } else if (next > today0 && next <= weekEnd) {
          bdayWeek.push({ re, nome, when: next });
        }
      }
    }

    cnhExpired.sort((a, b) => a.date - b.date);
    licExpired.sort((a, b) => a.date - b.date);
    bdayToday.sort((a, b) => a.nome.localeCompare(b.nome));
    bdayWeek.sort((a, b) => a.when - b.when);

    return { cnhExpired, licExpired, bdayToday, bdayWeek };
  }

  // ------------------ UI (botão + modal) ------------------
  function ensureBellUI() {
    const bar = document.querySelector(".topbar");
    if (!bar) return;

    // já existe?
    if (document.getElementById("atsBellBtn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "atsBellBtn";
    btn.className = "icon-btn";
    btn.title = "Pendências (CNH / Aniversário / Licenciamento)";

    // ✅ garante que não “grude”/sobreponha o editar
    btn.style.cssText = `
    position: relative;
    margin-right: 10px;
    z-index: 20;
  `;

    btn.innerHTML = `
    <i class="fa-solid fa-bell"></i>
    <span id="atsBellBadge"
          style="position:absolute; right:-6px; top:-6px; min-width:18px; height:18px;
                 padding:0 5px; border-radius:999px; font-size:11px; line-height:18px;
                 background:#ef4444; color:#fff; font-weight:900; display:none; text-align:center;">
      0
    </span>
  `;


    // coloca o sininho na extrema esquerda (dentro de .topbar-left)
    const left = document.querySelector(".topbar .topbar-left");
    if (left) {
      left.appendChild(btn);
    } else {
      bar.insertBefore(btn, bar.firstChild);
    }


    btn.addEventListener("click", (ev) => {
      // ✅ impede “vazar” click para handlers/elementos próximos
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();

      const st = (window.ATS && window.ATS.state) ? window.ATS.state : null;
      const all = (st && Array.isArray(st.all)) ? st.all : (Array.isArray(window.all) ? window.all : []);
      const pack = computeAlerts(all);
      openAlertsModal(pack);
    }, true);
  }


  function openAlertsModal(pack) {
    // remove modal anterior
    document.getElementById("atsAlertsOverlay")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "atsAlertsOverlay";
    overlay.style.cssText =
      "position:fixed; inset:0; background:rgba(0,0,0,.35); display:flex; align-items:center; justify-content:center; z-index:99999;";

    const box = document.createElement("div");
    box.style.cssText =
      "width:min(820px,92vw); max-height:85vh; background:#fff; border:1px solid var(--border,#ddd); border-radius:14px; padding:14px; overflow:auto;";

    const mkSection = (title, rows, kind) => {
      const header = `<div style="font-weight:900; margin:14px 0 8px;">${title} <span style="opacity:.65;">(${rows.length})</span></div>`;
      if (!rows.length) return header + `<div style="opacity:.65; font-size:13px;">—</div>`;

      const items = rows.map((r) => {
        const when = r.date ? fmtDate(r.date) : (r.when ? fmtDate(r.when) : "—");
        return `
          <div data-re="${r.re}" data-kind="${kind}"
               style="display:flex; align-items:center; justify-content:space-between; gap:10px;
                      padding:10px; border:1px solid #eee; border-radius:12px; margin-bottom:8px; cursor:pointer;">
            <div style="min-width:0;">
              <div style="font-weight:900; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${r.nome || "—"}
              </div>
              <div style="opacity:.7; font-size:12px;">RE: ${r.re || "—"}</div>
            </div>
            <div style="font-weight:900; font-size:13px; opacity:.9;">${when}</div>
          </div>
        `;
      }).join("");

      return header + items;
    };

    const total =
      pack.cnhExpired.length + pack.licExpired.length + pack.bdayToday.length + pack.bdayWeek.length;

    box.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
        <div style="font-weight:900; font-size:16px;">🔔 Pendências</div>
        <button id="atsAlertsClose" type="button"
          style="padding:6px 10px; border-radius:10px; border:1px solid var(--border,#ddd); background:#fff; cursor:pointer;">
          Fechar
        </button>
      </div>

      <div style="margin-top:8px; font-size:12px; opacity:.75;">
        Total: <b>${total}</b> (CNH vencida, aniversários e licenciamento)
      </div>

      ${mkSection("CNH vencida", pack.cnhExpired, "cnh")}
      ${mkSection("Licenciamento vencido", pack.licExpired, "lic")}
      ${mkSection("Aniversário hoje", pack.bdayToday, "bdayToday")}
      ${mkSection("Aniversário nos próximos 7 dias", pack.bdayWeek, "bdayWeek")}
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    box.querySelector("#atsAlertsClose")?.addEventListener("click", close);

    // clique em item → abre perfil via state
    box.querySelectorAll("[data-re]").forEach((el) => {
      el.addEventListener("click", () => {
        const re = el.getAttribute("data-re") || "";
        if (!re) return;
        close();
        if (window.ATS && typeof window.ATS.setState === "function") {
          window.ATS.setState({ selectedRe: re }, { src: "alerts:open" });
        } else {
          // fallback
          window.setSelectedRe?.(re);
        }
      });
    });
  }

  function updateBadgeCounts(list) {
    ensureBellUI();
    const badge = document.getElementById("atsBellBadge");
    if (!badge) return;

    const pack = computeAlerts(list);
    const total =
      pack.cnhExpired.length + pack.licExpired.length + pack.bdayToday.length + pack.bdayWeek.length;

    badge.textContent = String(total);
    badge.style.display = total ? "inline-block" : "none";
  }

  // roda ao mudar lista (multiusuário no futuro vai atualizar all → state → aqui)
  if (window.ATS && typeof window.ATS.subscribe === "function") {
    window.ATS.subscribe((s, prev) => {
      if (s.all !== prev.all) {
        const list = Array.isArray(s.all) ? s.all : [];
        updateBadgeCounts(list);
      }
    });
  }

  // roda 1x
  try {
    const st = (window.ATS && window.ATS.state) ? window.ATS.state : null;
    const list = (st && Array.isArray(st.all)) ? st.all : (Array.isArray(window.all) ? window.all : []);
    updateBadgeCounts(list);
  } catch { }
})();




// ====================================================================
// PATCH UX: ao clicar em filtros da TOPBAR, limpa seleção e volta tela "vazia"
// (igual ao pós-login: "Selecione um funcionário na lista.")
// ====================================================================
(function armTopbarClearSelectionOnFilter() {
  if (window.__ATS_TOPBAR_CLEARSEL_ARMED__) return;
  window.__ATS_TOPBAR_CLEARSEL_ARMED__ = true;

  function clearSidebarSelection() {
    // 1) limpa estado de seleção (compat)
    try { window.__ATS_SELECTED_RE = ""; } catch { }
    try {
      if (typeof window.setSelectedRe === "function") window.setSelectedRe("");
      else window.selectedRe = "";
    } catch { }
    try {
      // se você usa estado local também, zera (não quebra se não existir)
      if (typeof selectedRe !== "undefined") selectedRe = null;
    } catch { }

    // 2) remove highlight visual do item selecionado
    try {
      document
        .querySelectorAll(
          "#list .is-selected, #list .selected, #list .active, #list [aria-current='true']"
        )
        .forEach((el) => {
          el.classList.remove("is-selected", "selected", "active");
          el.removeAttribute("aria-current");
        });
    } catch { }

    // 3) limpa painel de detalhes para o estado “sem nada”
    try {
      const det = document.getElementById("details");
      if (det) det.innerHTML = `<div class="empty">Selecione um funcionário na lista.</div>`;
    } catch { }
  }

  // usa CAPTURE para rodar antes dos handlers que re-renderizam
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest(".topbar .tab, .topbar .chip");
      if (!btn) return;

      // Só quando for um FILTRO (tem data-key ou data-status)
      const k = (btn.dataset && (btn.dataset.key || btn.dataset.status)) || "";
      if (!k) return;

      clearSidebarSelection();
    },
    true
  );
})();


// ✅ mantém window.activeStatus sincronizado (render usa window.activeStatus)
window.activeStatus = window.activeStatus || activeStatus;


// Filtro combinado de IR (quando true mostra só pendentes do ano vigente)
let irFilterPendingOn = false;

// Última lista renderizada (já filtrada) – usada para exportar PDF
let lastRenderedList = [];


function rerenderMainList() {
  // NÃO dispare evento "input" aqui (isso cria loop com a busca global)
  try {
    if (typeof window.render === "function") return window.render();

    // fallbacks antigos (se existirem em algum build)
    if (typeof window.renderList === "function") return window.renderList();
    if (typeof window.refreshList === "function") return window.refreshList();
    if (typeof window.updateList === "function") return window.updateList();
    if (typeof window.renderMembers === "function") return window.renderMembers();
  } catch (e) {
    console.warn("[ATS] rerenderMainList falhou:", e);
  }
}




// === Filtro combinado de IR vigente + Exportar PDF ===
(function armIrFilterAndExport() {
  const btnFilter = document.getElementById("btnIrPending");
  const btnPdf = document.getElementById("btnIrPdf");

  function getCurrentIrYear() {
    return new Date().getFullYear();
  }
  window.getCurrentIrYear = getCurrentIrYear;

  if (btnFilter && !btnFilter.__armed) {
    btnFilter.addEventListener("click", () => {
      irFilterPendingOn = !irFilterPendingOn;

      btnFilter.classList.toggle("is-active", irFilterPendingOn);
      btnFilter.title = irFilterPendingOn
        ? "Filtro ativo: mostrando apenas quem NÃO entregou o IR do ano vigente"
        : "Mostrar apenas quem NÃO entregou o IR do ano vigente (combinando com o filtro EM/FT/Cias/RPT/Transferidos)";

      if (typeof rerenderMainList === "function") rerenderMainList();
      else if (typeof render === "function") render();
    });

    btnFilter.__armed = true;
  }

  if (btnPdf && !btnPdf.__armed) {
    btnPdf.addEventListener("click", () => {
      try {
        if (!lastRenderedList || !lastRenderedList.length) {
          alert("Não há registros na lista atual para exportar.");
          return;
        }
        exportIrListToPrint(lastRenderedList);
      } catch (err) {
        console.error("[ATS] Falha ao exportar lista de IR:", err);
        alert("Não foi possível gerar a lista para impressão.");
      }
    });

    btnPdf.__armed = true;
  }

  // ... (continua seu código daqui em diante)
})();

// Abre uma NOVA ABA com a tabela de IR e um botão de imprimir
function exportIrListToPrint(list) {
  const year = getCurrentIrYear();

  const rows = list
    .map((f, idx) => {
      const nome = (() => {
        const full =
          (f.nomeCompleto ||
            f.nome_completo ||
            f.nomeCivil ||
            f.nome ||
            "") + "";

        const guerra = (f.nomeGuerra || f.nome_guerra || "").trim();

        if (!guerra) return full || "—";

        const regex = new RegExp(`\\b${guerra}\\b`, "i");
        if (regex.test(full)) {
          return full.replace(regex, (match) => `<strong>${match}</strong>`);
        }

        const base = full || "";
        return `<strong>${guerra}</strong>${base ? " " + base : ""}`;
      })();

      const pg =
        f.posto ||
        f.postoGrad ||
        f.posto_graduacao ||
        f.postoGraduacao ||
        f.graduacao ||
        f.grad ||
        f.patente ||
        "—";

      const re =
        f.re ||
        f.RE ||
        f.registro ||
        f.matricula ||
        f.matrícula ||
        f.id ||
        "—";

      const opm =
        f.rpt ||
        f.opmAtual ||
        f.opm_atual ||
        f.opm ||
        f.status ||
        f.unidade ||
        f.lotacao ||
        f.lotação ||
        "—";

      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${pg}</td>
          <td>${re}</td>
          <td>${nome}</td>
          <td>${opm}</td>
        </tr>
      `;
    })
    .join("");

  const html = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="utf-8" />
      <title>Não entregaram ${year}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        @page { size: A4; margin: 8mm; }
        * { box-sizing: border-box; }
        body {
          margin: 8mm;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          color: #111827;
          background: #f9fafb;
        }
        .toolbar {
          position: sticky;
          top: 0;
          display: flex;
          justify-content: flex-end;
          gap: 8px;
          padding: 8px 0 12px;
          margin-bottom: 16px;
          background: #f9fafb;
          border-bottom: 1px solid #e5e7eb;
          z-index: 10;
        }
        .toolbar button {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          font-size: 13px;
          font-weight: 500;
          border-radius: 9999px;
          border: 1px solid #111827;
          background: #111827;
          color: #fff;
          cursor: pointer;
        }
        .toolbar button span.icon { font-size: 15px; }
        h1 { font-size: 20px; margin: 0 0 4px; text-align: center; }
        h2 { font-size: 13px; margin: 0 0 16px; font-weight: 400; color: #4b5563; text-align: center; }
        table {
          border-collapse: collapse;
          width: auto;
          max-width: 100%;
          margin: 0 auto;
          background: #fff;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
        }
        th, td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; font-size: 12px; }
        th { background: #f3f4f6; }
        tbody tr:nth-child(even) { background: #f9fafb; }
        @media print {
          body { margin: 8mm; background: #fff; }
          .toolbar { display: none; }
          table { box-shadow: none; }
        }
      </style>
    </head>
    <body>
      <div class="toolbar">
        <button type="button" onclick="window.print()">
          <span class="icon">🖨</span>
          <span>Imprimir / salvar PDF</span>
        </button>
      </div>

      <h1>Lista | IR não entregue até a presente data</h1>
      <h2>${year}</h2>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Posto/Grad</th>
            <th>RE</th>
            <th>Nome completo</th>
            <th>OPM Atual</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="5">Nenhum registro.</td></tr>'}
        </tbody>
      </table>
    </body>
    </html>
  `;

  const w = window.open("", "_blank");
  if (!w) {
    alert("O navegador bloqueou a nova aba.\n\nLibere pop-ups para este site para usar a impressão de IR.");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  try { w.focus(); } catch (_) { }
}

// ========================= FIM DO BLOCO 4 ============================



// ======================== INÍCIO DO BLOCO 5 ============================
// ✅ exportIrListToPrint continua acessível
window.exportIrListToPrint = window.exportIrListToPrint || exportIrListToPrint;

// BLOCO DO RELATÓRIO PERSONALIZADO (TABELA PDF)
// === Exportação personalizada em PDF (tabela sintética) ===
(function armCustomReportExport() {
  if (window.__ATS_REPORTPDF_ARMED__) return;
  window.__ATS_REPORTPDF_ARMED__ = true;

  const btn = document.getElementById("btnReportPdf");
  if (!btn) return;

  let modal, fieldListEl, confirmBtn, cancelBtn, closeBtn;
  let currentList = [];

  // Sempre pega a mesma lista usada pelo IR (já filtrada/ordenada)
  function getRenderedList() {
    // ✅ prioridade: lista global "bridge" (se existir)
    const src =
      (Array.isArray(window.lastRenderedList) && window.lastRenderedList) ||
      (Array.isArray(window.atsLastRenderedList) && window.atsLastRenderedList) ||
      // ✅ fallback: variável local, se existir no escopo
      ((typeof lastRenderedList !== "undefined" && Array.isArray(lastRenderedList)) ? lastRenderedList : []);

    return Array.isArray(src) ? src.slice() : [];
  }

  function ensureModalRefs() {
    modal = document.getElementById("reportModal");
    fieldListEl = modal?.querySelector("[data-report-fields]") || null;
    confirmBtn = modal?.querySelector("[data-report-confirm]") || null;
    cancelBtn = modal?.querySelector("[data-report-cancel]") || null;
    closeBtn = modal?.querySelector("[data-report-close]") || null;
    return !!modal;
  }

  // Definição dos campos possíveis
  const REPORT_FIELDS = [
    {
      id: "opmAtual",
      label: "OPM atual",
      group: "identificacao",
      getValue: (f) => (f.rpt || f.opmAtual || "").trim(),
    },
    {
      id: "postoGrad",
      label: "Posto/Grad",
      group: "identificacao",
      always: true,
      getValue: (f) => (f.posto || f.graduacao || f["graduação"] || "").trim(),
    },
    {
      id: "re",
      label: "RE",
      group: "identificacao",
      always: true,
      getValue: (f) => (f.re || "").trim(),
    },
    {
      id: "nomeCompleto",
      label: "Nome completo",
      group: "identificacao",
      always: true,
      getValue: (f) => {
        const full = (
          f.nomeCompleto ||
          f.nome_completo ||
          f.nomeCivil ||
          f.nome ||
          ""
        ).trim();

        const guerra = (f.nomeGuerra || f.nome_guerra || "").trim();
        if (!guerra) return full;

        const regex = new RegExp(`\\b${guerra}\\b`, "i");
        if (regex.test(full)) {
          return full.replace(regex, (match) => `<strong>${match}</strong>`);
        }
        return `<strong>${guerra}</strong> ${full}`;
      },
    },
    {
      id: "idade",
      label: "Idade",
      group: "identificacao",
      getValue: (f) => (f.idade || "").toString().trim(),
    },

    {
      id: "logradouro",
      label: "Logradouro",
      group: "endereco",
      getValue: (f) => (f.endereco || f["endereço"] || "").trim(),
    },
    {
      id: "bairro",
      label: "Bairro",
      group: "endereco",
      getValue: (f) => (f.bairro || "").trim(),
    },
    {
      id: "cidade",
      label: "Cidade",
      group: "endereco",
      getValue: (f) => (f.cidade || "").trim(),
    },

    {
      id: "cpf",
      label: "CPF",
      group: "documentos",
      getValue: (f) => (f.cpf || "").trim(),
    },
    {
      id: "cnhCategoria",
      label: "Categoria CNH",
      group: "documentos",
      getValue: (f) => (f.categoriaCnh || f.cnhCategoria || "").trim(),
    },
    {
      id: "cnhValidade",
      label: "Validade CNH",
      group: "documentos",
      getValue: (f) => {
        const raw = (f.cnhValidade || "").trim();
        if (!raw) return "";
        const parts = raw.split("-");
        if (parts.length < 2) return raw;
        const [yyyy, mm] = parts;
        return `${mm}/${yyyy}`;
      },
    },

    {
      id: "armaPm",
      label: "Arma PMESP",
      group: "material",
      getValue: (f) => (f.armaPMESP || "").trim(),
    },
    {
      id: "colete",
      label: "Colete",
      group: "material",
      getValue: (f) => (f.colete || "").trim(),
    },
    {
      id: "algema",
      label: "Algema",
      group: "material",
      getValue: (f) => (f.algema || "").trim(),
    },
    {
      id: "armaParticular",
      label: "Arma particular",
      group: "material",
      getValue: (f) => {
        const tipo = f.arma1Tipo || "";
        const calibre = f.arma1Calibre || "";
        const marca = f.arma1Marca || "";
        const numero = f.arma1Numero || "";
        const craf = f.arma1Craf || "";
        const parts = [];
        if (tipo) parts.push(tipo);
        if (calibre) parts.push(calibre);
        if (marca) parts.push(marca);
        if (numero) parts.push(`Nº ${numero}`);
        if (craf) parts.push(`CRAF ${craf}`);
        return parts.join(" ");
      },
    },

    {
      id: "veiculoResumo",
      label: "Veículo",
      group: "veiculos",
      getValue: (f) => {
        const marca = f.veic1Marca || f.veicMarca || "";
        const modelo = f.veic1Modelo || f.veicModelo || "";
        const cor = f.veic1Cor || f.veicCor || "";
        const ano = f.veic1Ano || f.veicAno || "";
        const placa = f.veic1Placa || f.veicPlaca || "";

        const parts = [];
        if (marca) parts.push(marca);
        if (modelo) parts.push(modelo);
        if (cor) parts.push(cor);
        if (ano) parts.push(ano);

        const base = parts.join(" ");
        if (placa) return base ? `${base} - ${placa}` : placa;
        return base || "";
      },
    },
    {
      id: "cartaoEstacionamento",
      label: "Cartão Nº",
      group: "veiculos",
      getValue: (f) => {
        const n1 = (f.veicCartaoNum || "").toString().trim();
        const n2 = (f.veic1CartaoNum || "").toString().trim();
        return n1 || n2;
      },
    },

    {
      id: "temIrAnoVigente",
      label: "IR ano vigente?",
      group: "ir",
      getValue: (f) => {
        // ✅ sempre usa window., evita ReferenceError
        if (typeof window.hasIrForCurrentYear === "function") {
          return window.hasIrForCurrentYear(f) ? "Sim" : "Não";
        }
        return "";
      },
    },

    {
      id: "irLivro",
      label: "Lista para Livro",
      group: "ir",
      getValue: () => "",
    },
  ];

  const REPORT_GROUPS = [
    { id: "identificacao", label: "Identificação" },
    { id: "endereco", label: "Endereços" },
    { id: "documentos", label: "Documentos" },
    { id: "material", label: "Material bélico" },
    { id: "veiculos", label: "Veículos" },
    { id: "ir", label: "IR" },
  ];

  const REPORT_GROUP_ICONS = {
    identificacao: "fa-solid fa-id-card-clip",
    endereco: "fa-solid fa-location-dot",
    documentos: "fa-solid fa-file-lines",
    material: "fa-solid fa-shield-halved",
    veiculos: "fa-solid fa-car-side",
    ir: "fa-solid fa-hand-holding-dollar",
  };

  function openReportModal() {
    const list = getRenderedList();
    if (!list.length) {
      alert("Não há registros na lista atual para exportar.");
      return;
    }

    if (!ensureModalRefs()) {
      alert("O modal de relatório (id='reportModal') não foi encontrado no HTML.");
      return;
    }

    currentList = list;

    if (fieldListEl) {
      fieldListEl.innerHTML = REPORT_GROUPS.map((group) => {
        const itens = REPORT_FIELDS.filter((f) => f.group === group.id);
        if (!itens.length) return "";

        const lis = itens
          .map((field) => {
            const checked = field.always ? "checked" : "";
            const disabled = field.always ? "disabled" : "";
            return (
              '<label class="report-field">' +
              '<input type="checkbox" value="' +
              field.id +
              '" ' +
              checked +
              " " +
              disabled +
              " />" +
              "<span>" +
              field.label +
              "</span>" +
              "</label>"
            );
          })
          .join("");

        const iconClass = REPORT_GROUP_ICONS[group.id] || "fa-solid fa-table-columns";

        return (
          '<div class="report-group">' +
          '<div class="report-group-title">' +
          '<span class="report-group-icon"><i class="' +
          iconClass +
          '"></i></span>' +
          '<span class="report-group-label">' +
          group.label +
          "</span>" +
          "</div>" +
          '<div class="report-group-body">' +
          lis +
          "</div>" +
          "</div>"
        );
      }).join("");
    }

    modal.removeAttribute("hidden");
    if (typeof window.openModal === "function") window.openModal("reportModal");
    else {
      modal.classList.add("show");
      modal.setAttribute("aria-hidden", "false");
    }
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    modal.setAttribute("hidden", "hidden");
    currentList = [];
  }

  function collectSelectedFieldIds() {
    if (!fieldListEl) return [];
    const boxes = fieldListEl.querySelectorAll('input[type="checkbox"]');
    const ids = [];
    boxes.forEach((box) => { if (box.checked) ids.push(box.value); });
    return ids;
  }

  // ✅ exportTable agora fica DENTRO do BLOCO 5 (não depende do BLOCO 6)
  function exportTable(list, fieldIds) {
    if (!list || !list.length) {
      alert("Não há registros na lista atual para exportar.");
      return;
    }

    const map = {};
    REPORT_FIELDS.forEach((f) => (map[f.id] = f));
    const cols = (Array.isArray(fieldIds) ? fieldIds : []).map((id) => map[id]).filter(Boolean);

    const expandedCols = [];
    cols.forEach((c) => {
      if (c.id === "irLivro") {
        expandedCols.push(
          { id: "irLivroData", label: "Data que entregou", group: "ir", getValue: () => "" },
          { id: "irLivroAssinatura", label: "Assinatura de Entrega", group: "ir", getValue: () => "" },
          { id: "irLivroRecebedor", label: "Assinatura do recebedor", group: "ir", getValue: () => "" }
        );
      } else {
        expandedCols.push(c);
      }
    });

    if (!expandedCols.length) {
      alert("Selecione pelo menos um campo para o relatório.");
      return;
    }

    const year =
      (typeof window.getCurrentIrYear === "function")
        ? window.getCurrentIrYear()
        : new Date().getFullYear();

    const headerCells = expandedCols
      .map(
        (c, idx) =>
          '<th data-col-index="' +
          (idx + 1) +
          '" class="sortable-header">' +
          c.label +
          '<span class="sort-indicator"></span>' +
          "</th>"
      )
      .join("");

    const bodyRows = (Array.isArray(list) ? list : [])
      .map((f, idx) => {
        const cells = expandedCols
          .map((c) => {
            let v = "";
            try { v = c.getValue(f); } catch { v = ""; }
            if (v === null || v === undefined) v = "";
            v = String(v);
            return "<td>" + v + "</td>";
          })
          .join("");

        return "<tr>" + "<td>" + (idx + 1) + "</td>" + cells + "</tr>";
      })
      .join("");

    const html =
      "<!DOCTYPE html>" +
      '<html lang="pt-BR">' +
      "<head>" +
      '<meta charset="utf-8" />' +
      "<title>Relatório " + year + "</title>" +
      '<meta name="viewport" content="width=device-width, initial-scale=1" />' +
      "<style>" +
      "@page{ size:A4; margin:4mm; }" +
      "*{ box-sizing:border-box; }" +
      "body{ margin:4mm; font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; color:#111827; background:#f9fafb; }" +
      ".toolbar{ position:sticky; top:0; display:flex; justify-content:flex-end; gap:8px; padding:8px 0 12px; margin-bottom:16px; background:#f9fafb; border-bottom:1px solid #e5e7eb; z-index:10; }" +
      ".toolbar button{ display:inline-flex; align-items:center; gap:6px; padding:6px 14px; font-size:13px; font-weight:500; border-radius:9999px; border:1px solid #111827; background:#111827; color:#fff; cursor:pointer; }" +
      ".toolbar button:hover{ background:#0f172a; }" +
      "h1{ font-size:20px; margin:0 0 4px; text-align:center; }" +
      "h2{ font-size:13px; margin:0 0 16px; font-weight:400; color:#4b5563; text-align:center; }" +
      "table{ border-collapse:collapse; width:auto; max-width:100%; margin:0 auto; background:#fff; border-radius:8px; overflow:hidden; box-shadow:0 1px 3px rgba(15,23,42,0.08); }" +
      "th,td{ border:1px solid #e5e7eb; padding:4px 6px; text-align:left; font-size:12px; white-space:nowrap; }" +
      "th{ background:#f3f4f6; }" +
      "tbody tr:nth-child(even){ background:#f9fafb; }" +
      "@media print{ body{ margin:8mm; background:#fff; } .toolbar{ display:none; } table{ box-shadow:none; } }" +
      "</style>" +
      "</head>" +
      "<body>" +
      '<div class="toolbar">' +
      '<button type="button" onclick="window.print()">' +
      '<span class="icon">🖨</span>' +
      "<span>Imprimir / salvar PDF</span>" +
      "</button>" +
      "</div>" +
      "<h1>Relatório</h1>" +
      "<h2>Lista</h2>" +
      '<table id="report-table">' +
      "<thead><tr><th>#</th>" +
      headerCells +
      "</tr></thead>" +
      "<tbody>" +
      (bodyRows ||
        '<tr><td colspan="' +
        (expandedCols.length + 1) +
        '">Nenhum registro.</td></tr>') +
      "</tbody></table>" +
      "<script>" +
      "(function(){" +
      "var table=document.getElementById('report-table');" +
      "if(!table)return;" +
      "var style=document.createElement('style');" +
      "style.textContent=" +
      "'th.sortable-header{position:relative;padding-right:14px;}'+" +
      "'th.sortable-header .sort-indicator{display:inline-block;width:8px;margin-left:4px;font-size:10px;opacity:.35;}'+" +
      "'th.sortable-header.sort-asc .sort-indicator::before{content:\\\"▲\\\";}'+" +
      "'th.sortable-header.sort-desc .sort-indicator::before{content:\\\"▼\\\";}';" +
      "document.head.appendChild(style);" +
      "var tbody=table.querySelector('tbody');" +
      "var headers=Array.prototype.slice.call(table.querySelectorAll('th[data-col-index]'));" +
      "headers.forEach(function(th){" +
      "th.style.cursor='pointer';" +
      "var asc=true;" +
      "th.addEventListener('click',function(){" +
      "var colIndex=parseInt(th.getAttribute('data-col-index'),10);" +
      "var rows=Array.prototype.slice.call(tbody.querySelectorAll('tr'));" +
      "rows.sort(function(a,b){" +
      "var aText=a.children[colIndex].textContent.trim().toLowerCase();" +
      "var bText=b.children[colIndex].textContent.trim().toLowerCase();" +
      "if(aText<bText)return asc?-1:1;" +
      "if(aText>bText)return asc?1:-1;" +
      "return 0;" +
      "});" +
      "rows.forEach(function(r){tbody.appendChild(r);});" +
      "headers.forEach(function(h){h.classList.remove('sort-asc','sort-desc');});" +
      "th.classList.add(asc ? 'sort-asc' : 'sort-desc');" +
      "asc=!asc;" +
      "});" +
      "});" +
      "})();" +
      "<\/script>" +
      "</body></html>";

    const w = window.open("", "_blank");
    if (!w) {
      alert("O navegador bloqueou a nova aba. Libere pop-ups para usar a impressão.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  } // ✅ FIM exportTable

  // ✅ arma click uma vez (evita duplicar listeners)
  if (!btn.__armed) {
    btn.addEventListener("click", openReportModal);
    btn.__armed = true;
  }

  // ✅ arma botões do modal uma vez (quando existir)
  const armModalButtons = () => {
    if (!ensureModalRefs()) return;

    if (confirmBtn && !confirmBtn.__armed) {
      confirmBtn.addEventListener("click", () => {
        const ids = collectSelectedFieldIds();

        // ✅ se não selecionar nada, mantém sempre os obrigatórios
        const hasAny = Array.isArray(ids) && ids.length > 0;
        if (!hasAny) {
          // pega os "always"
          const alwaysIds = REPORT_FIELDS.filter((f) => f.always).map((f) => f.id);
          if (alwaysIds.length) ids.push(...alwaysIds);
        }

        // ✅ tira um snapshot ANTES de fechar (porque closeModal zera currentList)
        const snap = Array.isArray(currentList) ? currentList.slice() : [];
        closeModal();
        exportTable(snap, ids);

      });
      confirmBtn.__armed = true;
    }

    const closer = () => closeModal();

    if (cancelBtn && !cancelBtn.__armed) {
      cancelBtn.addEventListener("click", closer);
      cancelBtn.__armed = true;
    }
    if (closeBtn && !closeBtn.__armed) {
      closeBtn.addEventListener("click", closer);
      closeBtn.__armed = true;
    }

    // fecha ao clicar no backdrop (se existir)
    if (modal && !modal.__armedBackdrop) {
      modal.addEventListener("click", (ev) => { if (ev.target === modal) closeModal(); });
      modal.__armedBackdrop = true;
    }
  };

  // tenta armar já; se o modal só aparece depois, arma no primeiro clique também
  armModalButtons();
  btn.addEventListener("click", armModalButtons, { once: true });

  // expõe se quiser chamar manualmente
  window.openReportModal = window.openReportModal || openReportModal;
  window.exportTable = window.exportTable || exportTable;
})();

// ========================================== FIM DO BLOCO 5 ==================================================


// ======================================== INÍCIO DO BLOCO 6 =================================================
// ✅ BLOCO 6 era duplicado e quebrava (REPORT_FIELDS fora do escopo + lastRenderedList sem fallback).
// ✅ Agora ele fica "desarmado" e não interfere no BLOCO 5.

(function armCustomReportExport() {
  // se o BLOCO 5 já armou, este BLOCO 6 deve ficar inerte
  if (window.__ATS_REPORTPDF_ARMED__) return;
  return;
})();

// === Topbar: ativação visual + filtro (delegação) ===
(function armTopbar() {
  const bar = document.querySelector(".topbar");
  if (!bar) return;

  if (bar.__armedTopbar) return;
  bar.__armedTopbar = true;

  bar.addEventListener("click", (e) => {
    const btn = e.target.closest(".topbar [data-role='status']");
    if (!btn) return;

    document
      .querySelectorAll(".topbar [data-role='status']")
      .forEach((b) => b.classList.remove("is-active", "active"));

    btn.classList.add("is-active", "active");

    const key = btn.dataset.key || btn.getAttribute("data-status") || "all";

    // ✅ State Manager: muda filtro + limpa seleção (volta tela vazia)
    if (window.ATS && typeof window.ATS.setState === "function") {
      window.ATS.setState(
        { activeStatus: key, selectedRe: "" },
        { src: "topbar:status" }
      );

      // ✅ garante compatibilidade com render/filtros que leem window.activeStatus
      window.activeStatus = key;

    } else {
      // fallback (caso state manager não exista por algum motivo)
      activeStatus = key;
      window.activeStatus = activeStatus;

      try {
        // limpa seleção para manter UX igual
        document.querySelectorAll("#list .selected, #list .is-selected, #list .active")
          .forEach((el) => el.classList.remove("selected", "is-selected", "active"));
        document.getElementById("details").innerHTML =
          '<div class="empty">Selecione um funcionário na lista.</div>';
        window.setSelectedRe?.("");
      } catch { }

      if (typeof rerenderMainList === "function") rerenderMainList();
      else if (typeof render === "function") render();
    }
  });

  // === OPM Atual → habilita Transferido/RPT + Data da Transferência ===
  (function armTransferFields() {
    const opmSel =
      document.getElementById("status") ||
      document.getElementById("opmAtual") ||
      document.getElementById("opm");

    const trfInfo = document.getElementById("trfInfo");
    const trfData = document.getElementById("trfData");
    if (!opmSel || !trfInfo || !trfData) return;

    if (opmSel.__armedTransfer) return;
    opmSel.__armedTransfer = true;

    const asKey = (val) =>
      String(val || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

    const isTransferido = (val) => {
      const v = asKey(val);
      return v === "transferido" || v === "transferidos";
    };
    const isRPT = (val) => asKey(val) === "rpt";

    const apply = () => {
      const val = opmSel.value;
      if (isTransferido(val)) {
        trfInfo.disabled = false;
        trfData.disabled = false;
        trfInfo.required = true;
        trfData.required = true;
      } else if (isRPT(val)) {
        trfInfo.disabled = false;
        trfData.disabled = false;
        trfInfo.required = false;
        trfData.required = false;
      } else {
        trfInfo.disabled = true;
        trfData.disabled = true;
        trfInfo.required = false;
        trfData.required = false;
        trfInfo.value = "";
        trfData.value = "";
      }
    };

    opmSel.addEventListener("change", apply);
    apply();
  })();

  // boot visual do filtro ativo ao carregar
  const curKey =
    (window.ATS && window.ATS.state && window.ATS.state.activeStatus) ||
    window.activeStatus ||
    activeStatus ||
    "all";

  const boot =
    document.querySelector(".topbar .tab.is-active, .topbar .chip.is-active") ||
    document.querySelector(`.topbar [data-key="${curKey}"]`) ||
    document.querySelector(`.topbar [data-status="${curKey}"]`) ||
    document.querySelector(".topbar .tab, .topbar .chip");

  if (boot) {
    document
      .querySelectorAll(".topbar .tab, .topbar .chip")
      .forEach((b) => b.classList.remove("is-active", "active"));
    boot.classList.add("is-active", "active");
  }
})(); // ======= FIM DO BLOCO 6 =============



const search = document.getElementById("search");
const registerForm = document.getElementById("register-form");


// ===================== BUSCA GLOBAL (arma 1x) =====================
(function armGlobalSearchOnce() {
  const search = document.getElementById("search");
  if (!search || search.__armedSearch) return;
  search.__armedSearch = true;

  // --- botão limpar ---
  const wrap = search.closest(".search-wrap") || null;
  const btnClear = document.getElementById("btnSearchClear");

  function syncClearUi() {
    try {
      const has = !!String(search.value || "").trim();
      if (wrap) wrap.classList.toggle("has-text", has);
      if (btnClear) btnClear.style.display = has ? "" : "none"; // fallback se wrap não existir
    } catch { }
  }

  if (btnClear) {
    btnClear.addEventListener("click", () => {
      search.value = "";
      syncClearUi();
      search.focus();
      // dispara o mesmo fluxo do input (debounce/ATS)
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  // ✅ debounce simples
  function debounce(fn, delay = 220) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  let lastVal = "";

  const apply = () => {
    const val = String(search.value || "");
    const prev = lastVal;

    // sempre sincroniza UI (mesmo se não mudou)
    syncClearUi();

    // não mudou? não faz nada além de sync
    if (val === prev) return;

    lastVal = val;

    const nowHasText = !!val.trim();
    const prevHasText = !!String(prev || "").trim();

    // ✅ Só limpa ao COMEÇAR uma busca (antes vazio, agora com texto)
    // e também quando TROCAR de busca (já tinha texto e mudou)
    const startedOrChangedSearch = nowHasText && (!prevHasText || val !== prev);

    if (startedOrChangedSearch) {
      try { window.setSelectedRe?.(""); } catch { }
      try { window.ATS?.setState?.({ selectedRe: "" }, { src: "search:clear-selection" }); } catch { }

      try {
        document.querySelectorAll("#list .selected").forEach(el => el.classList.remove("selected"));
      } catch { }

      try {
        const details = document.getElementById("details");
        if (details) details.innerHTML = '<div class="empty">Digite para buscar e selecione um funcionário.</div>';
      } catch { }
    }

    // 1) state central (ATS) + compat
    try {
      if (window.ATS && typeof window.ATS.setState === "function") {
        window.ATS.setState({ searchText: val }, { src: "search:input" });
      } else if (typeof window.ATS?.state === "object") {
        window.ATS.state.searchText = val;
      }
    } catch { }

    try { window.searchText = val; } catch { }
    try { if (typeof searchText !== "undefined") searchText = val; } catch { }
  };

  const applyDebounced = debounce(apply, 220);

  search.addEventListener("input", applyDebounced);
  search.addEventListener("change", applyDebounced);


  // --- limpar com tecla ESC (padrão de app) ---
  search.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!String(search.value || "").trim()) return; // já vazio? não faz nada

      e.preventDefault();
      search.value = "";
      syncClearUi();

      // dispara fluxo normal
      search.dispatchEvent(new Event("input", { bubbles: true }));

      // mantém foco no campo
      requestAnimationFrame(() => search.focus());
    }
  });


  // estado inicial do botão X
  syncClearUi();

  // aplica 1 vez (estado inicial)
  applyDebounced();
})();





document.addEventListener(
  "submit",
  (e) => {
    try {
      const estac = (document.getElementById("veicCartaoEstac")?.value || "").toLowerCase();
      const val = document.getElementById("veicCartaoVal")?.value || "";
      if (estac === "sim" && !val) {
        if (!confirm("Você marcou 'Cartão de estacionamento = Sim', mas não informou a validade.\nDeseja salvar mesmo assim?")) {
          document.getElementById("veicCartaoVal")?.focus();
          e.preventDefault();
          const res = Array.isArray(window.__ATS_PESQ_TARGET?.resultadoVeiculo)
            ? window.__ATS_PESQ_TARGET.resultadoVeiculo
            : [];

          if (!res.length) {
            alert("Em pesquisa de Veículo, selecione ao menos um Resultado (use o +).");
            return;
          }

          return;
        }
      }
    } catch { }

    try {
      const form = e.target.closest("form") || e.target;
      let hid = document.getElementById("hidVeicAutorizadoPor");
      if (!hid) {
        hid = document.createElement("input");
        hid.type = "hidden";
        hid.id = "hidVeicAutorizadoPor";
        hid.name = "veicAutorizadoPor";
        form.appendChild(hid);
      }
      hid.value = document.getElementById("cartaoAutorizadoPor")?.value?.trim() || "";
    } catch { }

    const form = e.target;
    if (form && form.id === "infoAuthForm") {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }
  },
  true
);

// ======================================== FIM DO BLOCO 6 ========================================



document.addEventListener(
  "submit",
  (e) => {
    try {
      const estac = (document.getElementById("veicCartaoEstac")?.value || "").toLowerCase();
      const val = document.getElementById("veicCartaoVal")?.value || "";
      if (estac === "sim" && !val) {
        if (!confirm("Você marcou 'Cartão de estacionamento = Sim', mas não informou a validade.\nDeseja salvar mesmo assim?")) {
          document.getElementById("veicCartaoVal")?.focus();
          e.preventDefault();
          const res = Array.isArray(window.__ATS_PESQ_TARGET?.resultadoVeiculo)
            ? window.__ATS_PESQ_TARGET.resultadoVeiculo
            : [];

          if (!res.length) {
            alert("Em pesquisa de Veículo, selecione ao menos um Resultado (use o +).");
            return;
          }

          return;
        }
      }
    } catch { }

    try {
      const form = e.target.closest("form") || e.target;
      let hid = document.getElementById("hidVeicAutorizadoPor");
      if (!hid) {
        hid = document.createElement("input");
        hid.type = "hidden";
        hid.id = "hidVeicAutorizadoPor";
        hid.name = "veicAutorizadoPor";
        form.appendChild(hid);
      }
      hid.value = document.getElementById("cartaoAutorizadoPor")?.value?.trim() || "";
    } catch { }

    const form = e.target;
    if (form && form.id === "infoAuthForm") {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }
  },
  true
);

// ======================================== FIM DO BLOCO 6 ========================================


// ============================================ BLOCO 7 ===========================================
//  [SEÇÃO] ESTADO (variáveis de sessão)
//   • all: todos os registros carregados da API
//   • searchText: texto do campo de busca
//   • selectedRe: RE do item selecionado na lista
// ====================================================================

// ✅ mantém um único estado local (fonte da verdade do arquivo)
let all = Array.isArray(window.all) ? window.all : [];
let searchText = "";
let selectedRe = typeof window.getSelectedRe === "function" ? window.getSelectedRe() : null;

// ✅ expõe getters/setters (sem redefinir window.all via defineProperty)
window.__ATS_STATE__ = window.__ATS_STATE__ || {};
window.__ATS_STATE__.getAll = () => all;
window.__ATS_STATE__.setAll = (v) => {
  all = Array.isArray(v) ? v : [];

  // ✅ mantém sincronizado com o watcher de window.all (se existir)
  try {
    window.all = all;
  } catch { }
};

// ✅ helper p/ compat: se algum trecho usa `window.all` como array, garante que aponta p/ `all`
try {
  window.all = all;
} catch { }

// ================== STATE MACHINE SIMPLES ==================
const FORM_STATE = {
  IDLE: "IDLE",
  NEW: "NEW",
  VIEW: "VIEW",
  EDIT: "EDIT",
};

let formState = FORM_STATE.IDLE;

function setFormState(state) {
  formState = state;
  console.log("🧭 FORM STATE →", state);
}

// 🔓 TORNA VISÍVEL GLOBALMENTE
window.FORM_STATE = FORM_STATE;
window.setFormState = setFormState;

console.log("🔥 ESTADO JS EXECUTANDO AQUI");
// ================== FIM STATE MACHINE ==================

const btnEdit = document.getElementById("btnEdit");
const btnDelete = document.getElementById("btnDelete");

const addMemberBtn = document.getElementById("add-member-btn");
const addMemberModal = document.getElementById("add-member-modal");
const modalCloseBtn = addMemberModal
  ? addMemberModal.querySelector(".modal-close")
  : null;

const fotoInput = document.getElementById("foto");

// ❌ REMOVIDO DE PROPÓSITO:
// Object.defineProperty(window,'all',...) aqui
// (isso causava "Cannot redefine property: all" quando outro watcher já existia)

// ===================== FOTO: compressão + preview =====================
// ⚠️ Observação: aqui eu mantenho sua lógica original (400x400), mas deixo mais segura.
// Se quiser “corte automático” com detectFace, dá pra integrar depois.
if (fotoInput && !fotoInput.__armedCompress) {
  fotoInput.addEventListener("change", function () {
    const file = this.files && this.files[0];
    if (!file || !String(file.type || "").startsWith("image/")) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        canvas.width = 400;
        canvas.height = 400;

        // desenha “quadrado” (mesma ideia do seu código)
        ctx.drawImage(img, 0, 0, 400, 400);

        // preview imediato
        const preview = document.querySelector(".profile-pic-preview");
        if (preview) {
          try {
            preview.style.backgroundImage = `url(${canvas.toDataURL("image/jpeg", 0.85)})`;
          } catch { }
        }

        // salva comprimido no input
        canvas.toBlob(
          (blob) => {
            if (!blob) return;
            try {
              const compressedFile = new File([blob], "perfil.jpg", { type: "image/jpeg" });
              const dt = new DataTransfer();
              dt.items.add(compressedFile);
              fotoInput.files = dt.files;
            } catch (err) {
              console.warn("[ATS] Não foi possível substituir o arquivo no input:", err);
            }
          },
          "image/jpeg",
          0.75
        );
      };
      img.src = e.target && e.target.result ? e.target.result : "";
    };
    reader.readAsDataURL(file);
  });

  fotoInput.__armedCompress = true;
}

// Detecta rosto simples (mantido; não é usado no fluxo acima, mas deixo disponível)
function detectFace(canvas) {
  const ctx = canvas.getContext("2d");
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  let bestScore = 0;
  let bestRect = null;

  // Scan em blocos 100x100
  for (let y = 50; y < canvas.height - 150; y += 20) {
    for (let x = 50; x < canvas.width - 150; x += 20) {
      let score = 0;

      // Verifica 25 pontos no bloco
      for (let dy = 0; dy < 100; dy += 25) {
        for (let dx = 0; dx < 100; dx += 25) {
          const i = ((y + dy) * canvas.width + (x + dx)) * 4;
          const r = data[i],
            g = data[i + 1],
            b = data[i + 2];

          // Cor pele + contraste rosto
          if (
            r > 80 &&
            r < 200 &&
            g > 60 &&
            b > 50 &&
            Math.abs(r - g) < 60 &&
            Math.abs(g - b) < 60
          ) {
            score++;
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestRect = { x, y };
      }
    }
  }

  return bestScore > 8 ? bestRect : null;
}

const fotoPreview = document.querySelector(".profile-pic-preview");

// helper de texto “safe”
const v = (txt, def = "-") => (txt && txt !== "" ? txt : def);

// Normaliza os 3 campos para usar .label/.value igual aos demais
function normalizeProfileFields(root = document) {
  const WANT = [
    { text: "OPM Atual", id: "detOpmAtual" },
    { text: "Transferido/RPT", id: "detTransferidoRpt" },
    { text: "Data da transferência", id: "detDataTransferencia" },
  ];

  // helper para comparar texto ignorando acentos/caso
  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  WANT.forEach(({ text, id }) => {
    // 1) tenta pelo ID do valor
    const valEl = root.querySelector("#" + id);
    if (valEl) {
      valEl.classList.add("value");
      const prev = valEl.previousElementSibling;
      if (prev) prev.classList.add("label");
    }

    // 2) fallback: acha um <strong> cujo texto “bate” e marca como label,
    //    marcando o próximo elemento como value
    const candidates = root.querySelectorAll(
      ".pf-col strong, .pf-col .label, .pf-col > span, .pf-col > div"
    );
    Array.from(candidates).forEach((el) => {
      if (norm(el.textContent) === norm(text)) {
        el.classList.add("label");
        if (el.tagName === "STRONG") {
          const next = el.nextElementSibling;
          if (next) next.classList.add("value");
        }
      }
    });
  });
}

// ======= FIM DO BLOCO 7 =============




// =============================== BLOCO 8 Helpers comuns ==================================

// === Reabrir os detalhes imediatamente após salvar (GET direto do servidor) === 08/10/2025
function reopenDetailsAfterSave(newRe, oldRe) {
  const onlyDigitsLocal = (s) => String(s || "").replace(/\D/g, "");
  const reToOpen = onlyDigitsLocal(newRe) || onlyDigitsLocal(oldRe);
  if (!reToOpen) return;

  (async () => {
    let opened = false;
    try {
      const resp = await fetch(`${window.API || API}/${encodeURIComponent(reToOpen)}`);
      if (resp.ok) {
        const fx = await resp.json();
        if (fx && typeof openDetails === "function") {
          openDetails(fx);
          opened = true;
        }
      }
    } catch { }

    if (!opened) {
      try { if (typeof loadList === "function") await loadList(); } catch { }
      setTimeout(() => {
        try {
          const arr =
            Array.isArray(window.all) ? window.all :
              (window.__ATS_STATE__?.getAll ? window.__ATS_STATE__.getAll() : []);
          const fx = arr.find((x) => onlyDigitsLocal(x?.re) === reToOpen);
          if (fx && typeof openDetails === "function") openDetails(fx);
        } catch { }
      }, 50);
    }
  })();
}

// Liga/desliga o campo de validade conforme "Cartão de estacionamento" - 06OUT25
function veicSyncCartaoValField() {
  const sel = document.getElementById("veicCartaoEstac");
  const dt = document.getElementById("veicCartaoVal");
  if (!sel || !dt) return;

  const on = String(sel.value || "").toLowerCase() === "sim";

  // 🔥 NÃO usar disabled (senão não salva no FormData)
  dt.disabled = false;
  dt.readOnly = !on;

  dt.removeAttribute("required");

  if (!on) dt.value = "";
}



// Ajuste aqui os campos que significam "tem informações confidenciais".
function hasSecretInfo(f) {
  const re = (f?.re || "").toString().trim();
  if (!re) return false;

  if (typeof window.hasSecret === "function") {
    return !!window.hasSecret(re);
  }

  try {
    const raw =
      localStorage.getItem("confid:list") ||
      localStorage.getItem("secret:list") ||
      "";
    if (!raw) return false;

    let data;
    try { data = JSON.parse(raw); } catch { data = raw; }

    if (Array.isArray(data)) return data.some((x) => String(x || "").trim() === re);
    if (data && typeof data === "object") return !!data[re];

    return String(data)
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .includes(re);
  } catch {
    return false;
  }
}

// Nome normalizado a partir do backend (aceita variações)
function getNome(f) {
  return String(
    f?.nome ??
    f?.nomeCompleto ??
    f?.["nomeCompleto"] ??
    f?.["nome completo"] ??
    ""
  ).trim();
}

const onlyDigits = (s) => String(s || "").replace(/\D/g, "");
const reDigits = (s) => String(s || "").replace(/\D/g, "");

// Helpers de Láurea (1º ao 5º grau)
function getLaureaLevel(f) {
  const raw = String(f?.laurea || "").toLowerCase();
  const m = raw.match(/(\d)/);
  if (!m) return 0;
  const n = parseInt(m[1], 10);
  if (!n || n < 1 || n > 5) return 0;
  return n;
}

function buildLaureaBadgesHTML(f) {
  const level = getLaureaLevel(f);
  if (!level) return "";

  const MAP = {
    1: "/img/laureas/laurea-1.png",
    2: "/img/laureas/laurea-2.png",
    3: "/img/laureas/laurea-3.png",
    4: "/img/laureas/laurea-4.png",
    5: "/img/laureas/laurea-5.png",
  };

  const parts = [];
  for (let g = 5; g >= level; g--) {
    const src = MAP[g];
    if (!src) continue;
    parts.push(`<img src="${src}" alt="Láurea ${g}º grau" class="laurea-badge">`);
  }

  if (!parts.length) return "";
  return `<span class="laurea-badges">${parts.join("")}</span>`;
}

function parseDateParts(str) {
  if (!str) return null;
  const s = String(str).trim();
  let m = s.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})$/);
  if (m) return { yyyy: m[1], mm: m[2], dd: m[3] };
  m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
  if (m) return { dd: m[1], mm: m[2], yyyy: m[3] };
  return null;
}
function formatDateBR(str) {
  const p = parseDateParts(str);
  if (!p) return str || "-";
  const dd = p.dd.padStart(2, "0");
  const mm = p.mm.padStart(2, "0");
  return `${dd}/${mm}/${p.yyyy}`;
}

const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
function toMonthValue(str) {
  if (!str) return "";
  const s = String(str).trim();
  let m = s.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
  if (m) return `${m[1]}-${m[2]}`;
  m = s.match(/^([A-Za-zÀ-ú]+)\/(\d{4})$/);
  if (m) {
    const idx = MONTHS_PT.findIndex((nm) => nm.toLowerCase() === m[1].toLowerCase());
    if (idx >= 0) return `${m[2]}-${String(idx + 1).padStart(2, "0")}`;
  }
  return "";
}
function formatMonthPt(val) {
  if (!val) return "-";
  const ym = toMonthValue(val);
  if (!ym) return String(val);
  const [yy, mm] = ym.split("-");
  const mi = parseInt(mm, 10) - 1;
  return mi >= 0 && mi < 12 ? `${MONTHS_PT[mi]}/${yy}` : String(val);
}

function formatPcValidade(dateStr) {
  if (!dateStr) return "—";
  const s = String(dateStr).trim();

  // ISO yyyy-mm-dd (ou yyyy-mm)
  let m = s.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (!m) {
    // fallback: já vem tipo "Dez/2025"
    const mm = s.match(/^([A-Za-zÀ-ú]+)\/(\d{4})$/);
    if (mm) return `${mm[1].toUpperCase()} ${mm[2]}`;
    return s;
  }

  const y = Number(m[1]);
  const mo = Number(m[2]); // 1..12

  const meses = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
  const mon = meses[mo - 1] || "";
  return mon ? `${mon} ${y}` : String(y);
}

// ✅ Highlight seguro: destaca termos dentro do painel de detalhes (#details) sem quebrar HTML
window.atsHighlightDetails =
  window.atsHighlightDetails ||
  function atsHighlightDetails(rootEl, query) {
    try {
      if (!rootEl) return;

      const raw = String(query || "").trim();
      if (!raw) return;

      // termos (mín. 2 chars). Se for só número, exige 4+ pra não virar carnaval
      const isDigitsOnly = /^\d+$/.test(raw.replace(/\s+/g, ""));
      const minLen = isDigitsOnly ? 4 : 2;

      const terms = raw
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .filter((t) => t.length >= minLen);

      if (!terms.length) return;

      // evita destacar dentro de áreas sensíveis
      const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SELECT", "OPTION", "BUTTON"]);

      const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      // 1) regex normal: TESTE (sem g) e REPLACE (com g)
      const textPattern = "(" + terms.map(escapeRe).join("|") + ")";
      const reTextTest = new RegExp(textPattern, "i");
      const reTextReplace = new RegExp(textPattern, "ig");

      // 2) regex “mask-aware” para termos numéricos (permite . - / espaço entre dígitos)
      const numericTerms = terms.filter((t) => /^\d+$/.test(t));
      const numMaskPattern = numericTerms.length
        ? "(" +
        numericTerms
          // ✅ ESCAPA SÓ OS DÍGITOS; NÃO ESCAPA O "[\\s./-]*"
          .map((d) => String(d).split("").map(escapeRe).join("[\\s./-]*"))
          .join("|") +
        ")"
        : null;

      const reNumMaskTest = numMaskPattern ? new RegExp(numMaskPattern, "i") : null;
      const reNumMaskReplace = numMaskPattern ? new RegExp(numMaskPattern, "ig") : null;

      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const p = node.parentNode;
          if (!p) return NodeFilter.FILTER_REJECT;
          if (SKIP.has(p.nodeName)) return NodeFilter.FILTER_REJECT;
          if (p.closest && p.closest("[data-no-hl]")) return NodeFilter.FILTER_REJECT; // escape hatch
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });

      const textNodes = [];
      while (walker.nextNode()) textNodes.push(walker.currentNode);

      textNodes.forEach((node) => {
        const txt = node.nodeValue;

        const hitText = reTextTest.test(txt);
        const hitNum = reNumMaskTest ? reNumMaskTest.test(txt) : false;

        if (!hitText && !hitNum) return;

        const span = document.createElement("span");
        let out = txt;

        // 1️⃣ numérico mascarado (CPF sem máscara → destaca CPF com máscara)
        if (reNumMaskReplace) {
          out = out.replace(reNumMaskReplace, '<span class="search-hit">$1</span>');
        }

        // 2️⃣ textual normal
        out = out.replace(reTextReplace, '<span class="search-hit">$1</span>');

        span.innerHTML = out;
        node.parentNode.replaceChild(span, node);
      });
    } catch (e) {
      console.warn("[ATS] highlight details falhou:", e);
    }
  };


// ✅ agenda highlight no #details depois que o DOM estabiliza (evita ser apagado por normalizers)
// ✅ agenda highlight no #details após o DOM estabilizar (observa mutações e aplica no “silêncio”)
window.atsScheduleDetailsHighlight =
  window.atsScheduleDetailsHighlight ||
  function atsScheduleDetailsHighlight(q) {
    try {
      const det = document.getElementById("details");
      if (!det) return;

      const query = String(q || "").trim();

      // guarda a query atual no próprio elemento
      det.__hlQuery = query;

      // cancela timers anteriores
      if (det.__hlTimer) clearTimeout(det.__hlTimer);
      det.__hlTimer = null;

      // encerra observer anterior
      if (det.__hlObs) {
        try { det.__hlObs.disconnect(); } catch { }
        det.__hlObs = null;
      }

      // sempre limpa highlights atuais (pra não empilhar)
      det.querySelectorAll(".search-hit").forEach((el) => {
        const txt = document.createTextNode(el.textContent || "");
        el.parentNode.replaceChild(txt, el);
      });

      // se não há query, acabou
      if (!query || typeof window.atsHighlightDetails !== "function") return;

      // função que aplica de fato (sempre usa a query mais recente)
      const applyNow = () => {
        try {
          // limpa novamente (caso algum patch tenha mexido)
          det.querySelectorAll(".search-hit").forEach((el) => {
            const txt = document.createTextNode(el.textContent || "");
            el.parentNode.replaceChild(txt, el);
          });

          const qq = String(det.__hlQuery || "").trim();
          if (qq) window.atsHighlightDetails(det, qq);
        } catch { }
      };

      // aplica uma vez “já”
      applyNow();

      // e observa mutações por uma janela curta; aplica quando “parar de mexer”
      det.__hlObs = new MutationObserver(() => {
        if (det.__hlTimer) clearTimeout(det.__hlTimer);
        det.__hlTimer = setTimeout(() => {
          applyNow();

          // encerra observer depois de estabilizar (evita custo contínuo)
          if (det.__hlObs) {
            try { det.__hlObs.disconnect(); } catch { }
            det.__hlObs = null;
          }
          det.__hlTimer = null;
        }, 120); // 120ms costuma ser perfeito
      });

      det.__hlObs.observe(det, { childList: true, subtree: true });
    } catch (e) {
      console.warn("[ATS] schedule highlight falhou:", e);
    }
  };



const findIdxByReDigits = (re) => {
  const key = reDigits(re);
  if (!key) return -1;
  return (Array.isArray(window.all) ? window.all : all).findIndex((x) => reDigits(x.re) === key);
};



// ——— IR PRINT: utilidades ——————————————————————————————————————————————
function ir_onlyDigits(s) {
  return String(s || "").replace(/\D/g, "");
}
function ir_formatRE(s) {
  const d = ir_onlyDigits(s);
  if (!d) return "—";
  return d.replace(/^(\d{6})(\d)$/, "$1-$2");
}
function ir_formatDateBR(s) {
  try {
    return typeof formatDateBR === "function"
      ? formatDateBR(s)
      : new Date(s).toLocaleDateString("pt-BR") || "—";
  } catch {
    return s || "—";
  }
}
function ir_getSelectedRE() {
  try {
    if (typeof window.getSelectedRe === "function") return window.getSelectedRe();
    if (window.__ATS_SELECTED_RE) return window.__ATS_SELECTED_RE;
  } catch { }

  try {
    if (typeof updateProfileSecretFlag === "function") updateProfileSecretFlag();
  } catch { }

  const txt =
    document.querySelector("aside.profile-card .pf-id, aside.profile-card .profile-id")?.textContent || "";
  return ir_onlyDigits(txt);
}

function ir_getNomeAtual() {
  const fromProfile = document.querySelector(
    "aside.profile-card .name, aside.profile-card h2, .profile-name, #details h2"
  );
  if (fromProfile && fromProfile.textContent) return fromProfile.textContent.trim();

  const fromList = document.querySelector(
    "#list .item.selected .name, #list .member-item.selected .member-name, #list .selected h4, #list .selected .title"
  );
  if (fromList && fromList.textContent) return fromList.textContent.trim();

  return "";
}

// 🔧 HOTFIX: força versão robusta no escopo global (evita ficar preso na versão antiga)
window.ir_getNomeAtual = function ir_getNomeAtual() {
  // 1) Perfil (DOM) — aceita vários layouts (não depende de <aside>)
  const fromProfile = document.querySelector(
    "#details .profile-card .name, .profile-card .name, " +
    "#details .profile-card h2, .profile-card h2, " +
    "#details .profile-card h3, .profile-card h3, " +
    ".profile-name, #details h2, #details h3"
  );
  if (fromProfile && fromProfile.textContent) {
    const t = fromProfile.textContent.trim();
    if (t && t !== "—" && t !== "-") return t;
  }

  // 2) Estado do perfil selecionado
  try {
    const f = window.__ATS_CURRENT_PROFILE;
    const nome =
      String(f?.nomeCompleto || f?.nome_completo || f?.nomeCivil || f?.nome || "").trim() ||
      String(f?.nomeGuerra || f?.nome_guerra || "").trim();
    if (nome) return nome;
  } catch { }

  // 3) Fallback: lista (sidebar)
  const fromList = document.querySelector(
    "#list .item.selected .name, #list .member-item.selected .member-name, #list .selected h4, #list .selected .title"
  );
  if (fromList && fromList.textContent) {
    const t = fromList.textContent.trim();
    if (t && t !== "—" && t !== "-") return t;
  }

  // 4) Fallback: input do formulário
  const inp = document.querySelector("#nomeCompleto");
  if (inp && inp.value) {
    const t = String(inp.value).trim();
    if (t) return t;
  }

  return "";
};


function ir_getOpmAtual() {
  return (document.getElementById("detOpmAtual")?.textContent || "—").trim();
}

function ir_pegarDadosIR() {
  try {
    const reSel =
      (typeof window.getSelectedRe === "function" && window.getSelectedRe()) ||
      (typeof ir_getSelectedRE === "function" && ir_getSelectedRE()) ||
      "";
    const reKey = ir_onlyDigits(reSel);

    const arr =
      Array.isArray(window.all) ? window.all :
        (window.__ATS_STATE__?.getAll ? window.__ATS_STATE__.getAll() : []);

    if (arr && arr.length && reKey) {
      const f = arr.find((x) => ir_onlyDigits(x?.re) === reKey);
      if (f) {
        const years = [];
        Object.keys(f || {}).forEach((k) => {
          const m = k.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
          if (m) years.push(Number(m[1]));
        });
        years.sort((a, b) => b - a);
        for (const y of years) {
          const entregueEm = f[`ir${y}EntregueEm`] || "";
          const recebidoPor = f[`ir${y}RecebidoPor`] || "";
          const recibo = f[`ir${y}Recibo`] || "";
          if (entregueEm || recebidoPor || recibo) {
            return {
              exercicio: String(y),
              entregueEm,
              recebidoPor,
              recibo: ir_onlyDigits(recibo) || recibo,
            };
          }
        }
      }
    }
  } catch { }

  try {
    const yrs = typeof window.getIrYears === "function" ? window.getIrYears() : [];
    const y = yrs && yrs.length ? yrs[0] : String(new Date().getFullYear());
    const d = typeof window.readIrYear === "function" ? window.readIrYear(y) : {};
    return { exercicio: y, entregueEm: d.entregueEm || "", recebidoPor: d.recebidoPor || "", recibo: d.recibo || "" };
  } catch { }

  const card = document.getElementById("card-ir") || document.querySelector(".card.ir");
  const ent = card?.querySelector('[data-ir="entregueEm"], .ir-entregue, .row-sub')?.textContent || "";
  const recb = card?.querySelector('[data-ir="recebidoPor"]')?.textContent || "";
  const rcb = card?.querySelector('[data-ir="recibo"], .ir-recibo')?.textContent || "";
  const y = ent && /\d{4}/.test(ent) ? ent.match(/\d{4}/)[0] : String(new Date().getFullYear());
  return { exercicio: y, entregueEm: ent, recebidoPor: recb, recibo: rcb };
}

function ir_buildHTML(data) {
  const dec =
    "Decreto 41.865, de 16JUN97, que, no âmbito do Estado de São Paulo, regula a declaração de bens dos agentes públicos estaduais em geral.";
  const css = `
  <style>
    @page { size: A4; margin: 12mm; }
    html,body{ font: 12px/1.35 "Poppins", Arial, sans-serif; color:#111; }
    .sheet{ display:grid; grid-template-columns:1fr 1fr; gap:12mm; position:relative; }
    .receipt{ border:1px solid #333; border-radius:2px; }
    .header{ text-align:center; border-bottom:1px solid #333; padding:6px 10px; }
    .header b{ letter-spacing:.5px; }
    .sub{ font-size:12px; margin-top:2px; }
    .row{ display:flex; gap:6px; padding:8px 10px; border-top:1px solid #333; align-items:baseline; }
    .row:first-of-type{ border-top:1px solid #333; }
    .label{ min-width:120px; font-weight:600; }
    .value b{ font-weight:700; }
    .assin{ padding:10px; }
    .linha{ border-bottom:1px solid #333; height:18px; margin-top:12px; }
    .foot{ font-size:10px; padding:8px 10px; border-top:1px solid #333; }
    .guides:before, .guides:after{
      content:"✂"; position:fixed; left:50%; transform:translateX(-50%);
      color:#555; font-size:18px; z-index:0;
    }
    .guides:before{ top:3mm }
    .guides:after{ bottom:3mm }
    .vcut{ position:fixed; top:6mm; bottom:6mm; left:50%; width:0; border-left:2px dashed #aaa; }
    .hcut{ position:fixed; left:6mm; right:6mm; bottom:6mm; height:0; border-top:2px dashed #aaa; }
    @media print{ .noprint{ display:none!important; } }
  </style>`;
  function bloco() {
    return `
    <div class="receipt">
      <div class="header">
        <div><b>RECIBO</b></div>
        <div class="sub">DECLARAÇÃO DE BENS E VALORES</div>
        <div class="sub">Exercício: <b>${data.exercicio || "—"}</b></div>
        <div class="sub">Recibo nº: <b>${(typeof formatIrRecibo === "function" ? formatIrRecibo(data.recibo || "") : (data.recibo || "—"))}</b></div>
      </div>

      <div class="row"><div class="label">Nome:</div>
        <div class="value"><b>${data.nome}</b></div></div>
      <div class="row"><div class="label">RE:</div>
        <div class="value"><b>${ir_formatRE(data.re)}</b>  <span style="margin-left:12px">| OPM: ${data.opmAtual || "—"}</span></div></div>

      <div class="row"><div class="label">IR entregue em:</div>
        <div class="value"><b>${ir_formatDateBR(data.entregueEm)}</b></div></div>
      <div class="row"><div class="label">Recebido por:</div>
        <div class="value"><b>${data.recebidoPor || "—"}</b></div></div>

      <div class="assin">
        <div>Assinatura:</div>
        <div class="linha"></div>
      </div>

      <div class="foot">${dec}</div>
    </div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8">
  <title>Recibo IR</title>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap" rel="stylesheet">
  ${css}</head><body class="guides">
    <div class="vcut" aria-hidden="true"></div>
    <div class="hcut" aria-hidden="true"></div>
    <div class="sheet">
      ${bloco()}
      ${bloco()}
    </div>
    <div class="noprint" style="margin-top:10px;text-align:center;">
      <button onclick="window.print()">Imprimir</button>
    </div>
  </body></html>`;
}

function ir_openPrint() {
  const emp = { nome: ir_getNomeAtual(), re: ir_getSelectedRE(), opmAtual: ir_getOpmAtual() };
  const ir = ir_pegarDadosIR();
  const data = {
    nome: emp.nome || "—",
    re: emp.re || "—",
    opmAtual: emp.opmAtual || "—",
    exercicio: ir.exercicio || "",
    entregueEm: ir.entregueEm || "",
    recebidoPor: ir.recebidoPor || "",
    recibo: ir.recibo || "",
  };
  const w = window.open("", "_blank");
  if (!w) { alert("O navegador bloqueou a nova aba. Libere pop-ups para imprimir."); return; }
  w.document.open();
  w.document.write(ir_buildHTML(data));
  w.document.close();
  setTimeout(() => {
    try { w.focus(); w.print(); } catch { }
  }, 150);
}

// ======= FIM DO BLOCO 8 =============


/* ============== INÍCIO DO BLOCO 9 ============= Listas BR (Marcas/Modelos/Cores) + datalists no modal ===== */
const MARCAS_BR = [
  "Chevrolet",
  "Volkswagen",
  "Fiat",
  "Ford",
  "Toyota",
  "Hyundai",
  "Honda",
  "Renault",
  "Peugeot",
  "Citroën",
  "Jeep",
  "Nissan",
  "Mitsubishi",
  "Caoa Chery",
  "BYD",
  "GWM",
  "Kia",
  "BMW",
  "Mercedes-Benz",
  "Audi",
  "Volvo",
];
const MODELOS_BR = {
  Chevrolet: ["Onix", "Onix Plus", "Tracker", "S10", "Spin", "Cruze"],
  Volkswagen: ["Gol", "Polo", "Virtus", "T-Cross", "Saveiro", "Fox"],
  Fiat: ["Argo", "Mobi", "Uno", "Strada", "Toro", "Cronos"],
  Ford: ["Ka", "Ka Sedan", "Fiesta", "EcoSport", "Ranger"],
  Toyota: ["Corolla", "Yaris", "Hilux", "SW4"],
  Hyundai: ["HB20", "HB20S", "Creta"],
  Honda: ["Civic", "City", "HR-V", "Fit"],
  Renault: ["Kwid", "Sandero", "Logan", "Duster"],
  Peugeot: ["208", "2008"],
  Citroën: ["C3", "C4 Cactus"],
  Jeep: ["Renegade", "Compass", "Commander"],
  Nissan: ["Kicks", "Versa", "Frontier", "March"],
  Mitsubishi: ["L200 Triton", "Pajero"],
  "Caoa Chery": ["Tiggo 5X", "Tiggo 7", "Tiggo 8", "Arrizo 6"],
  BYD: ["Dolphin", "Seal", "Yuan Plus (Atto 3)"],
  GWM: ["Haval H6", "Poer (Cannon)"],
  Kia: ["Sportage", "Cerato"],
  BMW: ["320i", "X1"],
  "Mercedes-Benz": ["C 180", "GLA"],
  Audi: ["A3", "Q3"],
  Volvo: ["XC40", "XC60"],
};
const CORES_BR = [
  "Preto",
  "Branco",
  "Prata",
  "Cinza",
  "Vermelho",
  "Azul",
  "Verde",
  "Marrom",
  "Amarelo",
  "Bege",
  "Laranja",
  "Roxo",
  "Dourado",
  "Vinho",
];

function ensureDatalist(id, options) {
  let dl = document.getElementById(id);
  if (!dl) {
    dl = document.createElement("datalist");
    dl.id = id;
    document.body.appendChild(dl);
  }
  dl.innerHTML = (options || []).map((v) => `<option value="${v}"></option>`).join("");
  return dl;
}

function wireVehicleDatalists() {
  const marcaInp = document.getElementById("veicMarca");
  const modeloInp = document.getElementById("veicModelo");

  if (marcaInp && !marcaInp.__wired) {
    ensureDatalist("marcasBR", MARCAS_BR);
    marcaInp.setAttribute("list", "marcasBR");

    marcaInp.addEventListener("change", () => {
      const brand = marcaInp.value;
      const modelos = MODELOS_BR[brand] || [];
      ensureDatalist("modelosBR", modelos);
      if (modeloInp) modeloInp.setAttribute("list", "modelosBR");
    });

    marcaInp.__wired = true;
  }

  // init (mesmo sem evento change)
  if (marcaInp) {
    const initBrand = marcaInp.value;
    ensureDatalist("modelosBR", MODELOS_BR[initBrand] || []);
    if (modeloInp) modeloInp.setAttribute("list", "modelosBR");
  }

  const corSel = document.getElementById("veicCor");
  if (corSel && !corSel.__filled) {
    corSel.innerHTML =
      `<option value="">Selecione…</option>` +
      CORES_BR.map((c) => `<option value="${c}">${c}</option>`).join("");
    corSel.__filled = true;
  }
}

// ====== Busca global (indexação leve) ======
function normalizeSearch(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function indexRecord(f) {
  if (!f) return;
  const bag = [];

  for (const [k, vRaw] of Object.entries(f)) {
    if (vRaw == null || vRaw === "" || String(k).startsWith("__")) continue;
    const vStr = String(vRaw);
    bag.push(vStr);
    const d = vStr.replace(/\D/g, "");
    if (d.length >= 3) bag.push(d);
    if (/^veic\d+Lic$/.test(k) || k === "cnhValidade" || k === "validadeCnh") {
      bag.push(formatMonthPt(vStr));
    }
  }

  const veicIdx = new Set();
  Object.keys(f || {}).forEach((k) => {
    const m = k.match(/^veic(\d+)(Marca|Modelo|Cor|Ano|Placa|Lic)$/);
    if (m) veicIdx.add(Number(m[1]));
  });
  [...veicIdx].sort((a, b) => a - b).forEach((i) => {
    bag.push(
      [
        f[`veic${i}Marca`],
        f[`veic${i}Modelo`],
        f[`veic${i}Cor`],
        f[`veic${i}Ano`],
        f[`veic${i}Placa`],
        formatMonthPt(f[`veic${i}Lic`]),
      ]
        .filter(Boolean)
        .join(" ")
    );
  });

  const armaIdx = new Set();
  Object.keys(f || {}).forEach((k) => {
    const m = k.match(/^arma(\d+)(Tipo|Calibre|Marca|Numero|Craf)$/);
    if (m) armaIdx.add(Number(m[1]));
  });
  [...armaIdx].sort((a, b) => a - b).forEach((i) => {
    bag.push(
      [
        f[`arma${i}Tipo`],
        f[`arma${i}Calibre`],
        f[`arma${i}Marca`],
        f[`arma${i}Numero`],
        f[`arma${i}Craf`],
      ]
        .filter(Boolean)
        .join(" ")
    );
  });

  const pjIdx = new Set();
  Object.keys(f || {}).forEach((k) => {
    const m = k.match(/^pjmd(\d+)(Data|Proc|Num|Pun|Resumo)$/);
    if (m) pjIdx.add(Number(m[1]));
  });
  [...pjIdx].sort((a, b) => a - b).forEach((i) => {
    bag.push(
      [
        formatDateBR(f[`pjmd${i}Data`]),
        f[`pjmd${i}Proc`],
        f[`pjmd${i}Num`],
        f[`pjmd${i}Pun`],
        f[`pjmd${i}Resumo`],
      ]
        .filter(Boolean)
        .join(" ")
    );
  });

  // ===================== CPF (blindagem) =====================
  try {
    const cpfRaw =
      f.cpf || f.CPF || f.cpfNumero || f.cpf_numero || f.cpfCivil || f.cpf_civil || "";

    const cpfDigits = String(cpfRaw).replace(/\D/g, "");

    if (cpfDigits.length >= 3) {
      // pesquisa por pedaços (ex.: "319", "319934", etc.)
      bag.push(cpfDigits);

      // se for CPF completo (11 dígitos), indexa também com máscara
      if (cpfDigits.length === 11) {
        const masked =
          cpfDigits.slice(0, 3) + "." +
          cpfDigits.slice(3, 6) + "." +
          cpfDigits.slice(6, 9) + "-" +
          cpfDigits.slice(9);
        bag.push(masked);
      }
    }
  } catch { }


  f.__search = normalizeSearch(bag.join(" "));
}

function reindexAll() {
  // ✅ usa fonte de verdade, não só variável local
  const arr =
    Array.isArray(window.all) ? window.all :
      (window.__ATS_STATE__?.getAll ? window.__ATS_STATE__.getAll() : all);
  arr.forEach(indexRecord);
}

// ======================================== FIM DO BLOCO 9 ===============================================


// ====================================== INÍCIO DO BLOCO 10 =============================================

/* ===== Redes sociais (fallback completo) ===== */
(function armSocialFallbackOnce() {
  if (window.__ATS_SOCIAL_ARMED__) return;
  window.__ATS_SOCIAL_ARMED__ = true;

  if (typeof window.refreshSocialList !== "function") {
    window.refreshSocialList = function refreshSocialList() {
      const cont = document.getElementById("socialHidden");
      const ul = document.getElementById("socialList");
      if (!cont || !ul) return;

      const idxs = new Set();
      cont.querySelectorAll('input[type="hidden"]').forEach((i) => {
        const m = i.name.match(/^social(\d+)Url$/);
        if (m && i.value) idxs.add(Number(m[1]));
      });

      const items = [...idxs]
        .sort((a, b) => a - b)
        .map((i) => (cont.querySelector(`[name="social${i}Url"]`)?.value || "").trim())
        .filter(Boolean);

      ul.innerHTML = items.length
        ? items
          .map(
            (u, i) => `
              <li class="social-item" data-idx="${i + 1}">
                <span class="social-url" style="flex:1">${u}</span>
                <span class="list-actions">
                  <button type="button" class="icon-btn action-edit social-edit" title="Editar"><i class="fa fa-pen"></i></button>
                  <button type="button" class="icon-btn action-del social-del" title="Excluir"><i class="fa fa-trash"></i></button>
                </span>
              </li>
            `
          )
          .join("")
        : '<li style="opacity:.7">Nenhum link.</li>';
    };

    window.addSocialFromForm = function addSocialFromForm() {
      const input = document.getElementById("socialUrl");
      const btn = document.getElementById("btnAddSocial");
      const cont = document.getElementById("socialHidden");
      if (!input || !cont) return;

      let url = (input.value || "").trim();
      if (!url) { alert("Informe a URL."); return; }
      if (!/^https?:\/\//i.test(url)) url = "https://" + url;

      const editing = btn?.dataset?.editIndex ? Number(btn.dataset.editIndex) : null;

      const nextIdx = (() => {
        const set = new Set();
        cont.querySelectorAll('input[type="hidden"]').forEach((i) => {
          const m = i.name.match(/^social(\d+)Url$/);
          if (m) set.add(Number(m[1]));
        });
        return set.size ? Math.max(...set) + 1 : 1;
      })();

      const index = Number.isInteger(editing) ? editing : nextIdx;

      let hidden = cont.querySelector(`[name="social${index}Url"]`);
      if (!hidden) {
        hidden = document.createElement("input");
        hidden.type = "hidden";
        hidden.name = `social${index}Url`;
        hidden.id = `social${index}Url`;
        cont.appendChild(hidden);
      }
      hidden.value = url;

      input.value = "";
      if (btn) {
        delete btn.dataset.editIndex;
        btn.textContent = "Adicionar";
      }
      window.refreshSocialList?.();
    };

    // Delegação de clique da lista de redes (arma uma vez)
    const list = document.getElementById("socialList");
    if (list && !list.__armed) {
      list.addEventListener("click", (e) => {
        const li = e.target.closest("li.social-item");
        if (!li) return;

        const idx = Number(li.dataset.idx);
        const cont = document.getElementById("socialHidden");
        const input = document.getElementById("socialUrl");
        const btn = document.getElementById("btnAddSocial");

        if (e.target.closest(".social-del")) {
          cont?.querySelectorAll(`[name="social${idx}Url"]`).forEach((n) => n.remove());
          window.refreshSocialList?.();
        } else if (e.target.closest(".social-edit")) {
          const val = cont?.querySelector(`[name="social${idx}Url"]`)?.value || "";
          if (input) input.value = val;
          if (btn) {
            btn.dataset.editIndex = String(idx);
            btn.textContent = "Salvar";
          }
          input?.focus();
        }
      });
      list.__armed = true;
    }

    const addBtn = document.getElementById("btnAddSocial");
    if (addBtn && !addBtn.__armed) {
      addBtn.addEventListener("click", window.addSocialFromForm);
      addBtn.__armed = true;
    }
  }
})();

/* ====== CPF / Fones / Recibo / PJMD Nº ====== */
const CPF_PATTERN = "999.999.999-99";

function applyCpfMask(el) {
  if (!el || typeof VMasker === "undefined") return;
  VMasker(el).maskPattern(CPF_PATTERN);
}
function formatCpf(val) {
  const d = onlyDigits(val);
  return typeof VMasker !== "undefined" ? VMasker.toPattern(d, CPF_PATTERN) : val || "";
}
function cpfIsValid(cpf) {
  const s = onlyDigits(cpf);
  if (s.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(s[i], 10) * (10 - i);
  let d1 = 11 - (sum % 11);
  if (d1 >= 10) d1 = 0;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(s[i], 10) * (11 - i);
  let d2 = 11 - (sum % 11);
  if (d2 >= 10) d2 = 0;
  return d1 === parseInt(s[9], 10) && d2 === parseInt(s[10], 10);
}

function applyDigitsOnly(el, maxLen = null) {
  if (!el || el.classList.contains("no-digits-only")) return;

  if (typeof VMasker !== "undefined") {
    VMasker(el).maskNumber();
  }

  if (el.__digitsOnlyArmed) return;
  el.__digitsOnlyArmed = true;

  el.addEventListener("input", () => {
    let d = String(el.value || "").replace(/\D/g, "");
    if (maxLen != null) d = d.slice(0, maxLen);
    el.value = d;
  });
}

/* ====== Idade ====== */
function calcAge(dateStr) {
  if (!dateStr) return "";
  const birth = new Date(dateStr);
  if (isNaN(birth)) return "";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age >= 0 ? String(age) : "";
}

/* ====== Capitalização (pt-BR) ====== */
function capitalizePtBR(s) {
  if (!s) return "";
  const small = new Set(["da", "de", "do", "das", "dos", "e"]);
  return String(s)
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .map((w, i) => (small.has(w) && i !== 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

const PHONE_PATTERN = "(99) 99999-9999";
function applyPhoneMask(el) {
  if (!el || typeof VMasker === "undefined") return;
  VMasker(el).maskPattern(PHONE_PATTERN);
}


function normalizeReValue(val) {
  let s = String(val || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  const base = s.slice(0, 6).replace(/[^0-9]/g, "");
  const dv = s.slice(6).replace(/[^A-Z0-9]/g, "").slice(0, 1);

  return dv ? `${base}-${dv}` : base;
}


function isReComplete(val) {
  const s = String(val || "").trim().toUpperCase();
  return /^\d{6}-[A-Z0-9]$/.test(s);
}



function applyReMask(el) {
  if (!el) return;
  if (el.__reMaskArmed) return;
  el.__reMaskArmed = true;

  const handler = () => {
    const oldStart = el.selectionStart || 0;
    const oldLen = el.value.length;

    el.value = normalizeReValue(el.value);

    const newLen = el.value.length;
    const delta = newLen - oldLen;
    const pos = Math.max(0, oldStart + delta);

    try {
      el.setSelectionRange(pos, pos);
    } catch {}
  };

  el.addEventListener("input", handler);
  el.addEventListener("blur", handler);
  handler();
}


function formatPhone(val) {
  const digits = String(val || "").replace(/\D/g, "");
  if (typeof VMasker !== "undefined") return VMasker.toPattern(digits, PHONE_PATTERN);
  return val || "";
}

function maskIrReciboDigits(d) {
  d = String(d || "").replace(/\D/g, "").slice(0, 12);
  let out = "";
  if (d.length > 0) out += d.slice(0, 2);
  if (d.length > 2) out += "." + d.slice(2, 4);
  if (d.length > 4) out += "." + d.slice(4, 6);
  if (d.length > 6) out += "." + d.slice(6, 8);
  if (d.length > 8) out += "." + d.slice(8, 10);
  if (d.length > 10) out += "-" + d.slice(10, 12);
  return out;
}
function applyIrReciboMask(el) {
  if (!el) return;
  const handler = () => { el.value = maskIrReciboDigits(el.value); };
  el.removeEventListener?.("input", el.__irrHandler);
  el.__irrHandler = handler;
  el.addEventListener("input", handler);
  el.value = maskIrReciboDigits(el.value);
}


function formatIrRecibo(val) {
  const s = String(val || "").trim();
  if (!s) return "";

  // se não tiver dígitos, é texto (ex: "Não forneceu") → mantém como está
  const digits = s.replace(/\D/g, "");
  if (!digits) return s;

  return maskIrReciboDigits(digits);
}



function maskPjmdNum(raw) {
  const s = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  let rest = s;
  const take = (re) => {
    const m = rest.match(re);
    if (!m) return "";
    const out = m[0];
    rest = rest.slice(out.length);
    return out;
  };
  const d2 = take(/^\d{0,2}/);
  const let5 = take(/^[A-Z]{0,5}/);
  const d3a = take(/^\d{0,3}/);
  const d3b = take(/^\d{0,3}/);
  const d2b = take(/^\d{0,2}/);

  let out = d2 + let5;
  if (d3a.length) out += "-" + d3a;
  if (d3b.length) out += "/" + d3b;
  if (d2b.length) out += "/" + d2b;
  return out;
}
function applyPjmdNumMask(el) {
  if (!el) return;
  const handler = () => { el.value = maskPjmdNum(el.value); };
  el.removeEventListener?.("input", el.__pjmdHandler);
  el.__pjmdHandler = handler;
  el.addEventListener("input", handler);
  el.value = maskPjmdNum(el.value);
}

/* ===== Habilita BOPM / BOPC quando Procedimento = MDIP ou LCDIP ===== */
(function armPjmdBopFields() {
  const procEl = document.getElementById("pjmdProc");
  const bopmEl = document.getElementById("pjmdBopm");
  const bopcEl = document.getElementById("pjmdBopc");
  if (!procEl || !bopmEl || !bopcEl) return;

  if (procEl.__armedBop) return;
  procEl.__armedBop = true;

  const shouldEnable = (val) => {
    const v = String(val || "").trim().toUpperCase();
    return v === "MDIP" || v === "LCDIP";
  };

  function apply() {
    const on = shouldEnable(procEl.value);
    bopmEl.disabled = !on;
    bopcEl.disabled = !on;
    if (!on) {
      try { bopmEl.value = ""; } catch { }
      try { bopcEl.value = ""; } catch { }
    }
  }

  procEl.addEventListener("change", apply);
  apply();
})();

// ======= FIM DO BLOCO 10 =============

// ============================ BLOCO 11 ==================================


// ========================================================================
//  [SEÇÃO] AÇÕES (Editar / Excluir / Print IR / etc.)
//  O que faz: controla estado visual (habilitado/desabilitado) dos ícones
//  conforme seleção na lista e contexto atual do painel de detalhes.
// ========================================================================
function updateActionIcons() {
  const hasSel = !!(typeof window.getSelectedRe === "function"
    ? window.getSelectedRe()
    : window.__ATS_SELECTED_RE);

  [
    document.getElementById("btnEdit"),
    document.getElementById("btnDelete"),
  ].forEach((el) => {
    if (!el) return;
    el.classList.toggle("disabled", !hasSel);
    el.setAttribute("aria-disabled", hasSel ? "false" : "true");
  });
}



// ============================================================
// Delegação REAL: Editar/Excluir (topbar + card) usando seleção atual
//   - chama as funções reais: handleEdit(f) e handleDelete(f)
//   - funciona mesmo com re-render
// ============================================================
(function armProfileActionsDelegationReal() {
  if (window.__ATS_PROFILE_ACTIONS_DELEGATED_REAL) return;
  window.__ATS_PROFILE_ACTIONS_DELEGATED_REAL = true;

  function onlyDigits(s) {
    return String(s || "").replace(/\D/g, "");
  }

  function getSelectedReSafe() {
    try {
      if (typeof window.getSelectedRe === "function") return onlyDigits(window.getSelectedRe());
    } catch { }
    return onlyDigits(window.__ATS_SELECTED_RE);
  }

  function getSelectedEmployee() {
    const re = getSelectedReSafe();
    if (!re) return null;

    const arr =
      Array.isArray(window.all) ? window.all :
        (window.__ATS_STATE__?.getAll ? window.__ATS_STATE__.getAll() : []);

    return arr.find((x) => onlyDigits(x?.re) === re) || null;
  }

  document.addEventListener("click", (e) => {
    const edit =
      e.target.closest("#btnEdit") ||
      e.target.closest("#btnEditCard");

    const del =
      e.target.closest("#btnDelete") ||
      e.target.closest("#btnDeleteCard");

    if (!edit && !del) return;

    const el = edit || del;

    // respeita disabled
    if (el.classList.contains("disabled")) return;

    const f = getSelectedEmployee();
    if (!f) {
      alert("Selecione um funcionário primeiro.");
      return;
    }

    if (edit) {
      if (typeof window.handleEdit === "function") return window.handleEdit(f);
      if (typeof handleEdit === "function") return handleEdit(f);
      console.warn("[ATS] handleEdit não encontrado");
      return;
    }

    if (del) {
      if (typeof window.handleDelete === "function") return window.handleDelete(f);
      if (typeof handleDelete === "function") return handleDelete(f);
      console.warn("[ATS] handleDelete não encontrado");
      return;
    }
  });
})();





// ===================== ARMAS (modal dinâmico) =====================
function armaHiddenBox() {
  return document.getElementById("armaHidden");
}
function armaListEl() {
  return document.getElementById("armaList");
}
function btnArmaEl() {
  return document.getElementById("btnAddArma");
}

function getArmaIndices() {
  const cont = armaHiddenBox();
  if (!cont) return [];
  const idxs = new Set();
  cont.querySelectorAll('input[type="hidden"]').forEach((i) => {
    const m = i.name.match(/^arma(\d+)(Tipo|Calibre|Marca|Numero|Craf)$/);
    if (m) idxs.add(Number(m[1]));
  });
  return [...idxs].sort((a, b) => a - b);
}
function nextArmaIndex() {
  const idxs = getArmaIndices();
  return idxs.length ? Math.max(...idxs) + 1 : 1;
}
function ensureHidden(name) {
  const cont = armaHiddenBox();
  if (!cont) return null;
  let el = cont.querySelector(`[name="${name}"]`);
  if (!el) {
    el = document.createElement("input");
    el.type = "hidden";
    el.name = name;
    el.id = name;
    cont.appendChild(el);
  }
  return el;
}
function writeHiddenArma(i, { tipo, calibre, marca, numero, craf }) {
  ensureHidden(`arma${i}Tipo`).value = tipo || "";
  ensureHidden(`arma${i}Calibre`).value = calibre || "";
  ensureHidden(`arma${i}Marca`).value = marca || "";
  ensureHidden(`arma${i}Numero`).value = numero || "";
  ensureHidden(`arma${i}Craf`).value = craf || "";
}
function readHiddenArma(i) {
  const cont = armaHiddenBox();
  if (!cont) return {};
  const get = (k) => cont.querySelector(`[name="arma${i}${k}"]`)?.value || "";
  return {
    tipo: get("Tipo"),
    calibre: get("Calibre"),
    marca: get("Marca"),
    numero: get("Numero"),
    craf: get("Craf"),
  };
}
function removeHiddenArma(i) {
  const cont = armaHiddenBox();
  if (!cont) return;
  ["Tipo", "Calibre", "Marca", "Numero", "Craf"].forEach((k) => {
    cont.querySelectorAll(`[name="arma${i}${k}"]`).forEach((n) => n.remove());
  });
}

function clearArmaForm() {
  const tipoEl = document.getElementById("armaTipo");
  const calEl = document.getElementById("armaCalibre");
  const marcaEl = document.getElementById("armaMarca");
  const numeroEl = document.getElementById("armaNumero");
  const crafEl = document.getElementById("armaCraf");
  const btn = btnArmaEl();
  if (tipoEl) tipoEl.value = "";
  if (calEl) calEl.value = "";
  if (marcaEl) marcaEl.value = "";
  if (numeroEl) numeroEl.value = "";
  if (crafEl) crafEl.value = "";
  if (btn) {
    delete btn.dataset.editIndex;
    btn.innerHTML = '<i class="fa fa-plus"></i> Adicionar arma';
  }
}
function fillArmaForm(obj) {
  const tipoEl = document.getElementById("armaTipo");
  const calEl = document.getElementById("armaCalibre");
  const marcaEl = document.getElementById("armaMarca");
  const numeroEl = document.getElementById("armaNumero");
  const crafEl = document.getElementById("armaCraf");
  if (tipoEl) tipoEl.value = obj.tipo || "";
  if (calEl) calEl.value = (obj.calibre || "").replace(/\D/g, "").slice(0, 3);
  if (marcaEl) marcaEl.value = obj.marca || "";
  if (numeroEl) numeroEl.value = obj.numero || "";
  if (crafEl) crafEl.value = obj.craf || "";
}

window.refreshArmaList = window.refreshArmaList || function refreshArmaList() {
  const ul = armaListEl();
  if (!ul) return;
  const idxs = getArmaIndices();
  ul.innerHTML = idxs
    .map((i) => {
      const a = readHiddenArma(i);
      const resume = [
        a.tipo || "—",
        a.calibre ? `Cal. ${a.calibre}` : null,
        a.marca ? a.marca : null,
        a.numero ? `Nº ${a.numero}` : null,
        a.craf ? `CRAF ${a.craf}` : null,
      ]
        .filter(Boolean)
        .join(" • ");
      return `
    <li class="arma-item" data-idx="${i}">
      <span class="arma-resume">${resume}</span>
      <span class="list-actions">
        <button type="button" class="icon-btn arma-edit" title="Editar"><i class="fa fa-pen"></i></button>
        <button type="button" class="icon-btn danger arma-del" title="Excluir"><i class="fa fa-trash"></i></button>
      </span>
    </li>`;
    })
    .join("");
};

window.addArmaFromForm = window.addArmaFromForm || function addArmaFromForm() {
  const tipoEl = document.getElementById("armaTipo");
  const calEl = document.getElementById("armaCalibre");
  const marcaEl = document.getElementById("armaMarca");
  const numeroEl = document.getElementById("armaNumero");
  const crafEl = document.getElementById("armaCraf");
  const btn = btnArmaEl();

  const tipo = (tipoEl?.value || "").trim();
  const calibre = (calEl?.value || "").replace(/\D/g, "").slice(0, 3);
  const marca = (marcaEl?.value || "").trim();
  const numero = (numeroEl?.value || "").trim();
  const craf = (crafEl?.value || "").trim();

  if (!tipo) { alert("Selecione o tipo."); return; }

  const editing = btn?.dataset.editIndex ? Number(btn.dataset.editIndex) : null;
  const idx = Number.isInteger(editing) ? editing : nextArmaIndex();

  writeHiddenArma(idx, { tipo, calibre, marca, numero, craf });
  window.refreshArmaList?.();
  clearArmaForm();
  alert("Arma cadastrada");
};

// ✅ Delegação: armar UMA vez (evita múltiplos listeners se o script reexecutar)
(function armArmaListDelegationOnce() {
  const ul = armaListEl();
  if (!ul || ul.__armed) return;
  ul.__armed = true;

  ul.addEventListener("click", (e) => {
    const li = e.target.closest("li.arma-item");
    if (!li) return;
    const idx = Number(li.dataset.idx);

    if (e.target.closest(".arma-del")) {
      removeHiddenArma(idx);
      window.refreshArmaList?.();
      const btn = btnArmaEl();
      if (btn && btn.dataset.editIndex == String(idx)) clearArmaForm();
    } else if (e.target.closest(".arma-edit")) {
      const obj = readHiddenArma(idx);
      fillArmaForm(obj);
      const btn = btnArmaEl();
      if (btn) {
        btn.dataset.editIndex = String(idx);
        btn.innerHTML = '<i class="fa fa-save"></i> Salvar arma';
      }
      document.getElementById("armaTipo")?.focus();
    }
  });
})();

// ✅ Máscara: não duplica listener
applyDigitsOnly(document.getElementById("armaCalibre"), 3);

function populateArmasFromRecord(f) {
  const cont = document.getElementById("armaHidden");
  const ul = document.getElementById("armaList");
  if (!cont) return;
  cont.innerHTML = "";

  const idxs = new Set();
  Object.keys(f || {}).forEach((k) => {
    const m = k.match(/^arma(\d+)(Tipo|Calibre|Marca|Numero|Craf)$/);
    if (m) idxs.add(Number(m[1]));
  });

  [...idxs].sort((a, b) => a - b).forEach((i) => {
    ["Tipo", "Calibre", "Marca", "Numero", "Craf"].forEach((name) => {
      const inp = document.createElement("input");
      inp.type = "hidden";
      inp.name = `arma${i}${name}`;
      inp.id = `arma${i}${name}`;
      inp.value = f[`arma${i}${name}`] || "";
      cont.appendChild(inp);
    });
  });

  if (ul) ul.innerHTML = "";
  window.refreshArmaList?.();
}

// ======= FIM DO BLOCO 11 =============

// ============================= BLOCO 12 ==============================

// ===================== VEÍCULOS (modal dinâmico) =====================
function veicHiddenBox() {
  return document.getElementById("veicHidden");
}
function veicListEl() {
  return document.getElementById("veicList");
}
function btnVeicEl() {
  return document.getElementById("btnAddVeic");
}

function getVeicIndices() {
  const cont = veicHiddenBox();
  if (!cont) return [];
  const idxs = new Set();
  cont.querySelectorAll('input[type="hidden"]').forEach((i) => {
    const m = i.name.match(/^veic(\d+)(Marca|Modelo|Cor|Ano|Placa|Lic|CartaoEstac|CartaoVal)$/);
    if (m) idxs.add(Number(m[1]));
  });
  return [...idxs].sort((a, b) => a - b);
}
function nextVeicIndex() {
  const idxs = getVeicIndices();
  return idxs.length ? Math.max(...idxs) + 1 : 1;
}

function ensureVeicHidden(name) {
  const cont = veicHiddenBox();
  if (!cont) return null;
  let el = cont.querySelector(`[name="${name}"]`);
  if (!el) {
    el = document.createElement("input");
    el.type = "hidden";
    el.name = name;
    el.id = name;
    cont.appendChild(el);
  }
  return el;
}

function writeHiddenVeic(i, { marca, modelo, cor, ano, placa, lic, cartaoEstac, cartaoVal }) {
  ensureVeicHidden(`veic${i}Marca`).value = marca || "";
  ensureVeicHidden(`veic${i}Modelo`).value = modelo || "";
  ensureVeicHidden(`veic${i}Cor`).value = cor || "";
  ensureVeicHidden(`veic${i}Ano`).value = ano || "";
  ensureVeicHidden(`veic${i}Placa`).value = placa || "";
  ensureVeicHidden(`veic${i}Lic`).value = lic || "";

  // NOVOS:
  ensureVeicHidden(`veic${i}CartaoEstac`).value = String(cartaoEstac || "").toLowerCase(); // "sim" | "nao" | ""
  ensureVeicHidden(`veic${i}CartaoVal`).value = cartaoVal || ""; // "AAAA-MM-DD" (ou vazio)
}

function readHiddenVeic(i) {
  const cont = veicHiddenBox();
  if (!cont) return {};
  const get = (k) => cont.querySelector(`[name="veic${i}${k}"]`)?.value || "";
  return {
    marca: get("Marca"),
    modelo: get("Modelo"),
    cor: get("Cor"),
    ano: get("Ano"),
    placa: get("Placa"),
    lic: get("Lic"),
    cartaoEstac: get("CartaoEstac"),
    cartaoVal: get("CartaoVal"),
  };
}


// ===== [ATS] LEGADO: Veículo do RELATÓRIO (NÃO é o modal de pesquisas) =====

(() => {
  function __ATS_REPORT_removeHiddenVeic(i) {

    const cont = veicHiddenBox();
    if (!cont) return;
    ["Marca", "Modelo", "Cor", "Ano", "Placa", "Lic", "CartaoEstac", "CartaoVal"].forEach((k) => {
      cont.querySelectorAll(`[name="veic${i}${k}"]`).forEach((n) => n.remove());
    });
  }

  function __ATS_REPORT_clearVeicForm() {
    const marca = document.getElementById("veicMarca");
    const modelo = document.getElementById("veicModelo");
    const cor = document.getElementById("veicCor");
    const ano = document.getElementById("veicAno");
    const placa = document.getElementById("veicPlaca");
    const lic = document.getElementById("veicLic");
    const sel = document.getElementById("veicCartaoEstac");
    const dt = document.getElementById("veicCartaoVal");
    const btn = btnVeicEl();

    if (marca) marca.value = "";
    if (modelo) modelo.value = "";
    if (cor) cor.value = "";
    if (ano) ano.value = "";
    if (placa) placa.value = "";
    if (lic) lic.value = "";
    if (sel) sel.value = "";
    if (dt) dt.value = "";

    // mantém o comportamento do campo validade
    try { if (typeof veicSyncCartaoValField === "function") veicSyncCartaoValField(); } catch { }

    if (btn) {
      delete btn.dataset.editIndex;
      btn.innerHTML = '<i class="fa fa-plus"></i> Adicionar veículo';
    }
  }

  function fillVeicForm(obj) {
    const marca = document.getElementById("veicMarca");
    const modelo = document.getElementById("veicModelo");
    const cor = document.getElementById("veicCor");
    const ano = document.getElementById("veicAno");
    const placa = document.getElementById("veicPlaca");
    const lic = document.getElementById("veicLic");
    const sel = document.getElementById("veicCartaoEstac");
    const dt = document.getElementById("veicCartaoVal");

    if (marca) marca.value = obj.marca || "";
    if (modelo) modelo.value = obj.modelo || "";
    if (cor) cor.value = obj.cor || "";
    if (ano) ano.value = (obj.ano || "").replace(/\D/g, "").slice(0, 4);
    if (placa) placa.value = (obj.placa || "").toUpperCase();
    if (lic) lic.value = toMonthValue(obj.lic) || obj.lic || "";

    if (sel) sel.value = (obj.cartaoEstac || "").toLowerCase(); // sim/nao/""
    if (dt) dt.value = obj.cartaoVal || "";

    try { if (typeof veicSyncCartaoValField === "function") veicSyncCartaoValField(); } catch { }
  }

  // ============================================================
  // Campos do cartão vinculados a cada veículo (sim/não + validade)
  // ============================================================
  function addCartaoEstacToVeic(veic) {
    try {
      const sel = document.getElementById("veicCartaoEstac");
      const dt = document.getElementById("veicCartaoVal");
      veic.cartaoEstac = String(sel?.value || "").toLowerCase();
      veic.cartaoVal = dt?.value || "";
    } catch (e) {
      console.warn("[ATS] Falha ao registrar campos do Cartão de estacionamento:", e);
    }
  }

  window.refreshVeicList = window.refreshVeicList || function refreshVeicList() {
    const ul = veicListEl();
    if (!ul) return;
    const idxs = getVeicIndices();

    ul.innerHTML =
      idxs
        .map((i) => {
          const v1 = readHiddenVeic(i);

          const hasCard = String(v1.cartaoEstac || "").toLowerCase() === "sim";
          const cardTag = hasCard
            ? `Cartão ${typeof formatDateBR === "function" && v1.cartaoVal
              ? formatDateBR(v1.cartaoVal)
              : v1.cartaoVal || "—"
            }`
            : null;

          const resumo = [
            `<strong>${v(v1.marca, "—")} ${v(v1.modelo, "")}</strong>`.trim(),
            v1.cor ? `Cor ${v1.cor}` : null,
            v1.ano ? `Ano ${v1.ano}` : null,
            v1.placa ? `Placa ${v1.placa}` : null,
            v1.lic ? `Lic. ${formatMonthPt(v1.lic)}` : null,
            cardTag,
          ]
            .filter(Boolean)
            .join(" • ");

          return `
    <li class="veic-item" data-idx="${i}">
      <span class="veic-resume">${resumo}</span>
      <span class="list-actions">
        <button type="button" class="icon-btn veic-edit" title="Editar"><i class="fa fa-pen"></i></button>
        <button type="button" class="icon-btn danger veic-del" title="Excluir"><i class="fa fa-trash"></i></button>
      </span>
    </li>`;
        })
        .join("") || '<li style="opacity:.7">Nenhum veículo.</li>';
  };

  // VERSÃO CORRETA - 05/12/25
  window.addVeicFromForm = window.addVeicFromForm || function addVeicFromForm() {
    const marcaEl = document.getElementById("veicMarca");
    const modeloEl = document.getElementById("veicModelo");
    const corEl = document.getElementById("veicCor");
    const anoEl = document.getElementById("veicAno");
    const placaEl = document.getElementById("veicPlaca");
    const licEl = document.getElementById("veicLic");
    const selEl = document.getElementById("veicCartaoEstac");
    const valEl = document.getElementById("veicCartaoVal");
    const btn = btnVeicEl();

    const marca = (marcaEl?.value || "").trim();
    const modelo = (modeloEl?.value || "").trim();
    const cor = (corEl?.value || "").trim();
    const ano = (anoEl?.value || "").replace(/\D/g, "").slice(0, 4);
    const placa = (placaEl?.value || "").toUpperCase().trim();
    const lic = (licEl?.value || "").trim(); // YYYY-MM
    const cartaoEstac = String(selEl?.value || "").toLowerCase();
    const cartaoVal = valEl?.value || "";

    if (!marca || !modelo) {
      alert("Informe pelo menos Marca e Modelo.");
      return;
    }

    // se marcou "sim", exige validade (a validação final ainda pode ser “suave” no submit global)
    if (cartaoEstac === "sim" && !cartaoVal) {
      alert("Informe a validade do Cartão de estacionamento.");
      document.getElementById("veicCartaoVal")?.focus();
      return;
    }

    const editing = btn?.dataset.editIndex ? Number(btn.dataset.editIndex) : null;
    const idx = Number.isInteger(editing) ? editing : nextVeicIndex();

    writeHiddenVeic(idx, { marca, modelo, cor, ano, placa, lic, cartaoEstac, cartaoVal });

    window.refreshVeicList?.();
    __ATS_REPORT_clearVeicForm();
  };

  // ✅ Delegação: armar UMA vez
  (function armVeicListDelegationOnce() {
    const ul = veicListEl();
    if (!ul || ul.__armed) return;
    ul.__armed = true;

    ul.addEventListener("click", (e) => {
      const li = e.target.closest("li.veic-item");
      if (!li) return;
      const idx = Number(li.dataset.idx);

      if (e.target.closest(".veic-del")) {
        __ATS_REPORT_removeHiddenVeic(idx);
        window.refreshVeicList?.();
        const btn = btnVeicEl();
        if (btn && btn.dataset.editIndex == String(idx)) clearVeicForm();
      } else if (e.target.closest(".veic-edit")) {
        const obj = readHiddenVeic(idx);
        fillVeicForm(obj);
        const btn = btnVeicEl();
        if (btn) {
          btn.dataset.editIndex = String(idx);
          btn.innerHTML = '<i class="fa fa-save"></i> Salvar veículo';
        }
        document.getElementById("veicMarca")?.focus();
      }
    });
  })();
})(); // fim legado relatório veículo

// ======= FIM DO BLOCO 12 =============




// ================== INÍCIO DO BLOCO 13 ===================

// ===================== PJMD DINÂMICO =====================
function pjmdHiddenBox() {
  return document.getElementById("pjmdHidden");
}
function pjmdListEl() {
  return document.getElementById("pjmdList");
}
function btnPjmdEl() {
  return document.getElementById("btnAddPJMD");
}

// ===== PJMD hidden inputs (agora incluindo BOPM / BOPC) =====
function getPjmdIndices() {
  const cont = pjmdHiddenBox();
  if (!cont) return [];
  const idxs = new Set();
  cont.querySelectorAll('input[type="hidden"]').forEach((i) => {
    const m = i.name.match(/^pjmd(\d+)(Data|Proc|Num|Pun|Resumo|Bopm|Bopc)$/);
    if (m) idxs.add(Number(m[1]));
  });
  return Array.from(idxs).sort((a, b) => a - b);
}
function nextPjmdIndex() {
  const idxs = getPjmdIndices();
  return idxs.length ? Math.max(...idxs) + 1 : 1;
}
function ensurePjmdHidden(name) {
  const cont = pjmdHiddenBox();
  if (!cont) return null;
  let el = cont.querySelector(`[name="${name}"]`);
  if (!el) {
    el = document.createElement("input");
    el.type = "hidden";
    el.name = name;
    el.id = name;
    cont.appendChild(el);
  }
  return el;
}
function writeHiddenPjmd(i, { data, proc, num, pun, resumo, bopm, bopc }) {
  ensurePjmdHidden(`pjmd${i}Data`).value = data || "";
  ensurePjmdHidden(`pjmd${i}Proc`).value = proc || "";
  ensurePjmdHidden(`pjmd${i}Num`).value = num || "";
  ensurePjmdHidden(`pjmd${i}Pun`).value = pun || "";
  ensurePjmdHidden(`pjmd${i}Resumo`).value = resumo || "";
  ensurePjmdHidden(`pjmd${i}Bopm`).value = bopm || "";
  ensurePjmdHidden(`pjmd${i}Bopc`).value = bopc || "";
}
function readHiddenPjmd(i) {
  const cont = pjmdHiddenBox();
  if (!cont) return {};
  const get = (k) => cont.querySelector(`[name="pjmd${i}${k}"]`)?.value || "";
  return {
    data: get("Data"),
    proc: get("Proc"),
    num: get("Num"),
    pun: get("Pun"),
    resumo: get("Resumo"),
    bopm: get("Bopm"),
    bopc: get("Bopc"),
  };
}
function removeHiddenPjmd(i) {
  const cont = pjmdHiddenBox();
  if (!cont) return;
  ["Data", "Proc", "Num", "Pun", "Resumo", "Bopm", "Bopc"].forEach((k) => {
    cont.querySelectorAll(`[name="pjmd${i}${k}"]`).forEach((n) => n.remove());
  });
}

function clearPjmdForm() {
  const proc = document.getElementById("pjmdProc");
  const num = document.getElementById("pjmdNum");
  const pun = document.getElementById("pjmdPun");
  const dt = document.getElementById("pjmdData");
  const res = document.getElementById("pjmdResumo");
  const bopm = document.getElementById("pjmdBopm");
  const bopc = document.getElementById("pjmdBopc");
  const btn = btnPjmdEl();

  if (proc) proc.value = "";
  if (num) num.value = "";
  if (pun) pun.value = "";
  if (dt) dt.value = "";
  if (res) res.value = "";
  if (bopm) bopm.value = "";
  if (bopc) bopc.value = "";

  if (btn) {
    delete btn.dataset.editIndex;
    btn.innerHTML = '<i class="fa fa-plus"></i> Adicionar registro';
  }
}

function fillPjmdForm(obj) {
  const proc = document.getElementById("pjmdProc");
  const num = document.getElementById("pjmdNum");
  const pun = document.getElementById("pjmdPun");
  const dt = document.getElementById("pjmdData");
  const res = document.getElementById("pjmdResumo");
  const bopm = document.getElementById("pjmdBopm");
  const bopc = document.getElementById("pjmdBopc");

  if (proc) proc.value = obj.proc || "";
  if (num) num.value = obj.num || "";
  if (pun) pun.value = obj.pun || "";
  if (dt) dt.value = obj.data || "";
  if (res) res.value = obj.resumo || "";
  if (bopm) bopm.value = obj.bopm || "";
  if (bopc) bopc.value = obj.bopc || "";

  if (num) applyPjmdNumMask(num);
}

window.refreshPjmdList =
  window.refreshPjmdList ||
  function refreshPjmdList() {
    const ul = pjmdListEl();
    if (!ul) return;

    const idxs = getPjmdIndices();
    const entries = idxs
      .map((i) => ({ i, ...readHiddenPjmd(i) }))
      .sort(
        (a, b) =>
          new Date(b.data || "1970-01-01") - new Date(a.data || "1970-01-01")
      );

    ul.innerHTML =
      entries
        .map(({ i, data, proc, num, pun }) => {
          const linha = [
            proc ? `<strong>${proc}</strong>` : "",
            num || "",
            pun || "",
            data ? formatDateBR(data) : "",
          ]
            .filter(Boolean)
            .join(" • ");

          return `
<li class="pjmd-item" data-idx="${i}">
  <span class="pjmd-resume">${linha}</span>
  <span class="list-actions">
    <button type="button" class="icon-btn pjmd-edit" title="Editar"><i class="fa fa-pen"></i></button>
    <button type="button" class="icon-btn danger pjmd-del" title="Excluir"><i class="fa fa-trash"></i></button>
  </span>
</li>`;
        })
        .join("") || '<li style="opacity:.7">Nenhum registro.</li>';
  };

window.addPjmdFromForm =
  window.addPjmdFromForm ||
  function addPjmdFromForm() {
    const proc = (document.getElementById("pjmdProc")?.value || "").trim();
    const num = maskPjmdNum(document.getElementById("pjmdNum")?.value || "");
    const pun = (document.getElementById("pjmdPun")?.value || "").trim();
    const data = (document.getElementById("pjmdData")?.value || "").trim();
    const resumo = (document.getElementById("pjmdResumo")?.value || "").trim();
    const bopm = (document.getElementById("pjmdBopm")?.value || "").trim();
    const bopc = (document.getElementById("pjmdBopc")?.value || "").trim();
    const btn = btnPjmdEl();

    if (!proc || !num || !data) {
      alert("Preencha pelo menos Procedimento, Nº e Data.");
      return;
    }

    const editing = btn?.dataset.editIndex ? Number(btn.dataset.editIndex) : null;
    const isEditing = Number.isInteger(editing);
    const idx = isEditing ? editing : nextPjmdIndex();

    writeHiddenPjmd(idx, { data, proc, num, pun, resumo, bopm, bopc });
    window.refreshPjmdList?.();
    clearPjmdForm();

    if (btn) {
      delete btn.dataset.editIndex;
      btn.innerHTML = '<i class="fa fa-plus"></i> Adicionar registro';
    }
    alert(isEditing ? "Registro salvo" : "Registro adicionado");
  };

// Delegação robusta (editar/excluir PJMD) — arma UMA vez
(function armPjmdDelegationOnce() {
  const host = document.getElementById("tab-pjmd") || pjmdListEl();
  if (!host || host.__armedPjmd) return;
  host.__armedPjmd = true;

  host.addEventListener("click", (e) => {
    const editBtn = e.target.closest(".pjmd-edit");
    const delBtn = e.target.closest(".pjmd-del");
    const li = e.target.closest("li.pjmd-item");
    if (!li || (!editBtn && !delBtn)) return;

    const idx = Number(li.dataset.idx);

    if (delBtn) {
      removeHiddenPjmd(idx);
      window.refreshPjmdList?.();
      const btn = btnPjmdEl();
      if (btn && btn.dataset.editIndex == String(idx)) clearPjmdForm();
      return;
    }

    // Editar
    const obj = readHiddenPjmd(idx);
    fillPjmdForm(obj);
    const btn = btnPjmdEl();
    if (btn) {
      btn.dataset.editIndex = String(idx);
      btn.innerHTML = '<i class="fa fa-save"></i> Salvar registro';
    }
    document.getElementById("pjmdProc")?.focus();
  });
})();

// ======= FIM DO BLOCO 13 =============


// ===================== IR (Imposto de Renda) DINÂMICO — até 3 anos =====================
function irHiddenBox() {
  return document.getElementById("irHidden");
}
function irListEl() {
  return document.getElementById("irList");
}
function btnIrEl() {
  return document.getElementById("btnAddIR");
}

function getIrYears() {
  const cont = irHiddenBox();
  if (!cont) return [];
  const years = new Set();
  cont.querySelectorAll('input[type="hidden"]').forEach((i) => {
    const m = i.name.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
    if (m) years.add(Number(m[1]));
  });
  return [...years].sort((a, b) => b - a); // desc
}
function ensureIrHidden(name) {
  const cont = irHiddenBox();
  if (!cont) return null;
  let el = cont.querySelector(`[name="${name}"]`);
  if (!el) {
    el = document.createElement("input");
    el.type = "hidden";
    el.name = name;
    el.id = name;
    cont.appendChild(el);
  }
  return el;
}
function writeIrHidden(year, { entregueEm, recebidoPor, recibo }) {
  ensureIrHidden(`ir${year}EntregueEm`).value = entregueEm || "";
  ensureIrHidden(`ir${year}RecebidoPor`).value = recebidoPor || "";
  ensureIrHidden(`ir${year}Recibo`).value = formatIrRecibo(recibo || "");
}
function readIrYear(year) {
  const cont = irHiddenBox();
  if (!cont) return {};
  const get = (suf) => cont.querySelector(`[name="ir${year}${suf}"]`)?.value || "";
  return {
    entregueEm: get("EntregueEm"),
    recebidoPor: get("RecebidoPor"),
    recibo: get("Recibo"),
  };
}
function removeIrYear(year) {
  const cont = irHiddenBox();
  if (!cont) return;
  ["EntregueEm", "RecebidoPor", "Recibo"].forEach((k) => {
    cont.querySelectorAll(`[name="ir${year}${k}"]`).forEach((n) => n.remove());
  });
}

function yearFromDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d) ? null : d.getFullYear();
}

// ✅ ÚNICA versão global (não duplicar depois)
window.refreshIrList =
  window.refreshIrList ||
  function refreshIrList() {
    const ul = irListEl();
    if (!ul) return;
    const years = getIrYears();

    ul.innerHTML = years.length
      ? years
        .map((y) => {
          const it = readIrYear(y);
          const resumo = [
            `<strong>${y}</strong>`,
            it.entregueEm ? `${formatDateBR(it.entregueEm)}` : null,
            it.recebidoPor ? `Recebido por ${it.recebidoPor}` : null,
            it.recibo ? `Recibo ${formatIrRecibo(it.recibo)}` : null,
          ]
            .filter(Boolean)
            .join(" • ");

          return `
<li class="ir-item" data-year="${y}">
  <strong class="ir-ano">${y}</strong>
  <span class="ir-resume">${resumo}</span>
  <span class="list-actions">
    <button type="button" class="icon-btn ir-edit" title="Editar"><i class="fa fa-pen"></i></button>
    <button type="button" class="icon-btn danger ir-del" title="Excluir"><i class="fa fa-trash"></i></button>
  </span>
</li>`;
        })
        .join("")
      : '<li style="opacity:.7">Nenhuma entrega registrada. Adicione usando os campos acima.</li>';
  };

// ✅ Funções globais usadas por outros trechos (1 fonte de verdade)
window.getIrYears = window.getIrYears || function () {
  return getIrYears().map(String);
};
window.readIrYear = window.readIrYear || function (y) {
  return readIrYear(Number(y));
};
window.writeIrHidden = window.writeIrHidden || function (y, obj) {
  const year = Number(y);
  writeIrHidden(year, obj || {});
};
window.deleteIrYear = window.deleteIrYear || function (y) {
  removeIrYear(Number(y));
};

// UI do formulário dentro da aba
window.clearIrForm =
  window.clearIrForm ||
  function () {
    const el = (id) => document.getElementById(id);
    el("irEntregueEm") && (el("irEntregueEm").value = "");
    el("irRecebidoPor") && (el("irRecebidoPor").value = "");
    const irr = el("irRecibo");
    if (irr) irr.value = "";
    const btn = el("btnAddIR");
    if (btn) {
      delete btn.dataset.editYear;
      btn.innerHTML = '<i class="fa fa-plus"></i> Adicionar entrega';
    }
  };

window.fillIrFormFromYear =
  window.fillIrFormFromYear ||
  function (y) {
    const el = (id) => document.getElementById(id);
    const d = window.readIrYear(String(y));
    if (el("irEntregueEm")) el("irEntregueEm").value = d.entregueEm || "";
    if (el("irRecebidoPor")) el("irRecebidoPor").value = d.recebidoPor || "";
    const irr = el("irRecibo");
    if (irr) {
      irr.value = formatIrRecibo(d.recibo || "");
      applyIrReciboMask(irr);
    }
    const btn = el("btnAddIR");
    if (btn) {
      btn.dataset.editYear = String(y);
      btn.innerHTML = '<i class="fa fa-save"></i> Salvar entrega';
    }
  };

// ✅ Delegação robusta — arma UMA vez
(function armIrDelegationOnce() {
  const ul = irListEl();
  if (!ul || ul.__armedIr) return;
  ul.__armedIr = true;

  ul.addEventListener("click", (e) => {
    const li = e.target.closest("li.ir-item");
    if (!li) return;
    const yr = String(li.dataset.year || "");

    const forceEditMode = () => {
      if (typeof window.atsModalSetMode === "function") window.atsModalSetMode("edit");
    };

    if (e.target.closest(".ir-del")) {
      if (confirm(`Remover o IR do ano ${yr}?`)) {
        window.deleteIrYear(yr);
        window.refreshIrList?.();
        window.clearIrForm?.();
        forceEditMode();
      }
      return;
    }

    if (e.target.closest(".ir-edit")) {
      window.fillIrFormFromYear?.(yr);
      document.getElementById("irEntregueEm")?.focus();
      forceEditMode();
      return;
    }
  });
})();

// ======= FIM DO BLOCO 14 =============

// =================================== BLOCO 15 ===========================================

// ====================================================================
//  [SEÇÃO] IMPOSTO DE RENDA (IR) — Lista / Recibo / Print
// ====================================================================

// ✅ GARANTE FUNÇÃO GLOBAL (sem escopo quebrado / sem variável solta)
window.addIrFromForm = window.addIrFromForm || function addIrFromForm() {
  // Sempre que adicionar/atualizar entrega, garante modo edição
  if (typeof window.atsModalSetMode === "function") {
    window.atsModalSetMode("edit");
  }

  // [LÊ CAMPOS DO MODAL]
  const btn = document.getElementById("btnAddIR");
  const editing = btn?.dataset.editYear || "";
  const entregueEm = document.getElementById("irEntregueEm")?.value || "";
  const recebidoPor = document.getElementById("irRecebidoPor")?.value || "";
  const recibo = (window.onlyDigits ? window.onlyDigits(document.getElementById("irRecibo")?.value || "") : String(document.getElementById("irRecibo")?.value || "").replace(/\D/g, ""));

  // [VALIDAÇÃO MÍNIMA]
  if (!entregueEm) {
    alert('Informe a data "IR entregue em".');
    return;
  }

  const year = String(new Date(entregueEm).getFullYear());
  let years = (typeof window.getIrYears === "function" ? window.getIrYears() : []).map(String);

  // Nova inclusão (não edição) e já existem 3 anos → precisa liberar o mais antigo
  if (!editing && !years.includes(year) && years.length >= 3) {
    const oldest = years[years.length - 1];
    if (
      !confirm(
        `Já existem ${years.join(", ")}. Para cadastrar ${year}, o mais antigo (${oldest}) será liberado. Continuar?`
      )
    ) return;

    if (typeof window.deleteIrYear === "function") window.deleteIrYear(oldest);
    years = (typeof window.getIrYears === "function" ? window.getIrYears() : []).map(String);
  }

  if (typeof window.writeIrHidden === "function") {
    window.writeIrHidden(year, { entregueEm, recebidoPor, recibo });
  }

  if (typeof window.refreshIrList === "function") window.refreshIrList();
  if (typeof window.clearIrForm === "function") window.clearIrForm();
};

// ✅ ARMAR BOTÃO DO IR UMA ÚNICA VEZ (sem “prefill no click” pra não disparar submit acidental)
(function armAddIrButtonOnce() {
  const btnAddIR = document.getElementById("btnAddIR");
  if (!btnAddIR || btnAddIR.__armedAddIr) return;

  btnAddIR.addEventListener("click", window.addIrFromForm);
  btnAddIR.__armedAddIr = true;

  // estado inicial do botão
  delete btnAddIR.dataset.editYear;
  btnAddIR.innerHTML = '<i class="fa fa-plus"></i> Adicionar entrega';
})();

// ✅ NÃO ZERAR irHidden/irList AQUI (isso apagava IR já carregado)
// ✅ Apenas aplica máscara se existir
(function initIrMaskOnly() {
  const irr = document.getElementById("irRecibo");
  if (irr) applyIrReciboMask(irr);
  window.refreshIrList?.();
})();

// ======= FIM DO BLOCO 15 =============


// ===================== MODAL — ABRIR/FECHAR =====================
//  Ícones/elementos envolvidos:
//   •  add-member-btn   → abre
//   • .modal-close      → fecha
//   • overlay (clique)  → fecha
//  Quando abre: limpa formulário, zera preview da foto, aplica máscaras.
(function armModalOpenClose() {
  if (window.__ATS_MODAL_ARMED__) return;
  window.__ATS_MODAL_ARMED__ = true;

  // fecha no X
  if (modalCloseBtn && !modalCloseBtn.__armed) {
    modalCloseBtn.addEventListener("click", () => {
      try {
        addMemberModal?.classList.remove("show");
        addMemberModal?.setAttribute("aria-hidden", "true");
      } catch { }
    });
    modalCloseBtn.__armed = true;
  }

  // estado inicial do modal
  if (addMemberModal) {
    addMemberModal.classList.remove("show");
    addMemberModal.setAttribute("aria-hidden", "true");
    addMemberModal.style.display = "";
  }

  // overlay fecha (uma vez)
  if (addMemberModal && !addMemberModal.__armedOverlay) {
    addMemberModal.addEventListener("click", (e) => {
      if (e.target === addMemberModal) {
        addMemberModal.classList.remove("show");
        addMemberModal.setAttribute("aria-hidden", "true");
      }
    });
    addMemberModal.__armedOverlay = true;
  }

  // Cartão Estac → sincroniza validade e arma o listener
  try {
    const sel = document.getElementById("veicCartaoEstac");
    if (sel && !sel.__armedSyncVal) {
      veicSyncCartaoValField();
      sel.addEventListener("change", veicSyncCartaoValField);
      sel.__armedSyncVal = true;
    }
  } catch { }

  // ABRIR modal (uma vez)
  if (addMemberBtn && addMemberModal && !addMemberBtn.__armedOpen) {
    addMemberBtn.addEventListener("click", () => {
      try {
        console.log("[ATS] Abrindo modal de cadastro");

        addMemberModal.classList.add("show");
        addMemberModal.setAttribute("aria-hidden", "false");

        if (registerForm) {
          registerForm.dataset.mode = "create";
          registerForm.dataset.editRe = "";
          registerForm.reset();

          // NOVO cadastro já deve abrir em modo EDIÇÃO (campos liberados)
          if (typeof window.atsModalSetMode === "function") {
            window.atsModalSetMode("edit");
          }

          // Resetar Cartão de estacionamento/Validade no NOVO
          try {
            const sel = document.getElementById("veicCartaoEstac");
            const dt = document.getElementById("veicCartaoVal");
            if (sel && dt) {
              sel.value = "";
              dt.value = "";
              dt.disabled = false;
              dt.readOnly = true;
              dt.removeAttribute("required");
            }
          } catch { }

          // limpa VEÍCULOS / REDES / ARMAS / PJMD
          try {
            const veicHidden = document.getElementById("veicHidden");
            const veicListBox = document.getElementById("veicList");
            if (veicHidden) veicHidden.innerHTML = "";
            if (veicListBox) veicListBox.innerHTML = "";
            window.refreshVeicList?.();
          } catch { }

          try {
            const socialHidden = document.getElementById("socialHidden");
            if (socialHidden) socialHidden.innerHTML = "";
            window.refreshSocialList?.();
          } catch { }

          try {
            const armaHidden = document.getElementById("armaHidden");
            const armaList = document.getElementById("armaList");
            if (armaHidden) armaHidden.innerHTML = "";
            if (armaList) armaList.innerHTML = "";
            if (typeof clearArmaForm === "function") clearArmaForm();
            window.refreshArmaList?.();
          } catch { }

          try {
            const pjmdHidden = document.getElementById("pjmdHidden");
            const pjmdList = document.getElementById("pjmdList");
            if (pjmdHidden) pjmdHidden.innerHTML = "";
            if (pjmdList) pjmdList.innerHTML = "";
            if (typeof clearPjmdForm === "function") clearPjmdForm();
            window.refreshPjmdList?.();
          } catch { }

          // LIMPAR IR DO NOVO CADASTRO (somente quando abrir "novo")
          (function resetIrOnNew() {
            try {
              const irHidden = document.getElementById("irHidden");
              const irList = document.getElementById("irList");
              const btnAddIR = document.getElementById("btnAddIR");

              if (irHidden) irHidden.innerHTML = "";
              if (irList) irList.innerHTML = "";

              document.getElementById("irEntregueEm") && (document.getElementById("irEntregueEm").value = "");
              document.getElementById("irRecebidoPor") && (document.getElementById("irRecebidoPor").value = "");
              document.getElementById("irRecibo") && (document.getElementById("irRecibo").value = "");

              if (btnAddIR) {
                delete btnAddIR.dataset.editYear;
                btnAddIR.innerHTML = '<i class="fa fa-plus"></i> Adicionar entrega';
              }

              window.refreshIrList?.();
            } catch (e) {
              console.warn("[ATS] reset IR novo cadastro:", e);
            }
          })();

          // Datalists + máscaras de veículos
          try { if (typeof wireVehicleDatalists === "function") wireVehicleDatalists(); } catch { }
          try { if (typeof applyDigitsOnly === "function") applyDigitsOnly(document.getElementById("veicAno"), 4); } catch { }

          // arma botão de veículos (uma vez)
          const btnAddVeic = document.getElementById("btnAddVeic");
          if (btnAddVeic && !btnAddVeic.__armed) {
            btnAddVeic.addEventListener("click", window.addVeicFromForm);
            btnAddVeic.__armed = true;
          }
          if (btnAddVeic) {
            delete btnAddVeic.dataset.editIndex;
            btnAddVeic.innerHTML = '<i class="fa fa-plus"></i> Adicionar veículo';
          }
        }

        // foto preview reset
        if (fotoPreview) {
          fotoPreview.style.backgroundImage = "none";
          fotoPreview.style.backgroundColor = "#e5e7eb";
        }

        // máscaras e formatações
        const reInput = document.getElementById("re");

        // RE máscara e sanitize (até 6 dígitos + hífen + dígito/letra)
        if (reInput && reInput.dataset.init !== "1") {
          const reHandler = (e) => {
            let v = e.target.value || "";
            v = v.replace(/[^0-9a-zA-Z-]/g, "").toUpperCase();
            const m = v.match(/^(\d{0,6})(?:-?([0-9A-Z]{0,1}))?/);
            if (!m) { e.target.value = ""; return; }
            const parteNum = m[1] || "";
            const dv = m[2] || "";
            e.target.value = parteNum + (dv ? "-" + dv : "");
          };

          reInput.addEventListener("input", reHandler);

          reInput.addEventListener("input", () => {
            const reError = document.getElementById("re-error");
            reInput.classList.remove("input-error");
            if (reError) reError.style.display = "none";
          });

          reInput.dataset.init = "1";
          }



        // CPF / Registro
        try {
          const cpfEl = document.getElementById("cpf");
          if (typeof applyCpfMask === "function") applyCpfMask(cpfEl);
        } catch { }
        try {
          const regEl = document.getElementById("registro");
          if (typeof applyDigitsOnly === "function") applyDigitsOnly(regEl, 11);
        } catch { }

        // Idade automática + torna nasc. acessível
        try {
          const nascEl = document.getElementById("nascimento");
          const idadeEl = document.getElementById("idade");
          if (nascEl) {
            nascEl.removeAttribute("readonly");
            nascEl.removeAttribute("disabled");
            nascEl.type = "date";
          }
          if (nascEl && idadeEl && typeof calcAge === "function") {
            nascEl.onchange = () => { idadeEl.value = calcAge(nascEl.value); };
            idadeEl.value = calcAge(nascEl.value);
          }
        } catch { }

        // Capitalização Bairro/Cidade
        try {
          const bairroEl = document.getElementById("bairro");
          const cidadeEl = document.getElementById("cidade");
          if (bairroEl && typeof capitalizePtBR === "function")
            bairroEl.onblur = () => { bairroEl.value = capitalizePtBR(bairroEl.value); };
          if (cidadeEl && typeof capitalizePtBR === "function")
            cidadeEl.onblur = () => { cidadeEl.value = capitalizePtBR(cidadeEl.value); };
        } catch { }

        // Telefones
        try {
          const tel1 = document.getElementById("telefone1");
          const tel2 = document.getElementById("telefone2");
          if (typeof applyPhoneMask === "function") applyPhoneMask(tel1);
          if (typeof applyPhoneMask === "function") applyPhoneMask(tel2);
        } catch { }

        // Recibo IR (apenas máscara; o handler do click já foi armado no BLOCO 15)
        try {
          const irReciboEl = document.getElementById("irRecibo");
          if (typeof applyIrReciboMask === "function") applyIrReciboMask(irReciboEl);
        } catch { }

        // Armas
        try {
          const armaCal = document.getElementById("armaCalibre");
          if (typeof applyDigitsOnly === "function") applyDigitsOnly(armaCal, 3);
          const btnAddArma = document.getElementById("btnAddArma");
          if (btnAddArma && !btnAddArma.__armed) {
            btnAddArma.addEventListener("click", window.addArmaFromForm);
            btnAddArma.__armed = true;
          }
          if (btnAddArma) {
            delete btnAddArma.dataset.editIndex;
            btnAddArma.innerHTML = '<i class="fa fa-plus"></i> Adicionar arma';
          }
        } catch { }

        // PJMD
        try {
          const pjNum = document.getElementById("pjmdNum");
          if (typeof applyPjmdNumMask === "function") applyPjmdNumMask(pjNum);
          const btnAddPJ = document.getElementById("btnAddPJMD");
          if (btnAddPJ && !btnAddPJ.__armed) {
            btnAddPJ.addEventListener("click", window.addPjmdFromForm);
            btnAddPJ.__armed = true;
          }
          if (btnAddPJ) {
            delete btnAddPJ.dataset.editIndex;
            btnAddPJ.innerHTML = '<i class="fa fa-plus"></i> Adicionar registro';
          }
        } catch { }

        // Redes sociais
        try {
          const btnAddSocial = document.getElementById("btnAddSocial");
          if (btnAddSocial && !btnAddSocial.__armed) {
            btnAddSocial.addEventListener("click", window.addSocialFromForm);
            btnAddSocial.__armed = true;
          }
        } catch { }
      } catch (err) {
        console.error("[ATS] Erro ao preparar modal de cadastro", err);
        alert("Erro ao abrir o formulário. Veja o console para detalhes.");
      }
    });

    addMemberBtn.__armedOpen = true;
  }

  // Foto preview ao selecionar arquivo (uma vez)
  if (fotoInput && fotoPreview && !fotoInput.__armedPreview) {
    fotoInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        const url = URL.createObjectURL(file);
        fotoPreview.style.backgroundImage = `url('${url}')`;
        fotoPreview.style.backgroundSize = "cover";
        fotoPreview.style.backgroundPosition = "center";
        fotoPreview.style.backgroundColor = "transparent";
      } else {
        fotoPreview.style.backgroundImage = "none";
        fotoPreview.style.backgroundColor = "#e5e7eb";
      }
    });
    fotoInput.__armedPreview = true;
  }
})(); // ======= FIM MODAL ARM =======


// ===================== LISTA — CARREGAR E RENDERIZAR =====================
(function armLoadList() {
  const LS_KEY = "painel_unificado_cache";

  window.loadList = window.loadList || function loadList() {

    // 🔒 GUARD: não carrega nem renderiza antes de autenticar
    if (!window.__ATS_AUTH?.ok) {
      console.info("[ATS] loadList bloqueado: não autenticado.");
      return Promise.resolve([]); // evita quebrar quem espera .then()
    }

    const API_BASE = window.API || "/api/funcionarios";
    const url = `${API_BASE}?_=${Date.now()}`;

    console.log("[ATS] loadList() →", url);

    return fetch(url, { cache: "no-store" })
      .then((r) => {
        console.log("[ATS] loadList HTTP:", r.status);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })

      .then((data) => {
        const arr = Array.isArray(data) ? data : [];

        // ✅ compat (ainda usado por trechos antigos)
        window.all = arr;

        // ✅ NOVO: fonte única (State Manager)
        try {
          if (window.ATS && typeof window.ATS.setState === "function") {
            window.ATS.setState({ all: arr }, { src: "loadList:api" });
          }
        } catch (e) {
          console.warn("[ATS] ATS.setState(all) falhou:", e);
        }

        console.log("[ATS] loadList OK. Registros:", window.all.length);

        if (typeof window.ordenarListaPMESP === "function") {
          try { window.ordenarListaPMESP(window.all); } catch (e) { console.warn("[ATS] ordenarListaPMESP falhou:", e); }
        }

        try { localStorage.setItem(LS_KEY, JSON.stringify(window.all)); } catch { }

        // indexa
        try { if (typeof reindexAll === "function") reindexAll(); } catch { }

        // ✅ tenta seu render normal (ZERO RISCO: só se subscribe NÃO for o pipeline oficial)
        let rendered = false;

        if (!window.__ATS_RENDER_VIA_SUBSCRIBE) {
          try {
            if (typeof rerenderMainList === "function") {
              rerenderMainList();
              rendered = true;
              console.log("[ATS] rerenderMainList() chamado");
            } else if (typeof render === "function") {
              render();
              rendered = true;
              console.log("[ATS] render() chamado");
            }
          } catch (e) {
            console.warn("[ATS] render principal falhou:", e);
          }
        } else {
          console.log("[ATS] loadList: render via subscribe (skip render local)");
        }

        // ✅ FALLBACK: se não renderizou OU renderizou mas não desenhou nada
        // (mesmo com subscribe, pode ficar útil se algo falhar)
        const listEl = document.getElementById("list");
        const hasItems =
          (listEl?.querySelectorAll(".member-item, .list-item, [data-re]")?.length || 0) > 0;

        if ((!rendered && !window.__ATS_RENDER_VIA_SUBSCRIBE) || !hasItems) {
          if (!listEl) {
            console.warn("[ATS] Fallback: #list não existe no DOM.");
            return;
          }

          if (!Array.isArray(window.all) || !window.all.length) {
            listEl.innerHTML = `<div class="empty">Sem registros.</div>`;
            return;
          }

          listEl.innerHTML = window.all
            .map((f) => {
              const re = (f?.re ?? "").toString();
              const nome =
                (f?.nome ??
                  f?.nomeCompleto ??
                  f?.["nomeCompleto"] ??
                  f?.["nome completo"] ??
                  "").toString();

              return `
        <div class="member-item" data-re="${re}">
          <div class="name">${nome || "—"}</div>
          <div class="meta">${re || ""}</div>
        </div>`;
            })
            .join("");

          console.log("[ATS] Fallback sidebar render OK (#list).");
        }
      })

      .catch((err) => {
        console.error("[ATS] Falha ao carregar da API:", err);

        // tenta cache
        try {
          const cached = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
          if (Array.isArray(cached) && cached.length) {
            window.all = cached;

            try {
              if (window.ATS && typeof window.ATS.setState === "function") {
                window.ATS.setState({ all: window.all }, { src: "loadList:cache" });
              }
            } catch { }

            console.log("[ATS] Cache OK. Registros:", window.all.length);

            // ✅ ZERO RISCO: não re-renderiza aqui se subscribe já for o pipeline oficial
            if (!window.__ATS_RENDER_VIA_SUBSCRIBE) {
              try { if (typeof rerenderMainList === "function") rerenderMainList(); } catch { }
              try { if (typeof render === "function") render(); } catch { }
            } else {
              console.log("[ATS] cache: render via subscribe (skip render local)");
            }

            // fallback mínimo se ainda não desenhou
            const listEl = document.getElementById("list");
            if (listEl && !listEl.children.length) {
              listEl.innerHTML = window.all.map((f) => {
                const re = (f?.re ?? "").toString();
                const nome = (f?.nome ?? f?.nomeCompleto ?? "").toString();
                return `<div class="member-item" data-re="${re}">
                        <div class="name">${nome || "—"}</div>
                        <div class="meta">${re || ""}</div>
                      </div>`;
              }).join("");
            }
            return;
          }
        } catch { }

        const listEl = document.getElementById("list");
        const detailsEl = document.getElementById("details");
        if (listEl) listEl.innerHTML = `<div class="empty">Erro ao carregar: ${err.message}</div>`;
        if (detailsEl) detailsEl.innerHTML = `<div class="empty">Selecione um funcionário na lista.</div>`;
      });
  };
})();


// ✅ BOOT: NÃO chama /api/auth/me antes do login
async function boot() {
  // garante overlay de login (sem bater no backend)
  try { window.ensureLoginOverlay?.(); } catch { }

  // só carrega lista se já estiver autenticado (ex.: após reload pós-login)
  if (window.__ATS_AUTH?.ok) {
    try {
      window.loadList?.();
    } catch (e) {
      console.error("[ATS] boot loadList falhou:", e);
    }
  } else {
    console.info("[ATS] Aguardando login para carregar registros.");
  }
}

if (!window.__ATS_BOOT_LOADLIST__) {
  window.__ATS_BOOT_LOADLIST__ = true;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { boot(); });
  } else {
    boot();
  }
}



// === Normalizador de classes dos 3 campos (OPM atual / Transferido RPT / Data transferência)
function fixTripletClasses(root = document) {
  ["detOpmAtual", "detTransferidoRpt", "detDataTransferencia"].forEach((id) => {
    const val = root.getElementById ? root.getElementById(id) : document.getElementById(id);
    if (!val) return;
    val.classList.add("value");
    const lab = val.previousElementSibling;
    if (lab && !lab.classList.contains("label")) lab.classList.add("label");
  });
}

/* ✅ PATCH DEFENSIVO — observer no painel de detalhes */
(function armTripletObserver() {
  if (window.__ATS_TRIPLET_OBSERVER__) return;
  window.__ATS_TRIPLET_OBSERVER__ = true;

  const __detailsEl = window.detailsEl || document.getElementById("details");
  if (!__detailsEl) {
    console.warn("[ATS] detailsEl não encontrado; triplet observer não armado.");
    return;
  }

  try { fixTripletClasses(__detailsEl); } catch { }

  try {
    const tripletObserver = new MutationObserver(() => fixTripletClasses(__detailsEl));
    tripletObserver.observe(__detailsEl, { childList: true, subtree: true });
  } catch (e) {
    console.warn("[ATS] Triplet observer indisponível:", e);
  }
})(); // ======= FIM TRIPLET OBSERVER =======


// ======= FIM DO BLOCO 16 =============



// ===== Filtro por OPM/Status (EM, FT, cias, RPT, Transferidos) =====
// ====================================================================
//  [SEÇÃO] BUSCA / FILTROS (OPM/Status)
//  O que faz: decide se um registro entra na lista visível.
//  Regras: compara OPM e “chave” da tab selecionada (EM, FT, cias, RPT, etc.).
//  Observação: manter tudo em lowercase/trim para reduzir erros de espaço/caso.
// ====================================================================
function matchesFilter(opmRaw, keyRaw) {
  const s = String(opmRaw || "")
    .toLowerCase()
    .trim();
  const k = String(keyRaw || "")
    .toLowerCase()
    .trim();

  if (!k || k === "all") return true;

  switch (k) {
    // EM (substitui 29.BPMI/Estado)
    case "em":
    case "29.bpmi":
    case "29 bpmi":
    case "29.bpm":
    case "29 bpm":
    case "estado":
      return (
        /\bem\b/.test(s) || /estado/.test(s) || /29.?bpmi|29.?bpm/.test(s)
      );

    // Força Tática
    case "ft":
    case "força tática":
    case "forca tatica":
      return /for[cç]a/.test(s) || /\bft\b/.test(s) || /t[áa]tica/.test(s);

    // Companhias
    case "1cia":
    case "1ª cia":
    case "1. cia":
    case "1.cia":
    case "1 cia":
      return /(^|\s)1.?cia\b/.test(s) || /1ª/.test(s);

    case "2cia":
    case "2ª cia":
    case "2. cia":
    case "2.cia":
    case "2 cia":
      return /(^|\s)2.?cia\b/.test(s) || /2ª/.test(s);

    case "3cia":
    case "3ª cia":
    case "3. cia":
    case "3.cia":
    case "3 cia":
      return /(^|\s)3.?cia\b/.test(s) || /3ª/.test(s);

    // Rádio Patrulhamento Tático
    case "rpt":
      return /\brpt\b/.test(s);

    // Transferidos
    case "transf":
    case "transferidos":
    case "transferido":
      return /transfer/.test(s);

    default:
      return s.includes(k);
  }
}



// ----------------------------------------------------------------------------
//  IR vigente: verifica se o funcionário já tem algum dado de IR no ano atual
// ----------------------------------------------------------------------------
function hasIrForCurrentYear(f) {
  if (!f || typeof f !== "object") return false;

  const year =
    typeof getCurrentIrYear === "function"
      ? getCurrentIrYear()
      : new Date().getFullYear();

  // ✅ seu banco pode ser "ir2025EntregueEm" etc
  const prefix = "ir" + String(year);
  const entregue = f[prefix + "EntregueEm"];
  const recebido = f[prefix + "RecebidoPor"];
  const recibo = f[prefix + "Recibo"];

  return Boolean(
    (typeof entregue === "string" && entregue.trim()) ||
    (typeof recebido === "string" && recebido.trim()) ||
    (typeof recibo === "string" && recibo.trim())
  );
}

// pega o texto de posto/graduação com vários campos possíveis
function getPostoTexto(f) {
  return String(
    f.posto ||
    f.postoGrad ||
    f.posto_graduacao ||
    f.postoGraduacao ||
    f.graduacao ||
    f.grad ||
    ""
  ).trim();
}

// normaliza texto (sem acento, minúsculo)
function normalizaPosto(posto) {
  return String(posto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[º°]/g, "")         // ✅ deixa sem símbolo pra comparar melhor
    .replace(/[\.\-–—_/]/g, " ")  // ✅ trata Ten-Cel, Ten.Cel, Ten/Cel
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}
window.normalizaPosto = normalizaPosto;


// converte data da última promoção para chave numérica AAAAMMDD
function getPromoKey(f) {
  const raw =
    f.ultimaPromocao ||
    f.dataUltimaPromocao ||
    f.dataUltimaPromo ||
    f.dtUltPromocao ||
    f.dataPromocao ||
    "";

  if (!raw) return null;

  const s = String(raw).trim();

  let m = s.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})$/);
  if (m) return Number(`${m[1]}${m[2]}${m[3]}`);

  m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
  if (m) return Number(`${m[3]}${m[2]}${m[1]}`);

  return null;
}

// normaliza RE para número comparável (respeita reset histórico)
function getReChronoKey(f) {
  const raw = String(f.re || "").replace(/\D/g, "");
  if (!raw) return Number.MAX_SAFE_INTEGER;

  // tenta interpretar os 2 primeiros dígitos como "ano antigo"
  const p2 = parseInt(raw.slice(0, 2), 10);

  // ✅ RE antigo: qualquer prefixo 70–99 (inclui 92xxxx, 80xxxx etc.)
  if (!Number.isNaN(p2) && p2 >= 70 && p2 <= 99) {
    const suffix = parseInt(raw.slice(2), 10) || 0;
    return (1900 + p2) * 1_000_000 + suffix;
  }

  // ✅ RE novo: prefixo 3 dígitos (100+)
  const p3 = parseInt(raw.slice(0, 3), 10);
  if (!Number.isNaN(p3)) {
    const suffix = parseInt(raw.slice(3), 10) || 0;
    return (1900 + p3) * 1_000_000 + suffix;
  }

  // fallback
  return parseInt(raw, 10) || Number.MAX_SAFE_INTEGER;
}


// peso oficial PMESP por reconhecimento semântico
function getRankWeight(f) {
  const raw = getPostoTexto(f);
  const p = normalizaPosto(raw);

  // Oficiais
  if (p.includes("coronel") || p === "cel") return 1;
  if (p.includes("ten cel") || p === "tc") return 2;
  if (p.includes("major")) return 3;
  if (p.includes("capitao") || p === "cap") return 4;
  if (p.includes("1 tenente") || p.includes("1 ten")) return 5;
  if (p.includes("2 tenente") || p.includes("2 ten")) return 6;
  if (p.includes("asp")) return 7;

  // Praças
  if (p.includes("subten")) return 8;
  if (p.includes("1 sarg")) return 9;
  if (p.includes("2 sarg")) return 10;
  if (p.includes("3 sarg")) return 11;
  if (p.includes("cabo") || p === "cb") return 12;
  if (p.includes("soldado") || p === "sd") return 13;

  return 99;
}
window.getRankWeight = getRankWeight;


// FUNÇÃO FINAL ÚNICA DE ORDENAÇÃO (PRODUÇÃO)
function ordenarListaPMESP(lista) {
  if (!Array.isArray(lista)) return lista;

  return lista.sort((a, b) => {
    const ra = getRankWeight(a);
    const rb = getRankWeight(b);
    if (ra !== rb) return ra - rb;

    const da = getPromoKey(a);
    const db = getPromoKey(b);

    // ✅ sua regra atual: promoção mais antiga primeiro (da - db)
    if (da && db && da !== db) return da - db;
    if (da && !db) return -1;
    if (!da && db) return 1;

    return getReChronoKey(a) - getReChronoKey(b);
  });
}
window.ordenarListaPMESP = ordenarListaPMESP;


// ================== BRIDGE GLOBAL DE ESTADO (ANTI-ESCOPO QUEBRADO) ==================
window.API = window.API || "/api/funcionarios";

window.activeStatus = window.activeStatus ?? "em";
window.irFilterPendingOn = window.irFilterPendingOn ?? false;
window.lastRenderedList = window.lastRenderedList ?? [];

window.all = window.all ?? [];
window.searchText = window.searchText ?? "";

// mantém variáveis “antigas” apontando pro window (se existirem trechos locais)
try {
  if (typeof activeStatus === "undefined") activeStatus = window.activeStatus;
  if (typeof irFilterPendingOn === "undefined") irFilterPendingOn = window.irFilterPendingOn;
  if (typeof lastRenderedList === "undefined") lastRenderedList = window.lastRenderedList;
  if (typeof all === "undefined") all = window.all;
  if (typeof searchText === "undefined") searchText = window.searchText;
} catch { }



// ===================== TOPBAR COUNTS =====================
function computeTopbarCounts(list) {
  const src = Array.isArray(list) ? list : [];

  const counts = {
    all: 0,
    em: 0,
    ft: 0,
    "1cia": 0,
    "2cia": 0,
    "3cia": 0,
    rpt: 0,
    transf: 0,
  };

  src.forEach((f) => {
    const opm = String(
      f?.rpt ||
      f?.opmAtual ||
      f?.opm ||
      f?.status ||
      f?.unidade ||
      f?.lotacao ||
      f?.lotação ||
      ""
    ).trim();

    

    if (matchesFilter(opm, "em")) counts.em += 1;
    if (matchesFilter(opm, "ft")) counts.ft += 1;
    if (matchesFilter(opm, "1cia")) counts["1cia"] += 1;
    if (matchesFilter(opm, "2cia")) counts["2cia"] += 1;
    if (matchesFilter(opm, "3cia")) counts["3cia"] += 1;
    if (matchesFilter(opm, "rpt")) counts.rpt += 1;
    if (matchesFilter(opm, "transf")) counts.transf += 1;
  });

    counts.all =
    counts.em +
    counts.ft +
    counts["1cia"] +
    counts["2cia"] +
    counts["3cia"];

  return counts;
}

  

function ensureTopbarCountStructure() {
  const tabs = document.querySelectorAll('.topbar .tab[data-role="status"]');
  tabs.forEach((btn) => {
    if (btn.querySelector(".tab-label") && btn.querySelector(".tab-count")) return;

    const raw = (btn.textContent || "").trim();
    btn.textContent = "";

    const label = document.createElement("span");
    label.className = "tab-label";
    label.textContent = raw;

    const count = document.createElement("span");
    count.className = "tab-count";
    count.textContent = "0";

    btn.appendChild(label);
    btn.appendChild(count);
  });
}

function updateTopbarCounts(list) {
  ensureTopbarCountStructure();

  const counts = computeTopbarCounts(list);
  const tabs = document.querySelectorAll('.topbar .tab[data-role="status"]');

  tabs.forEach((btn) => {
    const key = btn.dataset.key;
    const countEl = btn.querySelector(".tab-count");
    if (!countEl || !(key in counts)) return;

    const next = String(counts[key]);
    const prev = String(countEl.textContent || "");

    if (prev !== next) {
      countEl.textContent = next;
      countEl.classList.remove("bump");
      void countEl.offsetWidth; // reinicia animação
      countEl.classList.add("bump");
    }
  });
}



// ===========================================================================================================
//                                        INÍCIO DA FUNÇÃO RENDER
// ===========================================================================================================
function render() {
  // ✅ Fonte única: STATE (com fallback para window/variáveis antigas)
  const s = (window.ATS && window.ATS.state) ? window.ATS.state : null;

  const activeStatus = (s && s.activeStatus) || window.activeStatus || "all";
  const irFilterPendingOn = (s ? !!s.irPendingOnly : !!window.irFilterPendingOn);

  // ✅ prioridade correta dos dados: window.all → state.all → all
  const allWin = Array.isArray(window.all) ? window.all : null;
  const allState = (s && Array.isArray(s.all)) ? s.all : null;
  const allLocal = (typeof all !== "undefined" && Array.isArray(all)) ? all : null;

  const allList =
    (allWin && allWin.length ? allWin :
      (allState && allState.length ? allState :
        (allLocal || [])));

  const q = normalizeSearch(
    (s && typeof s.searchText === "string"
      ? s.searchText
      : (window.searchText || (typeof searchText !== "undefined" ? searchText : ""))) || ""
  );

  // ✅ termos para highlight (não altera lógica do filtro atual)
  const terms = String(q || "")
    .split(/\s+/)
    .map(t => t.trim())
    .filter(Boolean);

  // ✅ helper highlight (não quebra HTML)
  function highlightInHtml(html, terms) {
    if (!html || !terms || !terms.length) return html;

    const parts = String(html).split(/(<[^>]+>)/g);

    return parts.map(part => {
      if (part.startsWith("<") && part.endsWith(">")) return part;

      let out = part;
      for (const t of terms) {
        if (!t || t.length < 2) continue; // evita highlight de 1 char
        const safe = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(${safe})`, "ig");
        out = out.replace(re, `<span class="search-hit">$1</span>`);
      }
      return out;
    }).join("");
  }

  const selectedRe =
    (s && (s.selectedRe || s.selectedRe === "")) ? String(s.selectedRe || "") :
      (typeof window.getSelectedRe === "function" ? String(window.getSelectedRe() || "") :
        String(window.selectedRe || ""));

  let filtered = allList.filter((f) => {
    const opm = f.rpt || f.opmAtual || f.opm || f.status || f.unidade || f.lotacao || f.lotação || "—";
    // ✅ se tem busca (q), ignora filtro de status (equivalente a "Todos")
    const effectiveStatus = q ? "all" : activeStatus;
    const byStatus = !effectiveStatus || matchesFilter(opm, effectiveStatus);

    if (!f.__search || f.__searchDirty) {
      indexRecord(f);
      f.__searchDirty = false;
    }

    const bySearch = !q || f.__search.includes(q);

    const hasIrNow = hasIrForCurrentYear(f);
    const byIr = !irFilterPendingOn || !hasIrNow;

    return byStatus && bySearch && byIr;
  });



  // ✅ ORDENAÇÃO OFICIAL PMESP (posto → data → RE)
  filtered = ordenarListaPMESP(filtered);

  // ✅ bridge global (UMA vez, já ordenado) — usado por IR/Relatório
  try {
    const snap = Array.isArray(filtered) ? filtered.slice() : [];
    window.lastRenderedList = snap;
    window.atsLastRenderedList = snap;
    try { if (typeof lastRenderedList !== "undefined") lastRenderedList = snap; } catch { }
  } catch (e) {
    console.warn("[ATS] Falha ao atualizar lastRenderedList bridge:", e);
  }

  // ✅ contadores da topbar (fixos, usando a fonte global segura)
  updateTopbarCounts(
    Array.isArray(window.all)
      ? window.all
      : (window.ATS?.state?.all || [])
  );

  // limpa a lista lateral
  const listEl = document.getElementById("list");
  listEl.innerHTML = "";




  if (!filtered.length) {
    listEl.innerHTML = '<li class="item no-results">Nenhum registro encontrado</li>';
    return;
  }

  filtered.forEach((f) => {
    const nome = getNome(f) || "";

    // nome de guerra em negrito dentro do nome completo
    const nomeGuerraRaw = (f.nomeGuerra || f.nome_guerra || "").trim();
    let nomeHtml = nome;

    if (nomeGuerraRaw) {
      const fullLower = nome.toLowerCase();
      const guerraLower = nomeGuerraRaw.toLowerCase();
      const idx = fullLower.indexOf(guerraLower);

      if (idx >= 0) {
        const before = nome.slice(0, idx);
        const middle = nome.slice(idx, idx + nomeGuerraRaw.length);
        const after = nome.slice(idx + nomeGuerraRaw.length);
        nomeHtml = `${before}<strong>${middle}</strong>${after}`;
      } else {
        nomeHtml = `<strong>${nomeGuerraRaw}</strong>` + (nome ? ` ${nome}` : "");
      }
    }

    const postoTxt = v(f.posto || f.graduacao || f["graduação"], "");
    const reTxt = v(f.re, "");

    // ✅ aplica highlight nos textos exibidos na lista
    const nomeHtmlFinal = highlightInHtml(nomeHtml, terms);
    const postoHtmlFinal = highlightInHtml(postoTxt || "", terms);
    const reHtmlFinal = highlightInHtml(reTxt || "", terms);

    // IR vigente - flag para o card lateral
    const hasIrNowForSidebar = hasIrForCurrentYear(f);

    // foto ou iniciais
    const bust = window.__ATS_FOTO_BUST?.[String(f.re)] || "";
    const fotoUrl = f.foto ? `/uploads/${f.foto}${bust ? `?v=${bust}` : ""}` : "";

    const initials = nome.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("");

    const avatarHTML = fotoUrl
      ? `<div class="avatar" style="background-image:url('${fotoUrl}')"></div>`
      : `<div class="avatar" style="display:flex;align-items:center;justify-content:center;background:#64748b;color:#fff;font-size:14px;font-weight:600;">${initials || "?"}</div>`;

        const postoBadgeRaw =
  String(
    f?.posto ||
    f?.graduacao ||
    f?.["graduação"] ||
    f?.postoGrad ||
    ""
  ).trim();

const rankNorm = String(postoBadgeRaw || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/\s+/g, " ")
  .trim();



  function getRankBadgeMeta(rank) {
  const r = String(rank || "");

  if (
    r.includes("ten-cel") ||
    r.includes("ten cel") ||
    r.includes("tenente coronel")
  ) {
    return { cls: "rank-ten-cel", short: "Cmt", title: "Ten-Cel" };
  }

  if (r === "coronel") {
    return { cls: "rank-oficial", short: "Cel", title: "Coronel" };
  }

  if (r === "major") {
    return { cls: "rank-oficial", short: "Maj", title: "Major" };
  }

  if (r === "capitao" || r === "capitão") {
    return { cls: "rank-oficial", short: "Cap", title: "Capitão" };
  }

  if (r === "1o tenente" || r === "1º tenente") {
    return { cls: "rank-oficial", short: "Ten", title: "1º Tenente" };
  }

  if (r === "2o tenente" || r === "2º tenente") {
    return { cls: "rank-oficial", short: "Ten", title: "2º Tenente" };
  }

  if (r.includes("subten")) {
    return { cls: "rank-subten", short: "Sub", title: "Subten" };
  }

  if (r.includes("1o sargento") || r.includes("1º sargento")) {
    return { cls: "rank-sgt", short: "Sgt", title: "1º Sargento" };
  }

  if (r.includes("2o sargento") || r.includes("2º sargento")) {
    return { cls: "rank-sgt", short: "Sgt", title: "2º Sargento" };
  }

  if (r.includes("3o sargento") || r.includes("3º sargento")) {
    return { cls: "rank-sgt", short: "Sgt", title: "3º Sargento" };
  }

  if (r === "cabo") {
    return { cls: "rank-cabo", short: "Cb", title: "Cabo" };
  }

  if (r === "soldado") {
    return { cls: "rank-sd", short: "Sd", title: "Soldado" };
  }

  return { cls: "", short: "", title: postoBadgeRaw || "" };
}



const rankBadge = getRankBadgeMeta(rankNorm);


const rankBadgeHTML =
  rankBadge.cls
    ? `<span class="member-rank-badge ${rankBadge.cls}" title="${rankBadge.title}"><span style="font-weight:800">${rankBadge.short || ""}</span></span>`
    : "";



    // MDIP / LCDIP badges
    const hasMDIP = Object.keys(f).some((k) => /pjmd\d+Proc/i.test(k) && String(f[k] || "").toUpperCase() === "MDIP");
    const hasLCDIP = Object.keys(f).some((k) => /pjmd\d+Proc/i.test(k) && String(f[k] || "").toUpperCase() === "LCDIP");

    const mdipHtml = hasMDIP ? `<div class="badge-pill" title="MDIP: Procedimento em andamento"><i class="fa-solid fa-skull"></i></div>` : "";
    const lcdipHtml = hasLCDIP ? `<div class="badge-pill" title="LCDIP: Procedimento em andamento"><i class="fa-solid fa-triangle-exclamation"></i></div>` : "";
    const irBadgeHTML = hasIrNowForSidebar ? `<div class="badge-pill" title="IR do ano vigente entregue"><i class="fa-solid fa-hand-holding-dollar"></i></div>` : "";
    const flagHTML = hasSecretInfo(f) ? `<div class="badge-pill" title="Informações confidenciais"><i class="fa-solid fa-shield-halved"></i></div>` : "";


    // ========== NOVO PÍLULAS SOBRE TRANSFERIDOS NOS CARDS LATERAIS =====================

      const trfRaw = String(
      f?.trfInfo ||
      f?.trf ||
      f?.transferidoRpt ||
      f?.transferidoRPT ||
      f?.rptDestino ||
      ""
    ).trim();

    const trfNorm = trfRaw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    let transferPillClass = "";
    if (trfRaw) {
      if (trfNorm === "reserva") transferPillClass = "is-reserva";
      else if (trfNorm === "lts") transferPillClass = "is-lts";
      else if (trfNorm === "lsv") transferPillClass = "is-lsv";
      else transferPillClass = "is-destino";
    }

    const transferPillHTML = trfRaw
      ? `<div class="member-transfer-pill ${transferPillClass}" title="Transferido/RPT">${trfRaw}</div>`
      : "";


  const extraIconsContainer = `
  ${transferPillHTML}
  <div class="item-icons-bottom">
    <div class="item-icons-pack">${mdipHtml}${lcdipHtml}${irBadgeHTML}${flagHTML}</div>
  </div>
`;


    // =========================  FIM PÍLUAS DOS CARDS LATERAIS (29/03/2026) ======================================

    // cria o item
   const item = document.createElement("div");
    item.className = `item member-item ${rankBadge.cls || ""}`.trim();
    item.dataset.re = String(f.re || "");
    if (selectedRe && f.re === selectedRe) item.classList.add("selected");



  


    item.innerHTML = `
  <div class="item-row"
       style="position: relative;
              display: flex;
              align-items: center;
              justify-content: flex-start;
              width: 100%;
              gap: 12px;
              height: 100%;">

    <div style="display:flex;
                align-items:center;
                gap:10px;
                flex:1;
                min-width:0;">

      <div class="member-avatar-wrap">
      ${avatarHTML}
      ${rankBadgeHTML}
    </div>

      <div class="info"
            style="flex:1;
            min-width:0;
            position:relative;
            display:flex;
            align-items:flex-start;
            height:100%;">

                <div class="info-text"
             style="display:flex;
                    flex-direction:column;
                    justify-content:center;
                    height:100%;
                    min-width:0;
                    padding-right:6px;">

          <div class="member-name"
               style="font-size:14px;
                      line-height:1.4;
                      color:#1f2937;
                      white-space:normal;
                      word-break:break-word;">
            ${nomeHtmlFinal}
          </div>

          <div class="member-rank"
               style="color:#a1a1aa;
                      font-size:13px;
                      line-height:1.3;">
            ${postoHtmlFinal}
          </div>

          <div class="member-re"
               style="color:#a1a1aa;
                      font-size:13px;
                      line-height:1.3;">
            ${reHtmlFinal}
          </div>
        </div>

        ${extraIconsContainer}
      </div>
    </div>
  </div>
`;

    // clique → selecionar e abrir detalhes
    item.addEventListener("click", () => {
      document.querySelectorAll(".member-item").forEach((el) => {
        el.classList.remove("selected");
        const nm = el.querySelector(".member-name");
        if (nm) nm.style.color = "";
      });
      item.classList.add("selected");
      ATS.setState({ selectedRe: String(f.re || "") }, { src: "sidebar:select" });
      updateActionIcons();
    });

    listEl.appendChild(item);

    setTimeout(() => {
      document.querySelectorAll('.sidebar .item').forEach(it => {
        it.style.height = '72px';
      });
    }, 10);
  });

  // Acrescentado em 04/01/2026 - claytonnsoares@gmail.com
  requestAnimationFrame(() => {
    const maxHeight = 80;  // Valor fixo calculado
    const items = document.querySelectorAll('.sidebar .item');
    items.forEach(it => {
      it.style.minHeight = `${maxHeight}px`;
      it.style.height = 'auto';  // Permite crescer se necessário
    });
  });

  // limpa qualquer cor inline remanescente — CSS assume o controle
  document.querySelectorAll(".member-name[style]").forEach((nm) => {
    nm.style.color = "";
  });
} // <-- fecha function render ()




// === Padroniza OPM Atual / Transferido-RPT / Data da transferência ===
function normalizeProfileTriplet(root = document) {
  const card = root.querySelector("aside.profile-card") || root;
  if (!card) return;

  const NORM = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  const wanted = new Set([
    "opm atual",
    "transferido/rpt",
    "data da transferencia", // sem acento
    "data da transferência", // com acento
  ]);

  card.querySelectorAll(".pf-row .pf-col").forEach((col) => {
    // pega o primeiro elemento “rótulo” desta coluna
    const firstEl = Array.from(col.childNodes).find((n) => n.nodeType === 1);
    if (!firstEl) return;

    const txt = NORM(firstEl.textContent);
    if (!wanted.has(txt)) return;

    // marca rótulo/valor com as mesmas classes usadas no resto do perfil
    firstEl.classList.add("label");

    const val = firstEl.nextElementSibling;
    if (val) val.classList.add("value");
  });
}

// ===========================================================================
//  [SEÇÃO] ABRIR DETALHES (Profile + Cards)
//  O que faz: renderiza o painel da direita (perfil + cartões).
//  Fluxo comum:
//   1) Constrói HTML do .details-grid (perfil à esquerda, cards à direita).
//   2) Preenche campos com dados de `f`.
//   3) Chama normalizeProfileFields(detailsEl) (padrões/mascaras finais).
//   4) Garante cabeçalho do profile (nome/posto/RE) preenchido.
//  Dica: se algum card “piscar” vazio, preencher novamente em rAF.
// ===========================================================================

function openDetails(f) {
  const bust = window.__ATS_FOTO_BUST?.[String(f.re)] || "";
  const fotoUrl = f.foto ? `/uploads/${f.foto}${bust ? `?v=${bust}` : ""}` : "";

  // ✅ guarda o perfil atual (solicitante) para o módulo de Pesquisas
  try { window.__ATS_CURRENT_PROFILE = f; } catch { }

  // ✅ garante seleção consistente (para Editar/Excluir)
  try { if (typeof setSelectedRe === "function") setSelectedRe(f.re); } catch { }


  const dtInclusao = formatDateBR(f["data-inclusao"]);
  const dtNascimento = formatDateBR(f["nascimento"]);
  const dtUltimaPromocao = formatDateBR(f["ultimaPromocao"]);

  const isTransferido = !!String(f["trfData"] || "").trim();

  const dtIrEntregueEm = formatDateBR(f["irEntregueEm"]);

  const cnhValDisplay = formatMonthPt(f["cnhValidade"] || f["validadeCnh"]);
  const licFmt = (i) => formatMonthPt(f[`veic${i}Lic`]);

  // ✅ usa o IR mais recente (campos dinâmicos do #irHidden) e cai no legado se faltar
  let _ir = null;
  try { _ir = (typeof ir_pegarDadosIR === "function") ? ir_pegarDadosIR() : null; } catch { }
  const irReciboDisplay = formatIrRecibo((_ir && _ir.recibo) ? _ir.recibo : f["irRecibo"]);

  // ✅ visual especial no CARD para "Não forneceu"
  const irReciboIsNaoForneceu = /^não fornec/i.test(String(irReciboDisplay || ""));



  // === GRID de Veículos com última coluna = Cartão/Validade - 20/10/2025 - 18h38
  const veicIdxSet = new Set();
  Object.keys(f || {}).forEach((k) => {
    const m = k.match(
      /^veic(\d+)(Marca|Modelo|Cor|Ano|Placa|CartaoVal|CartaoValidade)$/
    );
    if (m) veicIdxSet.add(Number(m[1]));
  });

  const veicsRows = [...veicIdxSet]
    .sort((a, b) => a - b)
    .map((i) => {
      const marca = f[`veic${i}Marca`] || "";
      const modelo = f[`veic${i}Modelo`] || "";
      const cor = f[`veic${i}Cor`] || "";
      const ano = f[`veic${i}Ano`] || "";
      const placa = f[`veic${i}Placa`] || "";

      // NOVA COLUNA: Cartão/Validade (substitui Licenciamento)
      const cartValRaw =
        f[`veic${i}CartaoVal`] || f[`veic${i}CartaoValidade`] || "";
      const cartVal =
        typeof formatDateBR === "function" && cartValRaw
          ? formatDateBR(cartValRaw)
          : cartValRaw || "—";

      return `
    <div class="row-line">      
      <div class="veic-grid">
        <div class="field">
          <div class="muted">Marca</div>
          <div>${marca || "—"}</div>
        </div>
        <div class="field">
          <div class="muted">Modelo</div>
          <div>${modelo || "—"}</div>
        </div>
        <div class="field">
          <div class="muted">Cor</div>
          <div>${cor || "—"}</div>
        </div>
        <div class="field">
          <div class="muted">Ano</div>
          <div>${ano || "—"}</div>
        </div>
        <div class="field">
          <div class="muted">Placa</div>
          <div>${placa || "—"}</div>
        </div>
        <div class="field">
          <div class="muted">Cartão/Validade</div>
          <div>${cartVal}</div>
        </div>

  
       <div class="field" style="display:flex;align-items:center;justify-content:flex-end">
            <button
              type="button"
              class="icon-btn"
              data-action="print-veic"
              data-veic-index="${i}"
              title="Imprimir cartão"
              aria-label="Imprimir cartão">
              <i class="fa-solid fa-print"></i>
            </button>
          </div>



      </div>
    </div>
  `;
    })
    .join("");

  const veicsHTML =
  (veicsRows
    ? `
      ${veicsRows}
      <div class="veic-card-bottom-actions">
        <button
          type="button"
          class="icon-btn"
          data-action="veic-card-history-all"
          title="Histórico de cartões"
          aria-label="Histórico de cartões">
          <i class="fa-solid fa-clock-rotate-left"></i>
        </button>
      </div>
    `
    : `
      <div class="row-line">
        <i class="fa-solid fa-circle-info"></i>
        <div class="veic-grid">
          <div class="field" style="grid-column: 1 / -1; opacity:.7">Nenhum veículo cadastrado.</div>
        </div>
      </div>
    `);

  // === Cartões por veículo (linhas individuais)
  const veicCardLinesHTML = [...veicIdxSet]
    .sort((a, b) => a - b)
    .map((i) => {
      const estacRaw = String(f[`veic${i}CartaoEstac`] ?? "").toLowerCase();
      const estac = estacRaw === "sim" ? "Sim" : "Não";
      const valRaw =
        f[`veic${i}CartaoVal`] || f[`veic${i}CartaoValidade`] || "";
      const val =
        typeof formatDateBR === "function" && valRaw
          ? formatDateBR(valRaw)
          : valRaw || "—";
      const marca = f[`veic${i}Marca`] || "";
      const modelo = f[`veic${i}Modelo`] || "";
      const header =
        marca || modelo ? `${marca} ${modelo}`.trim() : `Veículo ${i}`;
      return `
            <div class="veic-cartao-wrap">
              <div><span class="muted">${header} • Cartão de estacionamento:</span> <b>${estac}</b></div>
              <div><span class="muted">Cartão/Validade:</span> <b>${val}</b></div>
            </div>`;
    })
    .join("");

  // armas (render)
  const armaIdx = new Set();
  Object.keys(f || {}).forEach((k) => {
    const m = k.match(/^arma(\d+)(Tipo|Calibre|Marca|Numero|Craf)$/);
    if (m) armaIdx.add(Number(m[1]));
  });
  const armasOrdered = [...armaIdx]
    .sort((a, b) => a - b)
    .map((i) => {
      const tipo = v(f[`arma${i}Tipo`], "");
      const cal = v(f[`arma${i}Calibre`], "");
      const mar = v(f[`arma${i}Marca`], "");
      const num = v(f[`arma${i}Numero`], "");
      const cra = v(f[`arma${i}Craf`], "");
      const parts = [
        tipo || "—",
        cal ? `Cal. ${cal}` : "",
        mar || "",
        num ? `Nº ${num}` : "",
        cra ? `CRAF ${cra}` : "",
      ].filter(Boolean);
      return parts.join(" • ");
    });
  const armasHTML = armasOrdered.length
    ? armasOrdered.map((t) => `<div class="row-sub">${t}</div>`).join("")
    : '<div class="row-sub">—</div>';

  // ===== Justiça & Disciplina (detalhes) =====
  const pjIdx = new Set();
  Object.keys(f || {}).forEach((k) => {
    const m = k.match(/^pjmd(\d+)(Data|Proc|Num|Pun|Resumo|Bopm|Bopc)$/);
    if (m) pjIdx.add(Number(m[1]));
  });

  const pjArr = Array.from(pjIdx)
    .map((i) => ({
      data: f[`pjmd${i}Data`] || "",
      proc: f[`pjmd${i}Proc`] || "",
      num: f[`pjmd${i}Num`] || "",
      pun: f[`pjmd${i}Pun`] || "",
      resumo: f[`pjmd${i}Resumo`] || "",
      bopm: f[`pjmd${i}Bopm`] || "",
      bopc: f[`pjmd${i}Bopc`] || "",
    }))
    .sort((a, b) => new Date(b.data || 0) - new Date(a.data || 0));

  const pjmdCardHTML = `
  <div class="card pjmd span2 card--watermark" id="card-pjmd">
    <div class="card-title">Justiça e Disciplina</div>
    <div class="card-sep"></div>

    <i class="fa-solid fa-scale-balanced wm-icon" aria-hidden="true"></i>


    ${pjArr.length
      ? pjArr
        .map(
          (r, idx) => `
            ${idx > 0 ? '<div class="card-sep"></div>' : ""}

            <div class="row-line row-tight" style="border-bottom:none;">
              <i class="fa-solid fa-scale-balanced"></i>

              <div class="pjmd-grid"
                   style="display:grid;grid-template-columns:minmax(160px,1fr) minmax(160px,1fr);gap:12px;align-items:start;width:100%;">
                <div class="field">
                  <div class="row-head">Data</div>
                  <div class="row-sub">${v(formatDateBR(r.data))}</div>
                </div>
                <div class="field">
                  <div class="row-head">Punição</div>
                  <div class="row-sub">${v(r.pun)}</div>
                </div>

                <div class="field">
                  <div class="row-head">Procedimento</div>
                  <div class="row-sub">${v(r.proc)}</div>
                </div>
                <div class="field">
                  <div class="row-head">Nº</div>
                  <div class="row-sub">${v(r.num)}</div>
                </div>

                <!-- Mostrar BOPM / BOPC quando existirem -->
                <div class="field">
                  <div class="row-head">BOPM nº</div>
                  <div class="row-sub">${v(r.bopm, "—")}</div>
                </div>
                <div class="field">
                  <div class="row-head">BOPC nº</div>
                  <div class="row-sub">${v(r.bopc, "—")}</div>
                </div>

                <div class="field" style="grid-column:1 / -1;">
                  <div class="row-head">Resumo</div>
                  <div class="row-sub" style="white-space:pre-wrap">${v(
            r.resumo,
            "—"
          )}</div>
                </div>
              </div>
            </div>
          `
        )
        .join("")
      : `
            <div class="row-line row-tight" style="border-bottom:none;">
              <i class="fa-solid fa-scale-balanced"></i>
              <div class="row-sub" style="opacity:.75">Nenhum registro.</div>
            </div>`
    }
  </div>
`;

  // === DERIVADOS para exibir no card (cobrem cadastros antigos/novos) ===
  const pick = (...keys) => {
    for (const k of keys) {
      const val = f && f[k];
      if (val !== undefined && val !== null && String(val).trim() !== "")
        return val;
    }
    return "";
  };
  const opmAtualVal = pick(
    "opmAtual",
    "rpt",
    "status",
    "opm",
    "OPM",
    "Status/OPM"
  );
  const trfInfoVal = pick(
    "trfInfo",
    "transferido",
    "transferidoRPT",
    "rptInfo"
  );
  const trfDataRaw = pick(
    "trfData",
    "dataTransferencia",
    "dtTransferencia",
    "transferDate"
  );
  const trfDataVal = (() => {
    if (!trfDataRaw) return "";
    const s = String(trfDataRaw).trim();
    // ISO -> BR (yyyy-mm-dd -> dd/mm/aaaa)
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-");
      return `${d}/${m}/${y}`;
    }
    return s;
  })();

  detailsEl.innerHTML = `

        <div class="details-grid">
        <aside class="profile-card" style="position:relative;">
          <div class="avatar-big"></div>
          
          <div class="profile-actions-top">

          <button type="button" class="profile-delete" id="btnDeleteCard" title="Excluir">
  <i class="fa-solid fa-trash"></i>
</button>
          <button type="button" class="profile-edit" id="btnEditCard" title="Editar">
  Edit
</button>
         
          <div class="re">${v(f.re)}</div>

        <div class="pf-title">
          <span class="pf-posto">${v(f.posto)}</span>
          <strong>${v(f.nomeGuerra, "-").toUpperCase()}</strong>
        </div>

         <div class="card-sep"></div>

        
          <div class="pf-row pf-row--triple">
              <div class="pf-col">
                <div class="label">Opm atual</div>
                <div class="value" id="detOpmAtual">${v(f["rpt"] || f["opmAtual"])}</div>
              </div>

              <div class="pf-col">
                <div class="label">Opm Anterior</div>
                <div class="value">${v(f["opm-origem"])}</div>
              </div>

              <div class="pf-col">
                <div class="label">Apresentação</div>
                <div class="value">${v(formatDateBR(f["data-inclusao"]))}</div>
              </div>
            </div>


          <div class="pf-row">
            <div class="pf-col"><div class="label">Última promoção</div><div class="value">${v(
    dtUltimaPromocao
  )}</div></div>
            <div class="pf-col"><div class="label">SAT</div><div class="value">${v(
    f["sat"]
  )}</div></div>
          </div>

          <div class="pf-row">
  <div class="pf-col">
    <div class="label">Nome do cônjuge</div>
    <div class="value">${v(f["conjugeNome"])}</div>
  </div>

  <div class="pf-col">
    <div class="label">Orgão Público</div>
    <div class="value" style="display:flex; align-items:center; gap:8px;">
      <span>${v(f["orgaoPublico"])}</span>
      ${String(f["orgaoPublico"] || "").trim() ? `
        <button
          type="button"
          class="icon-btn"
          data-action="open-conjuge-info"
          title="Ver detalhes do local de trabalho do cônjuge"
          aria-label="Ver detalhes do local de trabalho do cônjuge"
        >
          <i class="fa-solid fa-building-shield"></i>
        </button>
      ` : ``}
    </div>
  </div>
</div>

          <div class="pf-row">
            <div class="pf-col"><div class="label">Nascimento</div><div class="value">${v(
    dtNascimento
  )}</div></div>
            <div class="pf-col"><div class="label">Idade</div><div class="value">${v(
    f["idade"] || calcAge(f["nascimento"])
  )}</div></div>
          </div>

          <div class="pf-row">
            <div class="pf-col pf-col--full"><div class="label">Endereço</div><div class="value">${v(
    f["endereco"]
  )}${f.bairro || f.cidade
    ? ` — ${[f.bairro, f.cidade].filter(Boolean).join(" / ")}`
    : ""
    }</div></div>
          </div>

          <div class="pf-row">
            <div class="pf-col"><div class="label">Telefone #</div><div class="value">${v(
      f["telefone1"]
    )}</div></div>
            <div class="pf-col"><div class="label">Contato #</div><div class="value">${v(
      f["telefone2"]
    )}</div></div>
          </div>

     <div class="pf-row">
  <div class="pf-col">
    <div class="label">Email PMESP</div>
    <div class="value">${v(f["emailPm"] || f["email_pm"] || f["emailPM"] || "")}</div>
  </div>
</div>

<div class="pf-row">
  <div class="pf-col pf-col--full">
    <div class="label">Email particular</div>
    <div class="value">${v(f["emailParticular"] || f["email_particular"] || f["emailPessoal"] || "")}</div>
  </div>
</div>

<div class="pf-row">
  <div class="pf-col pf-col--full pf-social">
    <div class="label">Redes sociais</div>
    <div class="value social-icons">
      ${(function extract(f2) {
        const links = [];
        const idxs = new Set();
        Object.keys(f2 || {}).forEach((k) => {
          const m = k.match(/^social(\d+)Url$/);
          if (m && f2[k]) idxs.add(Number(m[1]));
        });
        [...idxs]
          .sort((a, b) => a - b)
          .forEach((i) => links.push((f2[`social${i}Url`] || "").trim()));

        const clean = [];
        const seen = new Set();
        links.forEach((u) => {
          if (!u) return;
          const key = u.replace(/\/+$/, "");
          if (!seen.has(key)) {
            seen.add(key);
            clean.push(u);
          }
        });

        return (
          clean
            .map((url) => {
              const u = url.toLowerCase();
              let icon = "fa-solid fa-link";
              if (u.includes("instagram.com")) icon = "fa-brands fa-instagram";
              else if (u.includes("facebook.com")) icon = "fa-brands fa-facebook";
              else if (u.includes("tiktok.com")) icon = "fa-brands fa-tiktok";
              else if (u.includes("youtube.com") || u.includes("youtu.be")) icon = "fa-brands fa-youtube";

              const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
              return `<a href="${href}" class="social-icon" target="_blank" rel="noopener noreferrer"><i class="${icon}"></i></a>`;
            })
            .join(" ") || "—"
        );
      })(f)}
    </div>
  </div>
</div>
    
            ${isTransferido ? `
            <div class="pf-col">
              <div class="label">Transferido/RPT</div>
              <div class="value" id="detTransferidoRpt">${v(
      trfInfoVal,
      "-"
    )}</div>
                    </div>
                    ` : ``}
                  </div>



        <!-- NOVO: Data da transferência + Láureas -->
              <div class="pf-row">
                ${isTransferido ? `
                <div class="pf-col">
                  <div class="label">Data da transferência</div>
                  <div class="value" id="detDataTransferencia">${v(
      trfDataVal,
      "-"
    )}</div>
                </div>
                ` : ``}

                <div class="pf-col">
                  <div class="label">Láureas</div>
                  <div class="value laureas-slot">
                    ${buildLaureaBadgesHTML(f) || "-"}
                  </div>
                </div>
              </div>


            <!-- AÇÕES DO PERFIL (rodapé) -->
            <div class="profile-actions-bottom">
        <button
          type="button"
          class="icon-btn"
          id="btnPesquisasOpen"
          title="Registrar / ver pesquisas (solicitante)"
          aria-label="Registrar / ver pesquisas"
        >
          <i class="fa-solid fa-magnifying-glass"></i>
        </button>
      </div>
      </aside>

      <section class="cards-grid" id="cardsGrid">
        <div class="card mb span1 card--watermark" id="card-mb">
          <div class="card-title">Material bélico</div>
          <div class="card-sep"></div>
          <i class="fa-solid fa-shield-halved wm-icon" aria-hidden="true"></i>



          <div class="row-line"><i class="fa-solid fa-gun"></i><div><div class="row-head">Arma PMESP</div><div class="row-sub" id="mbArmaPMESP">${v(
      f["armaPMESP"]
    )}</div></div></div>
          <div class="row-line"><i class="fa-solid fa-handcuffs"></i><div><div class="row-head">Algema</div><div class="row-sub" id="mbAlgema">${v(
      f["algema"]
    )}</div></div></div>
          <div class="row-line"><i class="fa-solid fa-vest"></i><div><div class="row-head">Colete</div><div class="row-sub" id="mbColete">${v(
      f["colete"]
    )}</div></div></div>

          <div class="row-line">
            <i class="fa-solid fa-gun"></i>
            <div><div class="row-head">Armas particulares</div>${armasHTML}</div>
          </div>
        </div>

        <div class="card ir span1 card--watermark" id="card-ir">
        <div class="card-title">Imposto de Renda</div>
        <div class="card-sep"></div>
        <i class="fa-solid fa-hand-holding-dollar wm-icon" aria-hidden="true"></i>



  ${(() => {
      // coleta anos "irYYYY..." existentes (máx. 3)
      const years = [];
      Object.keys(f || {}).forEach((k) => {
        const m = k.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
        if (m) years.push(m[1]);
      });
      const uniq = [...new Set(years)].sort((a, b) => b - a).slice(0, 3);

      const latest =
        uniq[0] ||
        (f["irEntregueEm"]
          ? new Date(f["irEntregueEm"]).getFullYear().toString()
          : "");
      const read = (y) => ({
        entregueEm: formatDateBR(f[`ir${y}EntregueEm`]),
        recebidoPor: v(f[`ir${y}RecebidoPor`]),
        recibo: formatIrRecibo(f[`ir${y}Recibo`]),
      });
      const L = latest
        ? read(latest)
        : {
          entregueEm: v(dtIrEntregueEm),
          recebidoPor: v(f["irRecebidoPor"]),
          recibo: formatIrRecibo(f["irRecibo"]),
        };

      // ✅ depois que L existe
      const isNaoForneceu = /^não fornec/i.test(String(L.recibo || ""));

      const pills = uniq
        .filter((y) => y !== latest)
        .slice(0, 2)
        .map((y) => {
          const d = read(y);
          return `<button class="year-pill" type="button">
        ${y}
        <span class="pill-tooltip">
          <strong>${y}</strong><br>
          IR entregue em: ${v(d.entregueEm)}<br>
          Recebido por: ${v(d.recebidoPor)}<br>
          Recibo nº: ${v(d.recibo)}
        </span>
      </button>`;
        })
        .join("");

      return `
              <div class="row-line"><i class="fa-solid fa-hand-holding-dollar"></i><div><div class="row-head">IR entregue em</div><div class="row-sub">${v(L.entregueEm) || "—"
        }</div></div></div>
              <div class="row-line"><i class="fa-solid fa-user"></i><div><div class="row-head">Recebido por</div><div class="row-sub">${v(L.recebidoPor) || "—"
        }</div></div></div>
              <div class="row-line">
                <i class="fa-solid fa-receipt"></i>
                <div>
                  <div class="row-head">Recibo nº</div>
                  <div class="row-sub">
                  ${isNaoForneceu
          ? `<span class="pill pill-danger">Não forneceu</span>`
          : (v(L.recibo) || "—")
        }
                </div>
                </div>
                <div class="row-right">
                  <button
                    type="button"
                    class="icon-btn"
                    id="btnPrintIR"
                    data-act="ir-print"
                    title="Imprimir comprovante de IR"
                    aria-label="Imprimir comprovante de IR"
                  >
                    <i class="fa fa-print"></i>
                  </button>
                </div>
              </div>
              <div class="row-line no-icon">
                <div>
                  <div class="row-head">Anos anteriores</div>
                  <div class="row-sub">
                    <div class="year-pills">${pills || "—"}</div>
                  </div>
                </div>
              </div>

            `;
    })()}
        </div>


        <section class="card card-documentos span2 card--watermark" id="card-documentos">
          <div class="card-title">Documentos</div>
          <div class="card-sep"></div>
          <i class="fa-solid fa-file-lines wm-icon" aria-hidden="true"></i>
          <div class="doc-grid" id="doc-grid">
            <div class="field"><label><i class="fa-solid fa-id-card"></i> Validade CNH</label><span id="doc-cnh-validade">${v(
      cnhValDisplay
    )}</span></div>
            <div class="field"><label>Categoria</label><span>${v(
      f["categoriaCnh"] || f["categoria"]
    )}</span></div>
            <div class="field"><label>Registro nº</label><span>${v(
      f["registro"] || f["registroNumero"] || f["registroN"]
    )}</span></div>
            <div class="field"><label>CPF</label><span>${v(
      formatCpf(f["cpf"])
    )}</span></div>
          </div>
        </section>

        <div class="card veics span2 card--watermark" id="card-veiculos">
        <div class="card-title">Veículos</div>
        <div class="card-sep"></div>

        <i class="fa-solid fa-car wm-icon" aria-hidden="true"></i>

        ${veicsHTML}
      </div>

        ${pjmdCardHTML}

      </section>
    </div>`;

  const avatarEl = detailsEl.querySelector(".avatar-big");
  if (avatarEl && fotoUrl) {
    avatarEl.style.backgroundImage = `url('${fotoUrl}')`;
    avatarEl.style.backgroundSize = "cover";
    avatarEl.style.backgroundPosition = "center";
    avatarEl.style.backgroundRepeat = "no-repeat";
  }

  const btnPrint = document.getElementById("btnPrintIR");
  if (btnPrint) btnPrint.addEventListener("click", () => window.print());

  /* Habilita ações principais do card (Editar/Excluir) após montar os detalhes */
  (function enablePrimaryActions() {
    // Tente localizar um contêiner de ações do card, senão aplica no .details todo
    const scope =
      document.querySelector(".details .profile-actions") ||
      document.querySelector(".details");

    if (!scope) return;

    scope.querySelectorAll("button, .icon-btn, .btn").forEach((b) => {
      // não mexe nas ações das listas (veic/social/arma/pjmd/ir) — só no card
      if (b.closest("ul")) return;

      // remove atributos/estados que desabilitam o clique
      b.removeAttribute("disabled");
      b.setAttribute("aria-disabled", "false");
      b.classList?.remove("is-disabled", "disabled");
    });
  })();


  // ✅ destaca no painel interno (cpf, placa, endereço, email, etc.) quando houver busca ativa
  try {
    const q =
      (window.ATS?.state?.searchText ?? window.searchText ?? "").trim();
    if (q) window.atsHighlightDetails(detailsEl, q);
  } catch { }


  /* (se você usa o selo "Informações") */
  window.updateProfileSecretFlag?.();
}

// ====================================================================
//  [SEÇÃO] TOPBAR (Busca e Ações)
//   • #search: atualiza searchText e chama render()
//   • #btnEdit / #btnDelete: ações baseadas no selectedRe
// ====================================================================

function handleEdit(func) {
  if (!addMemberModal || !registerForm) return;

  console.log("[ATS] handleEdit() – abrindo modal para RE", func?.re);

  // Prefill do "Autorizado por" ao abrir o modal
  try {
    const selRe =
      typeof getSelectedRe === "function"
        ? getSelectedRe()
        : window.__ATS_SELECTED_RE || "";
    const arr = Array.isArray(window.all)
      ? window.all
      : Array.isArray(all)
        ? all
        : [];
    const fSel = arr.find((x) => String(x.re) === String(selRe));
    const val =
        fSel?.veicAutorizadoPor || "";
    const inp = document.getElementById("cartaoAutorizadoPor");
    if (inp) inp.value = val;
  } catch { }

  // Abre modal
  if (typeof window.openModal === "function") {
    window.openModal("add-member-modal");
  } else {
    addMemberModal.classList.add("show");
    addMemberModal.setAttribute("aria-hidden", "false");
  }

  // Modo edição
  registerForm.dataset.mode = "edit";
  registerForm.dataset.editRe = func.re || "";

  // Título
  try {
    const title = addMemberModal.querySelector(".modal-title");
    if (title) title.textContent = "Editar";
  } catch { }

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || "";
  };


  // ✅ RE (não pode abrir vazio no modo edição) - 10/01/2026 claytonnsoares@gmail.com
  setVal("re", normalizeReValue(func.re || ""));

  const reEl = document.getElementById("re");
  if (reEl) {
    reEl.readOnly = false;
    reEl.removeAttribute("disabled");
    applyReMask(reEl);
  }

  // ✅ Zera input de foto no EDIT (evita mandar a última foto sem querer)
  try {
    const fotoInputLocal = document.getElementById("foto");
    if (fotoInputLocal) fotoInputLocal.value = "";
  } catch { }



  // Preview de foto
  if (fotoPreview) {
    if (func.foto) {
      const bust = window.__ATS_FOTO_BUST?.[String(func.re)] || "";
      const url = `/uploads/${func.foto}${bust ? `?v=${bust}` : ""}`;
      fotoPreview.style.backgroundImage = `url('${url}')`;

      fotoPreview.style.backgroundSize = "cover";
      fotoPreview.style.backgroundPosition = "center";
      fotoPreview.style.backgroundColor = "transparent";
    } else {
      fotoPreview.style.backgroundImage = "none";
      fotoPreview.style.backgroundColor = "#e5e7eb";
    }
  }


  // Campos básicos — NOVO layout do modal
  // Identificação & Funcional
  setVal("nomeCompleto", func.nomeCompleto || func.nome || "");
  setVal("nomeGuerra", func.nomeGuerra || func.nome_guerra || "");
  setVal(
    "posto",
    func.posto ||
    func.postoGrad ||
    func.postoGraduacao ||
    func.posto_graduacao ||
    ""
  );

  // OPM Atual + Transferido/RPT + Data
(function fillOpmAtual() {
  const opmEl = document.getElementById("opmAtual");
  if (!opmEl) return;

  const raw =
    func.opmAtual ??
    func.opm ??
    func.rpt ??
    func.status ??
    "";

  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "")
      .replace(/[.\-ª]/g, "")
      .toLowerCase()
      .trim();

  const wanted = String(raw || "").trim();

  const opt = Array.from(opmEl.options).find(
    (o) => norm(o.value) === norm(wanted) || norm(o.textContent) === norm(wanted)
  );

  opmEl.value = opt ? opt.value : "";
  opmEl.dispatchEvent(new Event("change", { bubbles: true }));
})();

setVal("trfInfo", func.trfInfo || func.transferido || "");
setVal("trfData", func.trfData || "");

  // Demais campos que já existiam
  setVal("opm-origem", func["opm-origem"] || func.opmOrigem || "");
  setVal("data-inclusao", func["data-inclusao"]);
  setVal("nascimento", func["nascimento"]);
  setVal("idade", func["idade"]);
  setVal("endereco", func["endereco"]);
  setVal("bairro", func["bairro"]);
  setVal("cidade", func["cidade"]);
  setVal("telefone1", func["telefone1"]);
  setVal("telefone2", func["telefone2"]);
  setVal("laurea", func["laurea"]);
  setVal("emailPm", func["emailPm"] || func["email_pm"] || func["emailPM"] || func["email"] || "");
  setVal("emailParticular", func["emailParticular"] || func["email_particular"] || func["emailPessoal"] || "");
  setVal("ultimaPromocao", func["ultimaPromocao"]);
  setVal("sat", func["sat"]);
  setVal("conjugeNome", func["conjugeNome"]);
  setVal("orgaoPublico", func["orgaoPublico"] || "");

  const hidOrgao = document.getElementById("orgaoPublicoDetalhes");
  if (hidOrgao) hidOrgao.value = func["orgaoPublicoDetalhes"] || "";

  try { window.syncConjugeInfoButtonInForm?.(); } catch { }

  setVal("obs", func["obs"]);

  // Reaplica a lógica de obrigatório/opcional dos campos de transferência
  // com base no valor que veio do funcionário (EM, FT, RPT, Transferido)
  try {
    const opmSel = document.getElementById("opmAtual");
    if (opmSel) {
      opmSel.dispatchEvent(new Event("change", { bubbles: true }));
    }
  } catch { }

  // Telefones com máscara
  const t1 = document.getElementById("telefone1");
  const t2 = document.getElementById("telefone2");

  applyPhoneMask(t1);
  if (t1) t1.value = formatPhone(func["telefone1"]);
  applyPhoneMask(t2);
  if (t2) t2.value = formatPhone(func["telefone2"]);

  // CPF / Registro
  setVal("cpf", func["cpf"]);
  const cpfEl = document.getElementById("cpf");
  applyCpfMask(cpfEl);
  if (cpfEl) cpfEl.value = formatCpf(func["cpf"]);

  const regEl = document.getElementById("registro");
  applyDigitsOnly(regEl, 11);
  if (regEl)
    regEl.value = onlyDigits(
      func["registro"] || func["registroNumero"] || func["registroN"]
    ).slice(0, 11);

  // Documentos (CNH)
  setVal(
    "cnhValidade",
    toMonthValue(func["cnhValidade"] || func["validadeCnh"])
  );
  setVal("categoriaCnh", func["categoriaCnh"] || func["categoria"]);
  setVal(
    "registro",
    func["registro"] || func["registroNumero"] || func["registroN"]
  );

  // IR (simples)
  setVal("irEntregueEm", func["irEntregueEm"]);
  setVal("irRecebidoPor", func["irRecebidoPor"]);
  setVal("irRecibo", func["irRecibo"]);
  const irReciboEl = document.getElementById("irRecibo");
  applyIrReciboMask(irReciboEl);
  if (irReciboEl) irReciboEl.value = formatIrRecibo(func["irRecibo"]);

  // IR dinâmico (3 anos)
  (function fillIrDyn() {
    const irHidden = document.getElementById("irHidden");
    if (!irHidden) return;
    irHidden.innerHTML = "";

    const years = [];
    Object.keys(func || {}).forEach((k) => {
      const m = k.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
      if (m) years.push(m[1]);
    });

    const uniq = [...new Set(years)].sort((a, b) => b - a).slice(0, 3);

    uniq.forEach((y) => {
      const entregueEm = func[`ir${y}EntregueEm`] || "";
      const recebidoPor = func[`ir${y}RecebidoPor`] || "";
      const recibo =
        typeof onlyDigits === "function"
          ? onlyDigits(func[`ir${y}Recibo`] || "")
          : func[`ir${y}Recibo`] || "";

      // se está tudo vazio, não recria esse ano (foi deletado)
      if (!entregueEm && !recebidoPor && !recibo) return;

      writeIrHidden(y, {
        entregueEm,
        recebidoPor,
        recibo,
      });
    });

    window.refreshIrList?.();

    const btnAddIR = document.getElementById("btnAddIR");
    if (btnAddIR && !btnAddIR.__armed) {
      btnAddIR.addEventListener("click", window.addIrFromForm);
      btnAddIR.__armed = true;
    }
  })();

  // Material bélico básicos
  setVal("armaPMESP", func["armaPMESP"]);
  setVal("algema", func["algema"]);
  setVal("colete", func["colete"]);



  // IMPORTANTE:
  // Ao reconstruir os veículos no Editar, TODOS os campos precisam ser recriados,
  // incluindo CartaoEstac e CartaoVal.
  // Caso contrário o hidden perde esses valores e o submit apaga as validades.  
  // Veículos (hidden + lista)
  (function fillVeics() {
    const veicHidden = document.getElementById("veicHidden");
    if (!veicHidden) return;

    veicHidden.innerHTML = "";

    // 🔥 inclui também CartaoEstac/CartaoVal/CartaoNum ao reconstruir no Editar
    const FIELDS = [
      "Marca",
      "Modelo",
      "Cor",
      "Ano",
      "Placa",
      "Lic",
      "CartaoEstac",
      "CartaoVal",
      "CartaoNum",
    ];

    const indices = new Set();

    Object.keys(func || {}).forEach((k) => {
      const m = String(k).match(
        /^veic(\d+)(Marca|Modelo|Cor|Ano|Placa|Lic|CartaoEstac|CartaoVal|CartaoNum)$/
      );
      if (m) indices.add(Number(m[1]));
    });

    [...indices]
      .sort((a, b) => a - b)
      .forEach((i) => {
        FIELDS.forEach((name) => {
          const inp = document.createElement("input");
          inp.type = "hidden";
          inp.id = `veic${i}${name}`;
          inp.name = `veic${i}${name}`;
          inp.value = func[`veic${i}${name}`] || "";
          veicHidden.appendChild(inp);
        });
      });

    window.refreshVeicList?.();
    try { wireVehicleDatalists(); } catch { }
    try { applyDigitsOnly(document.getElementById("veicAno"), 4); } catch { }

    const btnAddVeic = document.getElementById("btnAddVeic");
    if (btnAddVeic && !btnAddVeic.__armed) {
      btnAddVeic.addEventListener("click", window.addVeicFromForm);
      btnAddVeic.__armed = true;
    }
  })();



  // Cartão de estacionamento (normaliza valor e habilita/limpa data)
  (function setCartaoEstac() {
    const v = String(func.veicCartaoEstac ?? "").toLowerCase();
    const normalized =
      v === "sim" || v === "true" || v === "1"
        ? "sim"
        : v === "nao" || v === "false" || v === "0"
          ? "nao"
          : "";
    const sel = document.getElementById("veicCartaoEstac");
    if (sel) sel.value = normalized;
    try {
      const dt = document.getElementById("veicCartaoVal");
      const on = normalized === "sim";
      if (dt) {
        dt.disabled = false;
        dt.readOnly = !on;
        dt.removeAttribute("required");
        if (!on) dt.value = "";
      }
    } catch { }
  })();

  // Armas
  populateArmasFromRecord(func);
  applyDigitsOnly(document.getElementById("armaCalibre"), 3);
  const btnAddArma = document.getElementById("btnAddArma");
  if (btnAddArma && !btnAddArma.__armed) {
    btnAddArma.addEventListener("click", window.addArmaFromForm);
    btnAddArma.__armed = true;
  }

  // PJMD
  (function fillPjmd() {
    const pjmdHidden = document.getElementById("pjmdHidden");
    const pjmdList = document.getElementById("pjmdList");
    if (!pjmdHidden) return;
    pjmdHidden.innerHTML = "";
    const idxs = new Set();
    Object.keys(func || {}).forEach((k) => {
      const m = k.match(/^pjmd(\d+)(Data|Proc|Num|Pun|Resumo)$/);
      if (m) idxs.add(Number(m[1]));
    });
    [...idxs]
      .sort((a, b) => a - b)
      .forEach((i) => {
        ["Data", "Proc", "Num", "Pun", "Resumo"].forEach((name) => {
          const inp = document.createElement("input");
          inp.type = "hidden";
          inp.id = `pjmd${i}${name}`;
          inp.name = `pjmd${i}${name}`;
          inp.value = func[`pjmd${i}${name}`] || "";
          pjmdHidden.appendChild(inp);
        });
      });
    if (pjmdList) pjmdList.innerHTML = "";
    window.refreshPjmdList?.();
    applyPjmdNumMask(document.getElementById("pjmdNum"));
    const btnAddPJ = document.getElementById("btnAddPJMD");
    if (btnAddPJ && !btnAddPJ.__armed) {
      btnAddPJ.addEventListener("click", window.addPjmdFromForm);
      btnAddPJ.__armed = true;
    }
  })();

  // Idade / capitalização
  const nascEl = document.getElementById("nascimento");
  const idadeEl = document.getElementById("idade");
  if (nascEl) {
    nascEl.removeAttribute("readonly");
    nascEl.removeAttribute("disabled");
    nascEl.type = "date";
  }
  if (nascEl && idadeEl) {
    nascEl.onchange = () => {
      idadeEl.value = calcAge(nascEl.value);
    };
    idadeEl.value = calcAge(nascEl.value);
  }
  const bairroEl = document.getElementById("bairro");
  if (bairroEl) bairroEl.value = capitalizePtBR(bairroEl.value);
  const cidadeEl = document.getElementById("cidade");
  if (cidadeEl) cidadeEl.value = capitalizePtBR(cidadeEl.value);
}

// expõe
if (typeof window !== "undefined") {
  window.handleEdit = window.handleEdit || handleEdit;
}

// API base usada no projeto (ajuste aqui se for diferente)
async function handleDelete(func) {
  try {
    if (!func || !func.re) {
      alert("Seleção inválida.");
      return;
    }

    if (!confirm(`Excluir o cadastro de ${func.nome || func.re}?`)) return;

    // ===== LIMPA INFORMAÇÕES CONFIDENCIAIS DESTE RE =====
    try {
      const onlyDigits = (s) => String(s || "").replace(/\D/g, "");
      const fullDigits = onlyDigits(func.re); // ex.: "1254555"
      const baseDigits =
        fullDigits.length > 6
          ? fullDigits.slice(0, -1) // ex.: "125455"
          : fullDigits;

      if (typeof window.clearSecret === "function") {
        // limpa pelas duas formas (FULL e BASE), independente de como foi salvo
        window.clearSecret(fullDigits);
        window.clearSecret(baseDigits);
      } else {
        // fallback: remove direto do localStorage
        try {
          localStorage.removeItem("secret:" + fullDigits);
        } catch { }
        try {
          localStorage.removeItem("secret:" + baseDigits);
        } catch { }
        try {
          window.dispatchEvent(
            new CustomEvent("secret-changed", {
              detail: { re: baseDigits, has: false },
            })
          );
        } catch { }
      }

      // também remove do roster do HUB (secret:hubRoster)
      try {
        const raw = localStorage.getItem("secret:hubRoster");
        const arr = JSON.parse(raw || "[]");
        if (Array.isArray(arr)) {
          const next = arr.filter(
            (x) =>
              String(x).trim() !== baseDigits &&
              String(x).trim() !== fullDigits
          );
          localStorage.setItem("secret:hubRoster", JSON.stringify(next));
        }
      } catch { }
    } catch (e) {
      console.warn(
        "[ATS] erro ao limpar anotações confidenciais do RE antes de excluir:",
        e
      );
    }
    // ===== FIM LIMPEZA CONFIDENCIAL =====

    const url = `${API}/${encodeURIComponent(func.re)}`;
const resp = await fetch(url, {
  method: "DELETE",
  credentials: "include",
});

    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      alert(data?.message || "Não foi possível excluir.");
      return;
    }

    // sucesso: tira da lista, limpa seleção e re-renderiza
    if (Array.isArray(window.all)) {
      window.all = window.all.filter((x) => String(x.re) !== String(func.re));
    }
    setSelectedRe(null);
    if (typeof loadList === "function") await loadList(); // se existir
    if (typeof render === "function") render();

    // força atualização visual dos escudos
    try {
      window.updateProfileSecretFlag?.();
    } catch { }
    try {
      window.dispatchEvent(
        new CustomEvent("secret-changed", { detail: { re: "*", has: false } })
      );
    } catch { }
  } catch (err) {
    console.error("[ATS] handleDelete", err);
    alert("Erro ao excluir.");
  }
}

// === Reabre detalhes imediatamente usando o retorno da API ou GETs por RE ===
async function reopenDetailsAfterSaveExact({ newRe, oldRe, saved }) {
  try {
    const onlyDigits = (s) => String(s || "").replace(/\D/g, "");
    const tryOpen = (fx) => {
      if (fx && typeof openDetails === "function") {
        openDetails(fx);
        return true;
      }
      return false;
    };

    // 1) se já veio o objeto salvo (saved), tenta abrir
    if (saved && tryOpen(saved)) return;

    // 2) tenta por newRe, depois por oldRe
    const key = onlyDigits(newRe) || onlyDigits(oldRe);
    if (!key) return;

    const url = `${API}/${encodeURIComponent(key)}`;
    const resp = await fetch(url).catch(() => null);
    if (!resp || !resp.ok) return;

    const fx = await resp.json().catch(() => null);
    if (fx) tryOpen(fx);
  } catch (err) {
    console.warn("[ATS] reopenDetailsAfterSaveExact", err);
  }
}


/* =================== FORM SUBMIT — CRIAR / EDITAR =================== */
// usa o registerForm já declarado no topo do arquivo

if (registerForm && !registerForm.__armedSubmitCadastro) {
  registerForm.__armedSubmitCadastro = true;

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    e.stopImmediatePropagation(); // 🔥 impede outros listeners duplicados

    const form = e.currentTarget;

    // ✅ garantir que rpt (select) entre no FormData (disabled não envia)
    try {
      const rptEl = document.querySelector('[name="rpt"]'); // id pode ser "opmAtual", mas name é rpt
      if (rptEl) rptEl.disabled = false;
    } catch { }

    // inferir modo com segurança + forçar EDIT se RE já existe
    let mode = (form.dataset.mode || "").toLowerCase();
    let editRe = form.dataset.editRe || "";

    const reInput = document.getElementById("re");
    const reVal = String(reInput?.value || "").trim();


    const reError = document.getElementById("re-error");

if (!isReComplete(reVal)) {
  if (reError) reError.style.display = "block";
  reInput?.classList.add("input-error");
  reInput?.focus();
  reInput?.select?.();
  return;
} else {
  if (reError) reError.style.display = "none";
  reInput?.classList.remove("input-error");
}


    const exists =
      Array.isArray(window.all) &&
      window.all.some((x) => String(x.re) === reVal);

    if (mode !== "edit" && exists) {
      mode = "edit";
      editRe = reVal;
      form.dataset.mode = "edit";
      form.dataset.editRe = reVal;
      reInput?.setAttribute("readonly", "readonly");
    }

    try {
      const selCE = document.getElementById("veicCartaoEstac");
      const dtCE = document.getElementById("veicCartaoVal");
      const isSim = String(selCE?.value || "").toLowerCase() === "sim";

      if (isSim && !dtCE?.value) {
        const ok = window.confirm(
          'Você marcou "Cartão de estacionamento = Sim", mas não informou a validade.\nDeseja salvar mesmo assim?'
        );
        if (!ok) return;
      }



      const fd = new FormData(form);

      const opmAtualVal = fd.get("rpt");
      if (!opmAtualVal) {
        alert("Selecione o campo OPM Atual antes de salvar.");
        document.getElementById("opmAtual")?.focus();
        return;
      }





      // =========================================================
      // VEÍCULOS — preservar Cartão/Validade sem apagar os outros
      // =========================================================
      const btnVeic = (typeof btnVeicEl === "function") ? btnVeicEl() : null;

      // Só existe "veículo atual" se eu estiver realmente editando um veículo.
      const currentIndex = btnVeic?.dataset?.editIndex
        ? Number(btnVeic.dataset.editIndex)
        : null;


      // 1) sincroniza Cartão Estac + Validade do veículo ATUAL para o hidden
      (function syncVeicCartaoHidden() {

        // Se não estou editando um veículo específico, NÃO sincroniza nada
        if (!currentIndex) return;

        const wrap = document.getElementById("veicHidden");
        if (!wrap) return;

        const setHidden = (name, value) => {
          let inp = wrap.querySelector(`input[name="${name}"]`);
          if (!inp) {
            inp = document.createElement("input");
            inp.type = "hidden";
            inp.name = name;
            wrap.appendChild(inp);
          }
          inp.value = String(value ?? "");
          fd.set(name, String(value ?? ""));
        };

        const estac = String(
          document.getElementById("veicCartaoEstac")?.value || ""
        ).toLowerCase();

        const val = String(
          document.getElementById("veicCartaoVal")?.value || ""
        );

        setHidden(`veic${currentIndex}CartaoEstac`, estac);
        setHidden(`veic${currentIndex}CartaoVal`, val);

      })();


      // 2) copia todos os inputs do veicHidden para o payload
      try {
        const hiddenWrap = document.getElementById("veicHidden");

        if (hiddenWrap) {
          hiddenWrap.querySelectorAll("input[name]").forEach((inp) => {

            const name = inp.getAttribute("name");
            if (!name) return;

            const v = String(inp.value ?? "");

            fd.set(name, v);

          });
        }

      } catch (e) {
        console.warn("[ATS] falha ao copiar #veicHidden para o FormData:", e);
      }





      // ✅ redundância: força rpt no payload mesmo se o select estiver fora do <form>
      try {
        const rptEl = document.querySelector('[name="rpt"]');
        if (rptEl) fd.set("rpt", String(rptEl.value ?? ""));
      } catch { }

      // ✅ garante envio de campos vazios
      const FORCE_EMPTY_KEYS = [
        // Material bélico
        "armaPMESP", "algema", "colete", "armasParticulares",
        // Documentos
        "cpf", "registro", "cnhValidade", "cnhCategoria",
        // IR
        "irEntregueEm", "irRecebidoPor", "irRecibo", "irAnosAnteriores",
        // PJMD / Justiça e Disciplina
        "pjmdProc", "pjmdNum", "pjmdPun", "pjmdData", "pjmdResumo", "pjmdBopm", "pjmdBopc",
        // Transferência
        "trfInfo", "trfData",
        // Veículos
        "veicPlaca", "veicModelo", "veicCor", "veicAno", "veicRenavam",

      ];

      for (const k of FORCE_EMPTY_KEYS) {
        if (!fd.has(k)) {
          const el = form.querySelector(`[name="${k}"]`);
          if (el) fd.set(k, String(el.value ?? ""));
        }
      }





      // ===== EMAILS =====
      try {
        const emailPm = String(fd.get("emailPm") || "").trim();
        const emailPart = String(fd.get("emailParticular") || "").trim();

        fd.set("emailPm", emailPm);
        fd.set("emailParticular", emailPart);
        fd.set("email", ""); // limpa legado
      } catch { }


      // ✅ Se saiu de "Transferido", limpa campos de transferência para não forçar status de volta
      try {
        const rptVal = String(fd.get("rpt") || "").trim();

        const norm = (s) =>
          String(s || "")
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();

        const isTransferido = norm(rptVal) === "transferido";

        if (!isTransferido) {
          // estes campos fazem o backend considerar "Transferido"
          fd.set("trfInfo", "");
          fd.set("trfData", "");

          // se você usa algum campo de "unidade de destino" no modal, limpe também
          // ajuste o name conforme seu HTML (ex.: "opmAtualDestino" ou "opmDestino" etc.)
          if (fd.has("opmDestino")) fd.set("opmDestino", "");
        }
      } catch { }



      // ============================
      // AJUSTE IR DINÂMICO — APAGAR ANOS REMOVIDOS
      // ============================
      try {
        const modeNow = (
          registerForm.dataset.mode ||
          mode ||
          ""
        ).toLowerCase();
        const reNow = (
          registerForm.dataset.editRe ||
          editRe ||
          reVal ||
          ""
        ).trim();

        if (modeNow === "edit" && reNow && Array.isArray(window.all)) {
          const only =
            typeof window.onlyDigits === "function"
              ? window.onlyDigits
              : (v) => String(v).replace(/\D+/g, "");

          // funcionário original antes do submit
          const orig = window.all.find(
            (x) => only(x?.re || "") === only(reNow)
          );

          if (orig) {
            // anos que existiam originalmente no JSON
            const origYears = [];
            Object.keys(orig || {}).forEach((k) => {
              const m = k.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
              if (m) origYears.push(m[1]);
            });
            const uniqOrig = [...new Set(origYears)];

            // anos que estão sendo enviados AGORA (depois dos deletes)
            const currYears = new Set();
            fd.forEach((v, k) => {
              const m = k.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
              if (m) currYears.add(m[1]);
            });

            // para cada ano que existia e NÃO está mais no form,
            // enviamos os três campos em branco para sobrescrever no backend
            uniqOrig.forEach((y) => {
              if (!currYears.has(y)) {
                ["EntregueEm", "RecebidoPor", "Recibo"].forEach((suf) => {
                  fd.set(`ir${y}${suf}`, "");
                });
              }
            });
          }
        }
      } catch (err) {
        console.warn("[ATS] ajuste IR dinâmico (limpar anos removidos)", err);
      }

      const _mode = (registerForm.dataset.mode || mode || "").toLowerCase();
      const _editRe = registerForm.dataset.editRe || editRe || reVal;

      const method = _mode === "edit" ? "PUT" : "POST";
      const url =
        _mode === "edit" ? `${API}/${encodeURIComponent(_editRe)}` : `${API}`;

      // se caiu em POST mas o RE já existe → força PUT
      if (method === "POST" && exists) {
        method = "PUT";
        url = `${API}/${encodeURIComponent(_editRe || reVal)}`;
      }

      console.log("[ATS] submit ->", method, url);


      // ✅ CACHE-BUST de foto (se o usuário selecionou uma nova foto)
      const fotoSelected = (() => {
        try {
          const f = fd.get("foto");
          return (f && typeof f === "object" && "size" in f && f.size > 0);
        } catch {
          return false;
        }
      })();


      let resp = await fetch(url, { method, body: fd });
      let data = await resp.json().catch(() => ({}));

      // se backend disse "RE já cadastrado." num POST, tentar PUT automático
      if (
        !resp.ok &&
        resp.status === 409 &&
        /RE já cadastrado/i.test(String(data?.message || "")) &&
        method === "POST"
      ) {
        const putUrl = `${API}/${encodeURIComponent(_editRe || reVal)}`;
        console.warn("[ATS] 409 no POST — refazendo como PUT:", putUrl);
        resp = await fetch(putUrl, { method: "PUT", body: fd });
        data = await resp.json().catch(() => ({}));
      }

      if (!resp.ok) {
        alert(data?.message || "Falha ao salvar.");
        return;
      }

      // sucesso: recarrega lista e reabre detalhes
      const newRe = data?.re || editRe;

      // ✅ Registra o bust ANTES de re-renderizar a lista
      if (fotoSelected) {
        window.__ATS_FOTO_BUST = window.__ATS_FOTO_BUST || {};
        window.__ATS_FOTO_BUST[String(newRe)] = Date.now();
      }

      // agora sim recarrega a lista (vai montar /uploads/... ?v=...)
      try {
        await loadList();
      } catch { }

      // ✅ garante que o novo cadastro apareça mesmo se houver filtro ativo
      try { window.searchText = ""; } catch { }
      try { window.activeStatus = "all"; } catch { }

      // ✅ força redesenho imediato da lista
      try {
        if (typeof rerenderMainList === "function") rerenderMainList();
        else if (typeof render === "function") render();
      } catch { }

      const currentRe = newRe;

      // ✅ garante re-render imediato da sidebar/lista (alguns fluxos não redesenham)
      try {
        if (typeof rerenderMainList === "function") rerenderMainList();
        else if (typeof render === "function") render();
      } catch { }


      // ✅ re-render do details precisa acontecer depois do modal fechar e do DOM estabilizar
      setTimeout(() => {
        // 1) força reconstrução real do painel
        try {
          window.setSelectedRe?.("");          // limpa primeiro
          window.setSelectedRe?.(currentRe);   // reaplica seleção
        } catch (e) {
          console.warn("[ATS] reselect pós-save falhou:", e);
        }

        // 2) ✅ Se o usuário mudou o "rpt/status" no modal, troca a aba ativa para combinar
        try {
          const rptVal = String(fd.get("rpt") || "").trim();
          if (rptVal) {
            const key = rptVal
              .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
              .toLowerCase()
              .trim();

            let next = key;
            if (key === "transferido" || key === "transferidos") next = "transferidos";
            if (key === "forca tatica" || key === "força tática") next = "ft";
            if (key === "1 cia" || key === "1ª cia" || key === "1cia") next = "1cia";
            if (key === "2 cia" || key === "2ª cia" || key === "2cia") next = "2cia";
            if (key === "3 cia" || key === "3ª cia" || key === "3cia") next = "3cia";
            if (key === "em") next = "em";

            window.activeStatus = next;

            // atualiza visual da topbar
            document
              .querySelectorAll(".topbar [data-role='status']")
              .forEach((b) => b.classList.remove("is-active", "active"));

            const btn =
              document.querySelector(`.topbar [data-key="${next}"][data-role="status"]`) ||
              document.querySelector(`.topbar [data-status="${next}"][data-role="status"]`);

            if (btn) btn.classList.add("is-active", "active");

            // re-render lista se existir
            if (typeof window.rerenderMainList === "function") window.rerenderMainList();
            else if (typeof window.render === "function") window.render();
          }
        } catch (e) {
          console.warn("[ATS] falha ao sincronizar aba após salvar:", e);
        }
      }, 0);


      // manter modo EDIT nas próximas abas (evita novo POST e "R.E já cadastrado")
      registerForm.dataset.mode = "edit";
      registerForm.dataset.editRe = newRe;

      // 🔑 TRANSIÇÃO CORRETA DE ESTADO
      setFormState(FORM_STATE.EDIT);


      // (opcional) trava o campo RE para não trocar no meio do fluxo
      document.getElementById("re")?.setAttribute("readonly", "readonly");

      reopenDetailsAfterSaveExact({ newRe, oldRe: editRe, saved: data });

      // === Salvar e manter modal aberto (navegação por abas robusta) ===
      const modalEl = document.getElementById("add-member-modal");

      // 1) tenta avançar via CONTROLES de abas (links/botões)
      const tabCtrls = Array.from(
        modalEl?.querySelectorAll(
          '.tab-link, .tab-btn, [role="tab"], [data-tab-target], [data-tab]'
        ) || []
      );

      // acha índice ativo por classe 'active' OU aria-selected="true"
      let activeCtrlIdx = tabCtrls.findIndex(
        (el) =>
          el.classList.contains("active") ||
          el.getAttribute("aria-selected") === "true"
      );

      if (activeCtrlIdx >= 0 && activeCtrlIdx < tabCtrls.length - 1) {
        // sinaliza: manter aberto
        registerForm.dataset.keepOpen = "true";

        // desmarca atual (quando aplicável)
        const curr = tabCtrls[activeCtrlIdx];
        try {
          curr.classList.remove("active");
          curr.setAttribute("aria-selected", "false");
        } catch { }

        // clica no PRÓXIMO controle para trocar a aba de forma nativa
        const nextCtrl = tabCtrls[activeCtrlIdx + 1];
        nextCtrl?.click?.();
        try {
          nextCtrl?.classList.add("active");
          nextCtrl?.setAttribute("aria-selected", "true");
        } catch { }

        // força o modal a permanecer aberto (se algum handler externo fechou)
        if (typeof window.openModal === "function") {
          window.openModal("add-member-modal");
        } else {
          modalEl?.classList.add("show");
          modalEl?.setAttribute("aria-hidden", "false");
        }
      } else {
        // 2) fallback: avançar via CONTEÚDO de abas (containers .tab)
        const tabPanes = Array.from(modalEl?.querySelectorAll(".tab") || []);
        const activePaneIdx = tabPanes.findIndex((el) =>
          el.classList.contains("active")
        );
        const isLastPane =
          activePaneIdx >= 0 && activePaneIdx === tabPanes.length - 1;

        // manter aberto se NÃO for a última
        registerForm.dataset.keepOpen = (!isLastPane).toString();

        if (activePaneIdx >= 0 && !isLastPane) {
          tabPanes[activePaneIdx].classList.remove("active");
          tabPanes[activePaneIdx + 1]?.classList.add("active");

          if (typeof window.openModal === "function") {
            window.openModal("add-member-modal");
          } else {
            modalEl?.classList.add("show");
            modalEl?.setAttribute("aria-hidden", "false");
          }
        } else {
          // última aba → fechar modal
          if (typeof closeModal === "function") {
            closeModal("add-member-modal");
          } else {
            modalEl?.classList.remove("show");
            modalEl?.setAttribute("aria-hidden", "true");
          }
        }
      }
    } catch (err) {
      console.error("[ATS] submit cadastro", err);
      alert("Erro ao salvar.");
    }

  }, true); // 🔥 usa capture para rodar antes dos outros

}

/* ===================== BUSCA ===================== */
if (search) {
  search.addEventListener("input", (e) => {
    searchText = e.target.value || "";
    render();
  });
}

updateActionIcons();

// ✅ Não chama initAuth/loadList automaticamente aqui.
// O fluxo de login fica no overlay e, após login, você dá reload.
try { window.ensureLoginOverlay?.(); } catch { }



// === PRINT: Cartão de Estacionamento (por veículo) ==================
// usa captura + stopPropagation para garantir disparo
document.addEventListener(
  "click",
  function atsPrintVeicHandler(ev) {
    const histBtn = ev.target.closest('[data-action="veic-card-history-all"]');
    if (histBtn) {
    
      ev.preventDefault();
      ev.stopPropagation();

      const re =
        typeof getSelectedRe === "function"
          ? getSelectedRe()
          : window.__ATS_SELECTED_RE || "";

      const list = Array.isArray(window.all)
        ? window.all
        : Array.isArray(all)
          ? all
          : [];

      const func = list.find((x) => String(x?.re) === String(re));
      if (!func) {
        alert("Selecione um funcionário.");
        return;
      }

      atsOpenAllVeicCardHistoryModal(func);
      return;
    }

    const btn = ev.target.closest('[data-action="print-veic"]');
    if (!btn) return;

    if (btn.__printing) return;
    btn.__printing = true;
    setTimeout(() => {
      btn.__printing = false;
    }, 0);

    ev.preventDefault();
    ev.stopPropagation();

    const idx = Number(
      btn.dataset.veicIndex || btn.getAttribute("data-veic-index") || "0"
    );
    if (!idx) return;

    const re =
      typeof getSelectedRe === "function"
        ? getSelectedRe()
        : window.__ATS_SELECTED_RE || "";

    const list = Array.isArray(window.all)
      ? window.all
      : Array.isArray(all)
        ? all
        : [];

    const func = list.find((x) => String(x?.re) === String(re));
    if (!func) {
      alert("Selecione um funcionário.");
      return;
    }

    const html = atsBuildParkingCardHTML(func, idx);

    const cartaoNum = String(
      func[`veic${idx}CartaoNum`] ||
      func[`veic${idx}Cartao`] ||
      func.veicCartaoNum ||
      func.veicCartao ||
      ""
    ).trim();

    window.ATSCARTAOATUAL = cartaoNum;

    atsOpenParkingPrint(html, `Cartao-${re}-V${idx}`);
  },
  true
);





function atsReadAllVeicCardHist(f) {
  try {
    const rows = [];

    Object.keys(f || {}).forEach((k) => {
      const m = k.match(/^veic(\d+)CartaoHist$/);
      if (!m) return;

      const i = Number(m[1]);
      const raw = f?.[k];
      if (!raw) return;

      let arr = [];
      try {
        arr = Array.isArray(raw) ? raw : JSON.parse(String(raw));
      } catch {
        arr = [];
      }
      if (!Array.isArray(arr)) return;

      const marca = String(f?.[`veic${i}Marca`] || "").trim();
      const modelo = String(f?.[`veic${i}Modelo`] || "").trim();
      const placa = String(f?.[`veic${i}Placa`] || "").trim().toUpperCase();
      const veiculo = [marca, modelo].filter(Boolean).join(" ") || `Veículo ${i}`;

      arr.forEach((item) => {
        rows.push({
          veicIndex: i,
          veiculo,
          placa,
          seq: String(item?.seq || "").padStart(2, "0"),
          numero: String(item?.numero || "").padStart(2, "0"),
          ano: item?.ano || "—",
          validade: item?.validade || "",
          autorizadoPor: item?.autorizadoPor || "—",
          status: String(item?.status || "").toLowerCase() === "ativo" ? "ATIVO" : "SUBSTITUÍDO",
        });
      });
    });

    return rows.sort((a, b) => {
      const as = `${String(a.ano || "")}-${a.seq}`;
      const bs = `${String(b.ano || "")}-${b.seq}`;
      return bs.localeCompare(as);
    });
  } catch {
    return [];
  }
}


function atsCloseVeicCardHistoryModal() {
  const modal = document.getElementById("veic-card-history-modal");
  if (!modal) return;

  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
  modal.style.display = "none";
}




function atsOpenAllVeicCardHistoryModal(f) {
  const modal = document.getElementById("veic-card-history-modal");
  const title = document.getElementById("veicCardHistoryTitle");
  const list = document.getElementById("veicCardHistoryList");

  if (!modal || !title || !list) {
    console.warn("[ATS] Modal de histórico não encontrado.", {
      modal: !!modal,
      title: !!title,
      list: !!list
    });
    return;
  }

  // garante topo da pilha
  if (modal.parentNode !== document.body) {
    document.body.appendChild(modal);
  }

  title.textContent = "Histórico de cartões do cadastro";

  const hist = atsReadAllVeicCardHist(f);

  list.innerHTML = hist.length
    ? hist.map((item) => {
        const validade =
          typeof formatDateBR === "function" && item?.validade
            ? formatDateBR(item.validade)
            : (item?.validade || "—");

        return `
          <div class="veic-card-hist-item">
            <div class="veic-card-hist-top">
              <span class="veic-card-hist-badge ${item.status === "ATIVO" ? "is-active" : ""}">${item.status}</span>
              <strong>Nº ${item.numero || "—"}</strong>
            </div>

            <div class="veic-card-hist-grid">
              <div><span class="muted">Veículo</span><b>${item.veiculo}</b></div>
              <div><span class="muted">Placa</span><b>${item.placa || "—"}</b></div>
              <div><span class="muted">Ano</span><b>${item.ano || "—"}</b></div>
              <div><span class="muted">Validade</span><b>${validade}</b></div>
              <div><span class="muted">Sequência</span><b>${item.seq || "—"}</b></div>
              <div><span class="muted">Autorizado por</span><b>${item.autorizadoPor || "—"}</b></div>
            </div>
          </div>
        `;
      }).join("")
    : `<div class="veic-card-hist-empty">Nenhum histórico de cartão para este cadastro.</div>`;

  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
  modal.style.display = "flex";
  modal.style.alignItems = "center";
  modal.style.justifyContent = "center";
  modal.style.zIndex = "999999";

  const panel = modal.querySelector(".modal-content");
  if (panel) {
    panel.style.display = "block";
    panel.style.position = "relative";
    panel.style.zIndex = "1000000";
  }

  if (!modal.__armedCloseHistory) {
    modal.addEventListener("click", (ev) => {
      if (ev.target === modal) {
        modal.classList.remove("show");
        modal.setAttribute("aria-hidden", "true");
        modal.style.display = "none";
      }
    });
    modal.__armedCloseHistory = true;
  }
}






// Renderiza QR do cartão quando abrimos a janela de impressão
function atsRenderParkingQr(cartaoNum) {
  try {
    if (!cartaoNum) return;
    const el = document.getElementById(`qr-area-${cartaoNum}`);
    if (!el) return;
    if (typeof QRCode === "function") {
      // usa a lib QRCode.js, se já estiver carregada
      new QRCode(el, {
        text: String(cartaoNum),
        width: 100,
        height: 100,
        margin: 0,
      });
    } else if (window.QRious) {
      const q = new window.QRious({ value: String(cartaoNum), size: 100 });
      el.appendChild(q.image);
    }
  } catch (e) {
    console.warn("[ATS] Falha ao renderizar QR do cartão:", e);
  }
}

// ======== INÍCIO DO ATSOPENPARKINGPRINT (substitui a função anterior) =============================
function atsOpenParkingPrint(innerHTML, title = "Cartao") {
  try {
    // Garante que usamos sempre o CSS completo do cartão
    let css = "";
    if (typeof atsParkingCardCSS === "function") {
      css = atsParkingCardCSS();
    } else {
      console.warn(
        "[ATS] atsParkingCardCSS não encontrado; usando CSS mínimo."
      );
      css = `
        body.pc-body {
          background: #ffffff;
          margin: 0;
          padding: 24px;
          font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
        }
        .pc-page {
          display: flex;
          justify-content: center;
          align-items: flex-start;
        }
      `;
    }

    // abre nova aba
    const w = window.open("", "_blank");
    if (!w) {
      alert(
        "O navegador bloqueou a nova aba. Libere pop-ups para este site para usar a impressão."
      );
      return;
    }

    // monta o HTML completo com CSS inline (garante que será aplicado)
    const html = `<!doctype html><html lang="pt-BR"><head>
        <meta charset="utf-8">
        <title>${title}</title>
        <meta name="viewport" content="width=device-width,initial-scale=1">

        <!-- biblioteca de QRCode disponível na ABA DE IMPRESSÃO -->
        <script src="/img/qrcode.min.js"></script>

        <style>
        ${css}
        </style>
        </head>
        <body class="pc-body">

          <div class="pc-page">
            ${innerHTML}
           <div class="print-bar">
              <button class="parking-print-main" onclick="window.print()" title="Imprimir / salvar PDF">
                🖨 Imprimir / salvar PDF
              </button>
            </div>


  <script>

    // função para desenhar o QR CODE na nova aba
    function atsRenderParkingQr(num){
      try{
        if(!num) return;
        var el = document.getElementById('qr-area-' + num);
        if(!el) return;

        if (window.QRCode) {
          new QRCode(el, {
            text: String(num),
            width: 100,
            height: 100,
            margin: 0
          });
        } else if (window.QRious) {
          var q = new QRious({ value: String(num), size: 100 });
          el.appendChild(q.image);
        }
      }catch(e){
        console.warn('[ATS] Falha ao renderizar QR:', e);
      }
    }

    // debug mínimo na nova aba
    try {
      console.log('[ATS Print] estilo injetado. style count:', document.querySelectorAll('style').length);
    } catch(e){}
  </script>
</body></html>`;

    w.document.open();
    w.document.write(html);
    w.document.close();

    // foca a janela de impressão
    try {
      w.focus();
    } catch (_) {
      /* ignore */
    }

    // dispara renderização do QR na nova aba
    try {
      if (window.ATSCARTAOATUAL) {
        w.addEventListener("load", () => {
          try {
            const fn = w.window.atsRenderParkingQr;
            if (typeof fn === "function") {
              fn(window.ATSCARTAOATUAL);
            } else {
              console.warn(
                "[ATS] atsRenderParkingQr não está definido na janela de impressão."
              );
            }
          } catch (e) {
            console.warn(
              "[ATS] erro ao chamar atsRenderParkingQr na janela de impressão (onload):",
              e
            );
          }
        });
      }
    } catch (e) {
      console.warn(
        "[ATS] erro ao armar listener de QR na janela de impressão:",
        e
      );
    }
  } catch (err) {
    console.error("[ATS] atsOpenParkingPrint erro:", err);
    alert(
      "Falha ao abrir a janela de impressão. Veja console para detalhes."
    );
  }
}

// ================= FIM do ATSOPENPARKINGPRINT ===================================

// Mapeia a patente/graduação do militar para um tema visual.
// tropa     = Soldado / Cabo  -> preto/chumbo
// subten    = 3º Sgt até Subtenente -> vinho/bordô
// oficial   = Aspirante a Coronel -> azul marinho
function getRankThemeColor(rankRaw) {
  const rank = String(rankRaw || "")
    .toLowerCase()
    .trim();

  const tropaKeywords = ["soldado", "sd", "cabo", "cb"];

  const subtenKeywords = [
    "3º sargento",
    "3o sargento",
    "3 sargento",
    "3º sgto",
    "3o sgto",
    "terceiro sargento",
    "2º sargento",
    "2o sargento",
    "2 sargento",
    "2º sgto",
    "2o sgto",
    "segundo sargento",
    "1º sargento",
    "1o sargento",
    "1 sargento",
    "1º sgto",
    "1o sgto",
    "primeiro sargento",
    "subtenente",
    "st",
    "sub tenente",
    "sub-tenente",
  ];

  const oficialKeywords = [
    "aspirante",
    "asp",
    "tenente",
    "1º tenente",
    "2º tenente",
    "1o tenente",
    "2o tenente",
    "capitão",
    "capitao",
    "cap",
    "major",
    "maj",
    "tenente-coronel",
    "tenente coronel",
    "tc",
    "ten cel",
    "coronel",
    "cel",
  ];

  const hasAny = (list) => list.some((k) => rank.includes(k));

  if (hasAny(tropaKeywords)) return "tropa"; // preto / chumbo
  if (hasAny(subtenKeywords)) return "subten"; // vinho
  if (hasAny(oficialKeywords)) return "oficial"; // azul marinho

  return "tropa";
}

// Versão alinhada ao mockup vertical (ESTACIONAMENTO / validade / QR)
function atsBuildParkingCardHTML(f, i) {
  try {
    const placa = (f[`veic${i}Placa`] || "").toUpperCase();
    const marca = (f[`veic${i}Marca`] || "").toUpperCase();
    const modelo = (f[`veic${i}Modelo`] || "").toUpperCase();
    const cor = (f[`veic${i}Cor`] || "").toUpperCase();

    const cartaoNum = String(
      f[`veic${i}CartaoNum`] ||
      f[`veic${i}Cartao`] ||
      f.veicCartaoNum ||
      f.veicCartao ||
      ""
    ).trim();

    const validadeRaw =
      f[`veic${i}CartaoVal`] ||          // ✅ principal
      f[`veic${i}CartaoValidade`] ||     // fallback
      f.veicCartaoVal ||
      f.veicCartaoValidade ||
      "";


    const nomeCondutor = f.nomeCompleto || f.nome || f.nomeCondutor || "—";

    const autorizado =
      f.veicAutorizadoPor || "";

    const posto = String(f.posto || f.graduacao || f.grad || "").trim();
    const themeCard =
      typeof getRankThemeColor === "function"
        ? getRankThemeColor(posto)
        : "tropa";

    return `
   <div class="pc-card-duplo">


  <!-- Cartão principal -->
  <div class="parking-card pc-card-final theme-${themeCard}">
    <div class="parking-header">
      <div class="pc-top-left">
        <span class="pc-top-title">ESTACIONAMENTO</span>
      </div>
      <div class="pc-top-right">
        <span class="pc-top-label">VALIDADE</span>
        <span class="pc-top-value">${formatPcValidade(validadeRaw)}</span>
      </div>
    </div>

    <div class="parking-body pc-card-body">
      <div class="pc-main-grid">
        <div class="pc-main-left">

          <div class="field">
            <span class="label">MARCA</span>
            <span class="value">${marca || "—"}</span>
          </div>

          <div class="field">
            <span class="label">MODELO</span>
            <span class="value">${modelo || "—"}</span>
          </div>

          <div class="field">
            <span class="label">PLACA</span>
            <span class="value">${placa || "—"}</span>
          </div>

          <div class="field pc-nome-field">
          <span class="label">NOME</span>
          <span class="value">${nomeCondutor}</span>
        </div>

        </div>
      </div>

      <!-- parte inferior: QRCode + NÚMERO lado a lado -->
      <div class="pc-bottom">
        <div id="qr-area-${cartaoNum}" class="qr-area"></div>

        <div class="pc-num-block">
          <div class="pc-num-label">NÚMERO</div>
          <div class="parking-number">${cartaoNum || "—"}</div>
        </div>
      </div>

      <!-- linha de separação do rodapé -->
      <div class="pc-footer-sep"></div>

      <!-- autorizador ocupando a largura inteira -->
      <div class="pc-footer-autor">
        <div class="autoriza">
          <small>Autorizador:</small>
          <div class="autor-name">${autorizado}</div>
        </div>
      </div>
    </div>
  </div>

  <!-- Cartão de orientações, colado ao lado -->
  <div class="parking-card pc-card-final pc-card-info theme-${themeCard}">
    <div class="parking-header">
      <div class="pc-top-left">
        <span class="pc-top-title">ATENÇÃO</span>
      </div>
    </div>

    <div class="parking-body pc-card-body pc-info-body">
      <p>Mantenha esse cartão sobre o painel do veículo ou pendurado no retrovisor.</p>
      <p>Apresente-o ao adentrar.</p>
      <p>Somente o condutor cadastrado poderá fazer uso do estacionamento.</p>
      <p>Estacionamento somente em local autorizado e de maneira correta.</p>
      <p>A velocidade máxima permitida é de 10 km/h e a preferência será sempre do pedestre.</p>
    </div>
  </div>

</div>



    `;
  } catch (err) {
    console.error("[ATS] atsBuildParkingCardHTML erro:", err);
    return `<div>Erro ao gerar cartão.</div>`;
  }
}

// Date helper
function atsFmtMMMYY(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (!Number.isNaN(d.getTime())) {
    const M = [
      "JAN",
      "FEV",
      "MAR",
      "ABR",
      "MAI",
      "JUN",
      "JUL",
      "AGO",
      "SET",
      "OUT",
      "NOV",
      "DEZ",
    ][d.getMonth()];
    const yy = String(d.getFullYear()).slice(-2);
    return `${M}/${yy}`;
  }
  return String(v)
    .trim()
    .toUpperCase()
    .replace(/\./g, "/")
    .replace(/-/g, "/");
}

// Embedded CSS – alinhado ao atsBuildParkingCardHTML atual
function atsParkingCardCSS() {
  return `


/* ===== container popup/print ===== */
.pc-body{
  background:#ffffff;
  margin:0;
  padding:32px 0;
  font-family:"Inter",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
  color:#111827;
  display:flex;
  justify-content:center;
}
.pc-page{
  display:flex;
  flex-direction:column;
  align-items:center;
  gap:16px;
  width:100%;
}

/* barra do botão na aba de impressão */
.print-bar{
  position:fixed;
  right:16px;
  top:16px;
  z-index:9999;
}

/* botão principal de imprimir, no estilo “cápsula” */
.parking-print-main{
  display:inline-flex;
  align-items:center;
  gap:8px;
  padding:10px 24px;
  border-radius:9999px;
  border:0;
  background:#020617;
  color:#ffffff;
  font-size:12px;
  font-weight:600;
  cursor:pointer;
  box-shadow:0 18px 32px rgba(15,23,42,0.35);
  white-space:nowrap;
}
.parking-print-main:hover{
  background:#020314;
}

/* ===== cartão base ===== */
.parking-card,
.pc-card-final{
  width:90mm;
  min-height:140mm;
  background:#fff;
  border:1px solid #dce1e8;
  border-radius:10px;
  box-shadow:0 18px 32px rgba(0,0,0,.08);
  display:flex;
  flex-direction:column;
  box-sizing:border-box;
  padding:16px;
  position:relative;
  color:#1f2937;
  overflow:hidden;
}

/* linha com MARCA e demais campos (VALIDADE foi para o topo) */
.pc-row-two{
  display:block;
}

/* apenas garante que MARCA não ganhe margem extra aqui */
.pc-row-two .field{
  margin-top:0;
}

/* container dos dois cartões */
.pc-card-duplo{
  display:flex;
  flex-direction:row;
  gap:0;
  align-items:stretch;
}

/* marca d’água bandeira */
.parking-card::before{
  content:"";
  position:absolute;
  top:80px;
  left:0;
  right:0;
  height:210px;
  opacity:2;
  background-image:url("/img/bandeira-sp-card.png");
  background-repeat:no-repeat;
  background-position:center;
  background-size:cover;
  pointer-events:none;
}

/* brasão abaixo da região do número */
.parking-card::after{
  content:"";
  position:absolute;
  top:200px;
  right:25px;
  width:90px;
  height:80px;
  background-image:url("/img/brazao.png");
  background-repeat:no-repeat;
  background-size:contain;
  background-position:center;
  opacity:0.6;
  pointer-events:none;
}

/* ========================= */
/* TOPO CARTÃO PRINCIPAL     */
/* ========================= */

/* ESTACIONAMENTO encostado na borda esquerda + VALIDADE à direita */

.parking-card.pc-card-final:not(.pc-card-info) .parking-header{
  display:flex;
  justify-content:space-between;
  align-items:flex-start;
  padding:0 0 4px 0;
  margin:0 0 12px 0;
  margin-left:-16px;
  width:calc(100% + 16px);
}

/* barra ESTACIONAMENTO com cantos retos */
.parking-card.pc-card-final:not(.pc-card-info) .pc-top-right{
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  gap:2px;
  margin-left:0;
  min-width:170px;
  text-align:center;
}
.parking-card.pc-card-final:not(.pc-card-info) .pc-top-label{
  font-size:11px;
  text-transform:uppercase;
  color:#6b7280;
  font-weight:700;
  text-align:center;
  width:100%;
}
.parking-card.pc-card-final:not(.pc-card-info) .pc-top-value{
  font-size:28px;
  font-weight:800;
  color:#0f2438;
  text-align:center;
  width:100%;
  line-height:1;
  letter-spacing:.5px;
}


/* ========================= */
/* TOPO CARTÃO PRINCIPAL     */
/* ========================= */

/* FRENTE: topo com ESTACIONAMENTO + VALIDADE */
.parking-card.pc-card-final:not(.pc-card-info) .parking-header{
  display:flex;
  justify-content:space-between;
  align-items:flex-start;
  padding:0 0 4px 0;
  margin:0 0 12px 0;
  margin-left:-16px;
  width:calc(100% + 16px);
}

/* tarja da frente */
.parking-card.pc-card-final:not(.pc-card-info) .pc-top-left{
  display:flex;
  align-items:center;
  justify-content:flex-start;
  padding:12px 14px;
  background:var(--pc-accent, #0b1f3f);
  color:#fff;
  border-radius:0;
  min-width:auto;
  flex:0 0 auto;
  max-width:55%;
}

/* título da frente */
.parking-card.pc-card-final:not(.pc-card-info) .pc-top-title{
  text-transform:uppercase;
  display:block;
  font-weight:700;
  letter-spacing:0.06em;
  font-size:14px;
  color:#fff;
}

/* validade isolada */
.parking-card.pc-card-final:not(.pc-card-info) .pc-top-right{
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  gap:2px;
  flex:1;
  min-width:0;
  margin-left:8px;
  text-align:center;
}

.parking-card.pc-card-final:not(.pc-card-info) .pc-top-label{
  font-size:11px;
  text-transform:uppercase;
  color:#6b7280;
  font-weight:700;
  text-align:center;
  width:100%;
}

.parking-card.pc-card-final:not(.pc-card-info) .pc-top-value{
  font-size:28px;
  font-weight:800;
  color:#0f2438;
  text-align:center;
  width:100%;
  line-height:1;
  letter-spacing:.5px;
  white-space:nowrap;
}

/* ========================= */
/* TOPO CARTÃO VERSO         */
/* ========================= */

.parking-card.pc-card-info .parking-header{
  display:block;
  margin:0 0 18px 0;
  padding:0;
  width:100%;
  margin-left:-16px;
  width:calc(100% + 32px);
}

.parking-card.pc-card-info .pc-top-left{
  display:flex;
  align-items:center;
  justify-content:center;
  width:100%;
  padding:12px 14px;
  background:var(--pc-accent, #0b1f3f);
  color:#fff;
  border-radius:0;
}

.parking-card.pc-card-info .pc-top-title{
  display:block;
  width:100%;
  text-align:center;
  text-transform:uppercase;
  font-weight:700;
  letter-spacing:0.06em;
  font-size:14px;
  color:#fff;
  position:relative;
  left:-8px;
}

.parking-card.pc-card-info .pc-top-right,
.parking-card.pc-card-info .pc-top-label,
.parking-card.pc-card-info .pc-top-value{
  display:none !important;
}

/* ========================= */
/* CORPO E RODAPÉ            */
/* ========================= */

.parking-body,
.pc-card-final .pc-card-body{
  padding:16px 4px 0;
  position:relative;
  z-index:1;
}

/* grid central: só a coluna esquerda */
.pc-main-grid{
  position:relative;
  display:block;
  margin-bottom:12px;
}

/* coluna esquerda linear */
.pc-main-left .field + .field{
  margin-top:14px;
}

/* rótulos/valores padrão */
.field .label{
  display:block;
  font-size:11px;
  font-weight:700;
  color:#6b7280;
  margin-bottom:4px;
  text-transform:uppercase;
}

.field .value{
  display:block;
  max-width:100%;
  white-space:normal;
  overflow:visible;
  text-overflow:clip;
  word-break:break-word;
  overflow-wrap:anywhere;
  font-size:20px;
  font-weight:700;
  color:#1f2937;
}

/* nome do condutor pode quebrar em até 2 linhas sem cortar */
.pc-main-left .field:last-child .value{
  line-height:1.15;
  min-height:2.3em;
}

/* bloco do número ao lado do QR */
.pc-num-block{
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  margin-left:28px;
}
.pc-num-label{
  font-size:12px;
  font-weight:700;
  color:#6b7280;
  margin-bottom:4px;
  text-transform:uppercase;
  text-align:center;
}
.parking-number{
  font-size:70px;
  font-weight:900;
  line-height:1.05;
  margin-left:0;
}

/* parte inferior: QR + NÚMERO lado a lado */
.pc-bottom{
  display:flex;
  justify-content:flex-start;
  align-items:center;
  gap:16px;
  margin-top:16px;
}

/* QR area */
.qr-area,
#parking-qr-canvas{
  width:110px;
  height:110px;
  background:#fff;
  padding:6px;
  box-shadow:0 1px 4px rgba(0,0,0,0.06);
}

/* linha de separação e autorizador */
.pc-footer-sep{
  margin-top:16px;
  border-top:1px solid #e5e7eb;
}
.pc-footer-autor{
  margin-top:10px;
}
.autoriza{
  text-align:right;
}
.autoriza small{
  display:block;
  font-size:9px;
  color:#374151;
  margin-bottom:4px;
}
.autor-name{
  font-weight:700;
  font-size:11px;
  color:#0f2438;
}

/* temas por graduação */
.theme-tropa{ --pc-accent:#111827; }
.theme-subten{ --pc-accent:#8b1d1d; }
.theme-oficial{ --pc-accent:#0f2a50; }

.theme-tropa .parking-number,
.theme-subten .parking-number,
.theme-oficial .parking-number{
  color:var(--pc-accent);
}

/* normaliza estilos */
.parking-card *{
  font-style:normal !important;
  font-variation-settings:"slnt" 0 !important;
}

/* impressão */
@media print{
  .parking-card,
  .pc-card-final{
    box-shadow:none;
    border-color:#cfd4dc;
  }
  .print-bar{ display:none; }
}

/* preserva cores na impressão */
*{
  -webkit-print-color-adjust:exact;
  print-color-adjust:exact;
}




`;
}

// === Helpers do Cartão de Estacionamento (limpos) ===================
function atsFmtMMMYY(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (!Number.isNaN(d.getTime())) {
    const M = [
      "JAN",
      "FEV",
      "MAR",
      "ABR",
      "MAI",
      "JUN",
      "JUL",
      "AGO",
      "SET",
      "OUT",
      "NOV",
      "DEZ",
    ][d.getMonth()];
    const yy = String(d.getFullYear()).slice(-2);
    return `${M}/${yy}`;
  }
  return String(v)
    .trim()
    .toUpperCase()
    .replace(/\./g, "/")
    .replace(/-/g, "/");
}

// Garante que modais fiquem no topo e com foco ao abrir
(function ensureModalsOnTop() {
  const toTop = (id, focusId) => {
    const m = document.getElementById(id);
    if (!m) return;
    // move para o fim do <body> (topo da pilha de render)
    if (m.parentNode !== document.body) document.body.appendChild(m);
    // exibe e foca
    m.classList.add("show");
    m.setAttribute("aria-hidden", "false");
    setTimeout(() => {
      (focusId
        ? document.getElementById(focusId)
        : m.querySelector("input,textarea,button")
      )?.focus();
    }, 0);
  };

  // Hotkey Ctrl+Alt+I (abre fluxo de autenticação)
  if (!window.__atsHotkeyInfoArmed) {
    window.__atsHotkeyInfoArmed = true;
    document.addEventListener("keydown", (ev) => {
      const key = (ev.key || "").toLowerCase();
      if (ev.ctrlKey && ev.altKey && key === "i") {
        ev.preventDefault();
        const sel =
          (typeof getSelectedRe === "function" && getSelectedRe()) || "";
        if (!sel) {
          alert("Selecione um funcionário primeiro.");
          return;
        }
        if (typeof window.openInfoAuth === "function") {
          window.openInfoAuth(); // usa o patch se existir
        } else {
          toTop("info-auth-modal", "infoAuthCpf");
        }
      }
    });
  }

  // Sempre que for abrir os modais por botão, use:
  window.openModal = function (id) {
    toTop(id, id === "info-auth-modal" ? "infoAuthCpf" : null);
  };
})();

// === Utilitário genérico para abrir relatórios HTML (popup + fallback) ===
function atsOpenHtmlReport(htmlString, title) {
  title = title || "relatorio";

  try {
    // 1) Tenta abrir em nova aba/janela
    const win = window.open("", title);

    if (win && win.document) {
      win.document.open();
      win.document.write(String(htmlString || ""));
      win.document.close();
      try {
        win.focus();
      } catch (_) { }
      return;
    }
  } catch (_) {
    // se cair aqui, provavelmente o navegador barrou
  }

  // 2) Fallback: abre o conteúdo na MESMA aba usando um Blob
  try {
    const blob = new Blob([String(htmlString || "")], {
      type: "text/html;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    window.location.href = url;
  } catch (e) {
    console.error("[ATS] Falha ao abrir relatório HTML:", e);
    alert(
      "Não foi possível abrir o relatório automaticamente.\n" +
      "Verifique o bloqueio de pop-ups ou tente novamente."
    );
  }
}

// listeners iniciais
const armaCalInit = document.getElementById("armaCalibre");
if (armaCalInit) applyDigitsOnly(armaCalInit, 3);
const btnAddArmaInit = document.getElementById("btnAddArma");
if (btnAddArmaInit && !btnAddArmaInit.__armed) {
  btnAddArmaInit.addEventListener("click", window.addArmaFromForm);
  btnAddArmaInit.__armed = true;
}

const pjmdNumInit = document.getElementById("pjmdNum");
if (pjmdNumInit) applyPjmdNumMask(pjmdNumInit);
const btnAddPJInit = document.getElementById("btnAddPJMD");
if (btnAddPJInit && !btnAddPJInit.__armed) {
  btnAddPJInit.addEventListener("click", window.addPjmdFromForm);
  btnAddPJInit.__armed = true;
}

// listeners iniciais — VEÍCULOS

wireVehicleDatalists();
applyDigitsOnly(document.getElementById("veicAno"), 4);
const btnAddVeicInit = document.getElementById("btnAddVeic");
if (btnAddVeicInit && !btnAddVeicInit.__armed) {
  btnAddVeicInit.addEventListener("click", window.addVeicFromForm);
  btnAddVeicInit.__armed = true;
}
/* ===================== INFORMAÇÕES CONFIDENCIAIS ===================== */
/* Atalho: Ctrl + Alt + I abre o fluxo de autenticação. 
 Após autenticar, abre o modal de Informações do funcionário selecionado. */

// ===== Autorização: CPFs permitidos (cole uma vez, substitua os exemplos) =====
const AUTHORIZED_CPFS = ["319.934.508-58", "401.828.048-36"];

// Normaliza para comparar só dígitos
const onlyDigitsAuth = (s) => String(s || "").replace(/\D/g, "");
const AUTH_CPFS_DIG = new Set(AUTHORIZED_CPFS.map(onlyDigitsAuth));

// Exemplo de verificação (use onde você valida o CPF de entrada):
function isCpfAuthorized(inputCpf) {
  const d = onlyDigitsAuth(inputCpf);
  // se quiser manter a validação formal, deixe a linha abaixo:
  // if (typeof cpfIsValid === "function" && !cpfIsValid(inputCpf)) return false;
  return AUTH_CPFS_DIG.has(d);
}

// === AUTENTICAÇÃO – listener de CLICK global (fecha só este bloco aqui) ===
document.addEventListener("click", (ev) => {
  try {
    const okBtn = ev.target.closest("#infoAuthOk");
    const cancelBtn = ev.target.closest("#infoAuthCancel");
    if (!okBtn && !cancelBtn) return;

    ev.preventDefault();

    if (cancelBtn) {
      closeModal("info-auth-modal");
      return;
    }

    const input = document.getElementById("infoAuthCpf");
    const cpf = input?.value || "";

    if (!cpfIsValid || !cpfIsValid(cpf)) {
      showError("CPF inválido.");
      return;
    }

    // sucesso: fecha auth e abre o modal de informações
    closeModal("info-auth-modal");
    openModal("info-modal");
    setTimeout(() => document.getElementById("infoText")?.focus(), 0);
  } catch (e) {
    console.error("Erro ao processar autenticação:", e);
    showError("Erro interno. Tente novamente.");
  }
}); // <-- FECHA APENAS o listener de CLICK


// arma ações da topbar com trava (não quebrar se a função não existir)
try {
  if (typeof armTopbarActionsOnce === "function") armTopbarActionsOnce();
} catch (e) {
  console.warn("[ATS] armTopbarActionsOnce()", e);
}

// garante o badge já na carga (se já tiver auth setado)
try { ensureAuthBadge(); } catch { }


// ==================== LOGOFF (Topbar) ====================
function ensureLogoutButton() {
  // preferir o container da direita (se existir), senão cai na .topbar
  const host =
    document.querySelector(".topbar-right") ||
    document.querySelector(".topbar");
  if (!host) return;

  // evita duplicar
  if (document.getElementById("btnLogout")) return;

  const btn = document.createElement("button");
  btn.id = "btnLogout";
  btn.type = "button";
  btn.textContent = "Sair";
  btn.style.cssText = `
    margin-left: 10px;
    padding: 6px 10px;
    border: 1px solid var(--border, #ddd);
    border-radius: 10px;
    background: #fff;
    cursor: pointer;
    font-weight: 600;
  `;

  btn.addEventListener("click", async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch { }
    // limpa estado local e trava UI até reautenticar
    window.__ATS_AUTH = { ok: false, role: null, username: null };
    document.documentElement.classList.add("ats-auth-lock");
    // recarrega para forçar /api/auth/me -> 401 -> overlay
    location.reload();
  });

  // adiciona o botão na topbar (caso não exista no HTML)
  host.appendChild(btn);
}


// ==================== AUTH BADGE (Topbar) ====================
function ensureAuthBadge() {
  // preferir o container da direita (se existir), senão cai na .topbar
  const host =
    document.querySelector(".topbar-right") ||
    document.querySelector(".topbar");
  if (!host) return;

  let badge = document.getElementById("atsAuthBadge");
  if (!badge) {
    badge = document.createElement("div");
    badge.id = "atsAuthBadge";
    badge.style.cssText = `
      margin-left: 10px;
      padding: 6px 10px;
      border: 1px solid var(--border, #ddd);
      border-radius: 999px;
      background: #fff;
      font-weight: 700;
      font-size: 12px;
      display: none;
      align-items: center;
      gap: 6px;
    `;
    badge.innerHTML = `👤 <span id="atsAuthBadgeText"></span>`;
    host.appendChild(badge);
  }

  const txt = badge.querySelector("#atsAuthBadgeText");
  const auth = window.__ATS_AUTH;

  if (auth?.ok && auth?.username) {
    if (txt) txt.textContent = `${auth.username} (${auth.role || "?"})`;
    badge.style.display = "inline-flex";
  } else {
    badge.style.display = "none";
  }
}


// chama uma vez na carga
try { ensureLogoutButton(); } catch { }
try { ensureAuthBadge(); } catch { }


// (opcional) rearmar se a topbar for trocada dinamicamente (versão segura)
try {
  const topbar = document.querySelector(".topbar");
  if (topbar) {
    let pending = false;

    const mo = new MutationObserver(() => {
      if (pending) return;
      pending = true;

      requestAnimationFrame(() => {
        pending = false;

        // Importante: idempotentes (não duplicar)
        try {
          if (typeof armTopbarActionsOnce === "function") armTopbarActionsOnce();
        } catch (e) {
          console.warn("[ATS] armTopbarActionsOnce()", e);
        }

        try { ensureLogoutButton(); } catch { }
        try { ensureAuthBadge(); } catch { }
      });
    });

    // 👇 NÃO usar subtree aqui (subtree causa loop fácil)
    mo.observe(topbar, { childList: true });
  }
} catch (e) {
  console.warn("[ATS] MutationObserver", e);
}


// PATCH: Modo Edição Controlada (UX Melhorado)

/* ========================================================
   PATCH — Projeto-ATS Modal de Cadastro (Visualizar / Editar)
   ======================================================== */

(function setupEditModeATS() {
  const modal = document.querySelector("#add-member-modal");
  const form = document.querySelector("#register-form");
  if (!modal || !form) return;


  const actionBox = document.createElement("div");
  actionBox.className = "edit-actions";
  actionBox.style.cssText = `
    display: none; gap: 8px; justify-content: flex-end;
    padding: 10px 0; border-top: 1px solid var(--border);
  `;
  actionBox.innerHTML = `
    <button type="submit" class="btn-save">
      <i class="fa-solid fa-check"></i> Salvar
    </button>
    <button type="button" class="btn-cancel">
      <i class="fa-solid fa-xmark"></i> Cancelar
    </button>
  `;
  form.appendChild(actionBox);

  const btnSave = actionBox.querySelector(".btn-save");
  const btnCancel = actionBox.querySelector(".btn-cancel");


  // Estados de modo
  let mode = "view"; // "view" ou "edit"
  const lockedFields = form.querySelectorAll("input, select, textarea");

  function applyMode(newMode) {
    mode = newMode;
    const isEdit = mode === "edit";

    lockedFields.forEach((el) => {
      if (["submit", "button", "hidden", "file"].includes(el.type)) return;

      const tag = (el.tagName || "").toLowerCase();
      const isSelect = tag === "select";

      if (isEdit) {
        el.removeAttribute("readonly");
        el.removeAttribute("disabled");
      } else {
        // nunca usar disabled no modo view, porque isso bagunça submit e leitura
        el.setAttribute("readonly", true);

        if (isSelect) {
          el.setAttribute("disabled", "disabled");
        } else {
          el.removeAttribute("disabled");
        }
      }
    });

    actionBox.style.display = isEdit ? "flex" : "none";

    // Ao trocar de modo, apenas limpamos qualquer marcação antiga
    highlightUnfilledFields();
  }

  // Agora a função respeita um “flag” no form: data-show-required
  function highlightUnfilledFields() {
    const showRequired = form.dataset.showRequired === "1";

    form.querySelectorAll("input, select, textarea").forEach((el) => {
      const isRequired = el.required || el.dataset.requiredSoft === "true";

      if (!isRequired) {
        el.classList.remove("unfilled");
        return;
      }

      if (!showRequired) {
        // Antes do usuário tentar salvar, não deixamos vermelho
        el.classList.remove("unfilled");
        return;
      }

      const val = (el.value || "").trim();
      el.classList.toggle("unfilled", !val);
    });
  }



  // Ao clicar em cancelar
  btnCancel.addEventListener("click", (e) => {
    e.preventDefault();
    // Recarrega valores do dataset (ou reabre o funcionário atual)
    if (typeof openDetails === "function" && window.selectedRe) {
      const fx = window.all?.find(
        (x) => window.onlyDigits(x?.re) === window.onlyDigits(window.selectedRe)
      );
      if (fx) openDetails(fx);
    }
    applyMode("view");
  });


  form.addEventListener("submit", (e) => {

    // 🔒 Readonly nunca salva (mesmo se tentar forçar submit)
    if (window.__ATS_AUTH?.role !== "admin") {
      e.preventDefault();
      e.stopImmediatePropagation();
      toast?.("🔒 Apenas admin pode salvar alterações.");
      return;
    }

    if (formState === FORM_STATE.VIEW) return;

    form.dataset.showRequired = "1";
    highlightUnfilledFields();

    setTimeout(() => {
      // 🔑 quem manda agora é o STATE, não o submit
      if (formState === FORM_STATE.VIEW) {
        applyMode("view");
      } else {
        applyMode("edit"); // mantém campos destravados
      }

      toast("✅ Alterações salvas com sucesso!");
    }, 300);
  });



  // CSS para campos incompletos
  const style = document.createElement("style");
  style.textContent = `
    input.unfilled, select.unfilled, textarea.unfilled {
      border-color: #dc2626 !important;
      background: #fef2f2 !important;
    }
    .edit-actions .btn-save {
      background: #16a34a; color: white; border: none;
      padding: 6px 12px; border-radius: 6px; cursor: pointer;
    }
    .edit-actions .btn-cancel {
      background: #e5e7eb; border: none; padding: 6px 12px;
      border-radius: 6px; cursor: pointer; color: #111;
    }
    .edit-actions .btn-save:hover { background: #15803d; }
    .edit-actions .btn-cancel:hover { background: #d1d5db; }
  `;
  document.head.appendChild(style);

  // Helper global para forçar o modo de visualização/edição
  // (usado no fluxo de NOVO cadastro)
  window.atsModalSetMode = function (newMode) {
    try {
      applyMode(newMode);
    } catch (e) {
      console.warn("[ATS] atsModalSetMode falhou:", e);
    }
  };

  // Inicialização padrão do helper
  applyMode("view");
})();

// =====================================================================
// PATCH: Corrige edição do cadastro
//  - Preenche Nome completo / Nome de Guerra no modal
//  - Ajusta "Cartão de estacionamento" conforme dados salvos
// =====================================================================
window.addEventListener("load", () => {
  try {
    const originalHandleEdit = window.handleEdit;
    if (typeof originalHandleEdit !== "function") {
      console.warn("[ATS patch] handleEdit ainda não está disponível.");
      return;
    }

    // evita aplicar o patch mais de uma vez
    if (originalHandleEdit.__atsPatchedNames) {
      return;
    }

    const patched = function patchedHandleEdit(f) {
      // chama o comportamento original
      originalHandleEdit(f);

      try {
        if (typeof window.atsModalSetMode === "function") {
          window.atsModalSetMode("edit");
        }
      } catch { }

      try {
        // ---------- Nome completo / Nome de Guerra ----------
        const fullName = f?.nomeCompleto ?? f?.nome_completo ?? f?.nome ?? "";

        const nomeGuerra = f?.nomeGuerra ?? f?.nome_guerra ?? "";

        const inpFull = document.getElementById("nomeCompleto");
        const inpGuerra = document.getElementById("nomeGuerra");

        if (inpFull) inpFull.value = fullName;
        if (inpGuerra) inpGuerra.value = nomeGuerra;

        // Atualiza título do modal com o nome ao EDITAR
        (function () {
          const titleEl = modal.querySelector(".modal-title");
          if (!titleEl) return;

          const fullName = (get("nomeCompleto")?.value || "").trim();
          const guerra = (get("nomeGuerra")?.value || "").trim();
          const display =
            fullName ||
            guerra ||
            f?.nomeCompleto ||
            f?.nome ||
            f?.nomeGuerra ||
            "";

          titleEl.textContent = display
            ? `Editar: ${display}`
            : "Editar cadastro";
        })();

        // ---------- Cartão de estacionamento ----------
        const sel = document.getElementById("veicCartaoEstac");
        const dt = document.getElementById("veicCartaoVal");
        const auth = document.getElementById("cartaoAutorizadoPor");

        if (sel || dt || auth) {
          let hasCard = f?.veicCartaoEstac ?? f?.cartaoEstac ?? null;
          let val = f?.veicCartaoVal ?? f?.cartaoValidade ?? "";
          let by = f?.veicAutorizadoPor ?? f?.cartaoAutorizadoPor ?? "";

          // tenta puxar dos veículos, se existirem
          if (Array.isArray(f?.veiculos)) {
            const v = f.veiculos.find(
              (x) =>
                (x?.cartaoEstac &&
                  String(x.cartaoEstac).toLowerCase() === "sim") ||
                x?.cartaoValidade ||
                x?.cartaoAutorizadoPor ||
                x?.autorizadoPor
            );

            if (v) {
              if (hasCard == null && v.cartaoEstac != null) {
                hasCard = v.cartaoEstac;
              }
              if (!val && v.cartaoValidade) {
                val = v.cartaoValidade;
              }
              if (!by && (v.cartaoAutorizadoPor || v.autorizadoPor)) {
                by = v.cartaoAutorizadoPor || v.autorizadoPor;
              }
            }
          }

          const isSim = String(hasCard || "").toLowerCase() === "sim";

          if (sel) {
            sel.value = isSim ? "Sim" : "Não";
          }
          if (dt) {
            dt.value = val || "";
          }
          if (auth) {
            auth.value =
              by || auth.value || "";
          }

          // reaplica a lógica de habilitar/desabilitar a validade
          try {
            if (typeof window.veicSyncCartaoValField === "function") {
              window.veicSyncCartaoValField();
            }
          } catch (e) {
            console.warn("[ATS patch] veicSyncCartaoValField falhou:", e);
          }
        }
      } catch (err) {
        console.warn(
          "[ATS patch handleEdit] erro ao preencher campos extras:",
          err
        );
      }
    };

    patched.__atsPatchedNames = true;
    window.handleEdit = patched;
  } catch (e) {
    console.warn("[ATS patch handleEdit] não foi possível aplicar:", e);
  }

  // Ajusta título e estado ao abrir "Novo cadastro"
  document.addEventListener("click", (ev) => {
    const btnNovo = ev.target.closest("#add-member-btn");
    if (!btnNovo) return;

    const modal = document.getElementById("add-member-modal");

    // 🔁 RESET FORÇADO DAS ABAS (Novo cadastro sempre começa na Tab 1)

    // 1) Desativa TODOS os controles de aba
    modal?.querySelectorAll(
      '.tab-link, .tab-btn, [role="tab"], [data-tab-target], [data-tab]'
    ).forEach((el) => {
      el.classList.remove("active");
      el.setAttribute("aria-selected", "false");
    });

    // 2) Desativa TODOS os painéis de aba
    modal?.querySelectorAll(".tab").forEach((el) => {
      el.classList.remove("active");
    });

    // 3) Ativa explicitamente a PRIMEIRA aba
    const firstTabCtrl = modal?.querySelector(
      '.tab-link, .tab-btn, [role="tab"], [data-tab-target], [data-tab]'
    );

    const firstTabPane = modal?.querySelector(".tab");

    firstTabCtrl?.classList.add("active");
    firstTabCtrl?.setAttribute("aria-selected", "true");
    firstTabCtrl?.click?.();

    firstTabPane?.classList.add("active");

    // 4) Estado correto
    setFormState(FORM_STATE.NEW);

    // 5) Título correto
    const titleEl = modal?.querySelector(".modal-title");
    if (titleEl) {
      titleEl.textContent = "Novo cadastro";
    }

    const reEl = document.getElementById("re");
    if (reEl) {
      reEl.readOnly = false;
      reEl.removeAttribute("disabled");
      reEl.value = "";
      applyReMask(reEl);
    }

  });

});

try {
  const reElBoot = document.getElementById("re");
  if (reElBoot) applyReMask(reElBoot);
} catch { }


// =========================================================
// FIX IR SELETIVO (só vazios → preserva preenchidos)
// =========================================================

// 1. DATA: YYYY-MM-DD → dd/mm/yyyy (sempre)
setInterval(() => {
  const orig = window.irformatDateBR;
  window.irformatDateBR = s => {
    if (!s) return '';
    const m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (orig ? orig(s) : s);
  };
}, 500);

// 2. RECIBO: SÓ SE VAZIO (preserva preenchidos)
setInterval(() => {
  // Hidden: só se vazio
  const hiddenRecibo = document.querySelector('#irHidden input[id*="ir2025Recibo"]');
  if (hiddenRecibo && !hiddenRecibo.value.trim()) {
    hiddenRecibo.value = 'Não fornecido';
  }

  // Card linha 3: só se vazio
  const rows = document.querySelectorAll('#card-ir .row-sub');
  if (rows.length === 4 && !rows[2].textContent.trim()) {
    rows[2].textContent = 'Não fornecido';
  }
}, 500);

// 3. Modal listener (intacto)
const modalEl = document.getElementById('irRecibo');
if (modalEl && !modalEl.irDefaultApplied) {
  modalEl.irDefaultApplied = true;
  modalEl.onblur = () => {
    if (!modalEl.value.trim()) modalEl.value = 'Não fornecido';
  };
  modalEl.onfocus = () => {
    if (modalEl.value === 'Não fornecido') modalEl.value = '';
  };
}

// =========================================================
// FIX IR TOTAL v2.1 - IIFE Completo (sem return ilegal)
// =========================================================
(function () {
  // trava para não duplicar
  if (window.IRFIXV4) return;
  window.IRFIXV4 = true;

  // ESTADO IR por funcionário (persistente)
  window.IR_STATES = window.IR_STATES || {};

  // Captura dados REAIS do #irList (fonte verdadeira)
  function captureRealIr() {
    const re =
      document
        .querySelector("aside.profile-card .pf-id, .profile-id")
        ?.textContent?.match(/\d{6,7}/)?.[0] || window.ATSSELECTEDRE;

    if (!re) return;

    const row = document.querySelector("#irList li.mini-item");
    if (row) {
      const spans = row.querySelectorAll("span");
      window.IR_STATES[re] = {
        year: row.querySelector("strong")?.textContent?.trim() || "2025",
        data: spans[0]?.textContent?.trim(),
        recebido: spans[1]?.textContent?.trim(),
        recibo: spans[2]?.textContent?.trim() || "Não fornecido",
      };
    }
  }

  // Observer captura estados reais
  const obs = new MutationObserver(captureRealIr);
  obs.observe(document.body, { childList: true, subtree: true });

  // HOOK iropenPrint - REPOE dados reais ANTES print
  const origPrint = window.iropenPrint;
  window.iropenPrint = function () {
    const re =
      window.getSelectedRe?.() ||
      window.ATSSELECTEDRE ||
      document
        .querySelector("aside.profile-card .pf-id")
        ?.textContent?.match(/\d{6,7}/)?.[0];

    if (re && window.IR_STATES[re]) {
      const state = window.IR_STATES[re];

      // Force hidden
      document
        .querySelector(`#irHidden input[id*="ir${state.year}Recibo"]`)
        ?.setAttribute("value", state.recibo);
      document
        .querySelector(`#irHidden input[id*="ir${state.year}RecebidoPor"]`)
        ?.setAttribute("value", state.recebido);
      document
        .querySelector(`#irHidden input[id*="ir${state.year}EntregueEm"]`)
        ?.setAttribute("value", state.data);

      // Force card visual
      const rows = document.querySelectorAll("#card-ir .row-sub");
      if (state.recibo) rows[2] && (rows[2].textContent = state.recibo);

      console.log(`🔄 IR RESTAURADO para ${re}:`, state);
    }

    return origPrint ? origPrint() : null;
  };

  // Boot: captura atuais
  setTimeout(captureRealIr, 500);
  setInterval(captureRealIr, 2000); // Mantém atualizado

  console.log("🔧 IR FIX v4 ATIVO - captura #irList → iropenPrint");
})();


// ===========================================================================
// [PESQUISAS] - Registro append-only (Solicitante = perfil / Agente = login)
// ===========================================================================
(function armPesquisas() {
  if (window.__ATS_PESQUISAS_ARMED__) return;
  window.__ATS_PESQUISAS_ARMED__ = true;

  const $ = (id) => document.getElementById(id);

  const SYSTEMS = [
    "Muralha",
    "Inteligência Web",
    "Infoseg",
    "Copom Online",
    "Infocrim",
    "Siopm Web",
  ];

  const RES_VEIC = [
    "IPVA (Vencido)",
    "Licenciamento",
    "Multas",
    "Roubado",
    "Furtado",
    "Localizado",
    "Renajud",
    "Bloqueio diversos",
    "Nada consta",
  ];

  let sistemas = [];
  let resVeic = [];

  function normalizeDigits(v) {
    return String(v || "").replace(/\D/g, "");
  }

  function getSolicitanteFromProfile() {
    const f = window.__ATS_CURRENT_PROFILE || null;
    if (!f) return null;

    const re = normalizeDigits(f.re);
    const nome =
      String(f.nomeCompleto || f.nome_completo || f.nomeCivil || f.nome || "").trim() ||
      String(f.nomeGuerra || f.nome_guerra || "").trim();

    // ✅ OPM do SOLICITANTE (perfil)
    const opmAtualEl = document.getElementById("detOpmAtual");
    const opmAtual =
      String(opmAtualEl?.textContent || "").trim() ||
      String(f.opmAtual || f.rpt || f.status || f.opm || "").trim();

    return { re, nome, opmAtual };
  }

  function getAgenteUsername() {
    // ✅ agente executante = username logado (RE sem dígito já deve ser)
    return normalizeDigits(window.__ATS_AUTH?.username || "");
  }

  function openModal(modal) {
    if (!modal) return;
    modal.removeAttribute("hidden");
    if (typeof window.openModal === "function") window.openModal(modal.id);
    else {
      modal.classList.add("show");
      modal.setAttribute("aria-hidden", "false");
    }
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove("show");
    modal.setAttribute("aria-hidden", "true");
    modal.setAttribute("hidden", "hidden");
  }

  function renderChips(container, arr, onRemove) {
    if (!container) return;
    container.innerHTML = "";
    arr.forEach((txt, idx) => {
      const chip = document.createElement("span");
      chip.textContent = txt;
      chip.style.cssText =
        "display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border:1px solid #e5e7eb;border-radius:999px;background:#fff;font-weight:700;";
      const x = document.createElement("button");
      x.type = "button";
      x.innerHTML = "&times;";
      x.style.cssText =
        "border:0;background:transparent;cursor:pointer;font-size:16px;line-height:1;color:#6b7280;";
      x.addEventListener("click", () => onRemove(idx));
      chip.appendChild(x);
      container.appendChild(chip);
    });
  }

  function applyTipoUI() {
    const tipo = String($("pesqTipo")?.value || "");
    const blockPessoa = $("pesqBlockPessoa");
    const blockVeic = $("pesqBlockVeic");

    if (blockPessoa) blockPessoa.style.display = (tipo === "Pessoa") ? "" : "none";
    if (blockVeic) blockVeic.style.display = (tipo === "Veículo") ? "" : "none";

    // required dinâmico (pessoa)
    const nome = $("pesqNome");
    if (nome) nome.required = (tipo === "Pessoa");

    // doc: se selecionou tipo, exige valor
    const docTipo = $("pesqDocTipo");
    const docValor = $("pesqDocValor");
    if (docValor) docValor.required = !!(docTipo && docTipo.value && tipo === "Pessoa");
  }



  async function loadHistory(solicitanteRe) {
    const tbody = document.getElementById("pesqHistoryBody");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="8">Carregando…</td></tr>`;

    const esc = (s) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // cut com variação (main/sub) + tooltip
    const cut = (text, cls = "cut") => {
      const t = String(text ?? "").trim();
      const safe = esc(t || "—");
      return `<span class="${cls}" title="${safe}">${safe}</span>`;
    };

    // Coluna Tipo (3): ícone + badge (usa seu CSS .ico + .tag)
    const renderTipoCell = (tipoRaw) => {
      const tipo = String(tipoRaw || "").trim();
      const ico = tipo === "Pessoa" ? "👤" : tipo === "Veículo" ? "🚗" : "📄";
      const tagClass =
        tipo === "Pessoa" ? "tag tag-pessoa" :
          tipo === "Veículo" ? "tag tag-veic" :
            "tag tag-doc";

      return `
      <td>
        <span class="ico" style="font-size:16px" aria-hidden="true">${ico}</span>
        <span class="${tagClass}" title="${esc(tipo)}">${esc(tipo || "—")}</span>
      </td>
    `;
    };

    // Regras de alerta (⚠)
    const isPessoaWarn = (res) => {
      const r = String(res || "").toLowerCase();
      return (
        r.includes("procurad") ||
        r.includes("criminal") ||
        r.includes("preso") ||
        r.includes("evadid") ||
        r.includes("medida cautelar") ||
        r.includes("adolescente infrator")
      );
    };

    const isVeicWarn = (resList) => {
      const txt = String((resList || []).join(" | ") || "").toLowerCase();
      return (
        txt.includes("multa") ||
        txt.includes("vencid") ||
        txt.includes("licenciamento")
      );
    };

    try {
      const r = await fetch(
        `/api/pesquisas?solicitanteRe=${encodeURIComponent(solicitanteRe)}&limit=50`,
        { credentials: "include", cache: "no-store" }
      );

      if (!r.ok) {
        tbody.innerHTML = `<tr><td colspan="8">Erro ao carregar histórico.</td></tr>`;
        return;
      }

      const list = await r.json().catch(() => []);
      if (!Array.isArray(list) || !list.length) {
        tbody.innerHTML = `<tr><td colspan="8">Sem registros.</td></tr>`;
        return;
      }

      tbody.innerHTML = list.map((p) => {
        const tipo = String(p?.tipo || "").trim();

        let data = String(p?.data || "").trim();

        if (data) {
          const d = new Date(data);
          if (!isNaN(d)) {
            const pad = (n) => String(n).padStart(2, "0");
            data = `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`;
          }
        }
        const hora = String(p?.hora || "").trim();
        const agente = String(p?.agent || p?.agente || "").trim();

        // Prisão (badge quando Sim/Não)
        const prisaoRaw = String(p?.prisao || "").trim().toLowerCase();
        let prisaoCell = `<span class="tag tag-no">—</span>`;
        if (prisaoRaw === "sim") prisaoCell = `<span class="tag tag-yes">Sim</span>`;
        else if (prisaoRaw === "não" || prisaoRaw === "nao") prisaoCell = `<span class="tag tag-no">Não</span>`;

        // colunas dinâmicas (4/5/6)
        let c1 = "—"; // Nome / Placa
        let c2 = "—"; // Documento / Marca
        let c3 = "—"; // Resultado / Modelo | Resultado(s)
        let warn = false;

        if (tipo === "Pessoa") {
          const nome = String(p?.pessoa?.nome || "").trim();

          const docTipo = String(p?.pessoa?.docTipo || "").trim();
          const docValor = String(p?.pessoa?.docValor || "").trim();
          const doc = (docTipo && docValor) ? `${docTipo}: ${docValor}` : "";

          const res = String(p?.resultadoPessoa || "").trim();

          c1 = nome || "—";
          c2 = doc || "—";
          c3 = res || "—";
          warn = isPessoaWarn(res);


        } else if (tipo === "Veículo") {
          const ve = p?.veiculo || {};

          // ✅ fallback (caso algum registro antigo tenha campos fora de veiculo)
          const placa = String(ve?.placa ?? p?.placa ?? "").trim();
          const marca = String(ve?.marca ?? p?.marca ?? "").trim();
          const modelo = String(ve?.modelo ?? p?.modelo ?? "").trim();

          // resultados podem vir como array (padrão) ou string (legado)
          const resArr = Array.isArray(p?.resultadoVeiculo)
            ? p.resultadoVeiculo.map(x => String(x || "").trim()).filter(Boolean)
            : (String(p?.resultadoVeiculo || "").trim()
              ? [String(p.resultadoVeiculo).trim()]
              : []);

          const resTxt = resArr.length ? resArr.join(", ") : "";

          c1 = placa || "—";  // Nome/Placa
          c2 = marca || "—";  // Documento/Marca

          // ✅ Modelo antes do Resultado
          // Ex.: "Civic | Multas, IPVA (vencido)"
          if (modelo && resTxt) c3 = `${modelo} | ${resTxt}`;
          else if (modelo) c3 = modelo;
          else if (resTxt) c3 = resTxt;
          else c3 = "—";
        }




        // Se warn, prefixa ⚠ na col6 (sem quebrar tooltip/ellipsis)
        const c3Shown = warn && c3 && c3 !== "—" ? `⚠ ${c3}` : c3;

        return `
        <tr>
          <td>${cut(data, "cut main")}</td>
          <td>${cut(hora, "cut main")}</td>

          ${renderTipoCell(tipo)}

          <td>${cut(c1, "cut main")}</td>
          <td>${cut(c2, "cut sub")}</td>
          <td>${cut(c3Shown, "cut sub")}</td>

          <td>${prisaoCell}</td>
          <td>${cut(agente, "cut")}</td>
        </tr>
      `;
      }).join("");

    } catch (err) {
      console.error("[ATS] loadHistory erro:", err);
      tbody.innerHTML = `<tr><td colspan="8">Erro inesperado.</td></tr>`;
    }
  }


  async function savePesquisa(e) {
    e.preventDefault();

    const solicitante = getSolicitanteFromProfile();
    if (!solicitante?.re) {
      alert("Selecione um policial (perfil) antes de registrar pesquisa.");
      return;
    }

    const data = $("pesqData")?.value || "";
    const hora = $("pesqHora")?.value || "";
    const motivo = $("pesqMotivo")?.value || "";
    const prisao = $("pesqPrisao")?.value || "";
    const tipo = $("pesqTipo")?.value || "";

    if (!data || !hora || !motivo || !prisao || !tipo) {
      alert("Preencha Data, Hora, Motivo, Prisão e Tipo.");
      return;
    }

    if (!sistemas.length) {
      alert("Selecione ao menos um sistema utilizado.");
      return;
    }

    const payload = {
      solicitante,
      data,
      hora,
      motivo,
      prisao,
      tipo,
      sistemas: sistemas.slice(),
      obs: ($("pesqObs")?.value || "").trim(),
    };

    // =======================
    // Pessoa / Veículo via ESTADO (split modals)
    // =======================

    // ✅ garante estado do alvo (evita null / undefined)
    window.__ATS_PESQ_TARGET =
      (window.__ATS_PESQ_TARGET && typeof window.__ATS_PESQ_TARGET === "object")
        ? window.__ATS_PESQ_TARGET
        : {};

    const st = window.__ATS_PESQ_TARGET;

    // helper: pega do estado, senão do DOM (fallback)
    const val = (id, fallback = "") => String($(id)?.value ?? fallback ?? "").trim();

    if (tipo === "Pessoa") {
      const p = (st.pessoa && typeof st.pessoa === "object") ? st.pessoa : {};

      const nome = String(p.nome ?? val("pesqNome")).trim();
      const vulgo = String(p.vulgo ?? val("pesqVulgo")).trim();
      const docTipo = String(p.docTipo ?? val("pesqDocTipo")).trim();
      const docValor = String(p.docValor ?? val("pesqDocValor")).trim();
      const resultadoPessoa = String(st.resultadoPessoa ?? val("pesqResPessoa")).trim();

      if (!nome) {
        alert("Em pesquisa de Pessoa, o Nome completo é obrigatório.");
        try { window.openPessoaModal?.(); } catch { }
        return;
      }
      if (!docTipo || !docValor) {
        alert("Em pesquisa de Pessoa, informe Documento e Número.");
        try { window.openPessoaModal?.(); } catch { }
        return;
      }
      if (!resultadoPessoa) {
        alert("Em pesquisa de Pessoa, selecione o Resultado.");
        try { window.openPessoaModal?.(); } catch { }
        return;
      }

      payload.pessoa = { nome, vulgo, docTipo, docValor };
      payload.resultadoPessoa = resultadoPessoa;
    }

    if (tipo === "Veículo") {
      const v = (st.veiculo && typeof st.veiculo === "object") ? st.veiculo : {};

      const res = Array.isArray(st.resultadoVeiculo)
        ? st.resultadoVeiculo.map(x => String(x || "").trim()).filter(Boolean)
        : [];

      if (!res.length) {
        alert("Em pesquisa de Veículo, selecione ao menos 1 Resultado (IPVA/LIC/Multas).");
        try { window.openVeicModal?.(); } catch { }
        return;
      }

      const placa = String(v.placa ?? val("pesqPlaca")).trim();
      const chassi = String(v.chassi ?? val("pesqChassi")).trim();
      const motor = String(v.motor ?? val("pesqMotor")).trim();
      const marca = String(v.marca ?? val("pesqMarca")).trim();
      const modelo = String(v.modelo ?? val("pesqModelo")).trim();
      const cor = String(v.cor ?? val("pesqCor")).trim();

      payload.veiculo = { placa, chassi, motor, marca, modelo, cor };
      payload.resultadoVeiculo = res.slice();
    }

    const btn = $("pesqSaveBtn");
    const oldText = btn ? btn.textContent : "";

    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Salvando...";
      }

      const r = await fetch("/api/pesquisas", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        alert(j?.error || "Falha ao salvar pesquisa.");
        return;
      }

      // =======================
      // Limpeza pós-salvar
      // =======================
      if ($("pesqTipo")) $("pesqTipo").value = "";
      if ($("pesqMotivo")) $("pesqMotivo").value = "";
      if ($("pesqPrisao")) $("pesqPrisao").value = "";
      if ($("pesqObs")) $("pesqObs").value = "";

      sistemas = [];
      renderChips($("pesqSistemaChips"), sistemas, (idx) => {
        sistemas.splice(idx, 1);
        renderChips($("pesqSistemaChips"), sistemas, () => { });
      });

      window.__ATS_PESQ_TARGET = {
        tipo: "",
        pessoa: null,
        veiculo: null,
        resultadoPessoa: "",
        resultadoVeiculo: [],
      };

      try {
        const row = $("pesqTargetRow");
        const sum = $("pesqTargetSummary");
        if (row) row.style.display = "none";
        if (sum) sum.textContent = "—";
      } catch { }

      try { applyTipoUI?.(); } catch { }

      await loadHistory(solicitante.re);

    } catch (err) {
      console.error("[ATS] Erro ao salvar pesquisa:", err);
      alert("Erro de rede ao salvar.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = oldText || "Salvar pesquisa";
      }
    }
  }


  function initModalOpen() {
    const modal = $("pesquisaModal");
    if (!modal) return;

    // abrir: delegação (porque o profile card é re-renderizado)
    document.addEventListener("click", async (ev) => {
      const btn = ev.target.closest("#btnPesquisasOpen");
      if (!btn) return;

      const solicitante = getSolicitanteFromProfile();
      if (!solicitante?.re) {
        alert("Selecione um policial na lista para abrir o registro de pesquisas.");
        return;
      }

      // header
      const solLine = $("pesqSolicitanteLine");
      if (solLine) solLine.textContent = `${solicitante.re} — ${solicitante.nome || "—"} — ${solicitante.opmAtual || "—"}`;

      const ag = getAgenteUsername();
      const agLine = $("pesqAgenteLine");
      if (agLine) agLine.textContent = ag || "—";

      // default data/hora (agora)
      const d = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      if ($("pesqData")) $("pesqData").value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      if ($("pesqHora")) $("pesqHora").value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

      // reset chips
      sistemas = [];
      renderChips($("pesqSistemaChips"), sistemas, (idx) => {
        sistemas.splice(idx, 1);
        renderChips($("pesqSistemaChips"), sistemas, () => { });
      });

      // reset estado do alvo
      window.__ATS_PESQ_TARGET = {
        tipo: "",
        pessoa: null,
        veiculo: null,
        resultadoPessoa: "",
        resultadoVeiculo: [],
      };

      // reset UI alvo
      try {
        const row = $("pesqTargetRow");
        const sum = $("pesqTargetSummary");
        if (row) row.style.display = "none";
        if (sum) sum.textContent = "—";
      } catch { }

      // tipo UI (se existir)
      try { applyTipoUI(); } catch { }

      openModal(modal);
      await loadHistory(solicitante.re);
    });

    // fechar
    const closer = () => closeModal(modal);
    modal.addEventListener("click", (ev) => { if (ev.target === modal) closer(); });
    modal.querySelector("[data-pesq-close]")?.addEventListener("click", closer);
    modal.querySelector("[data-pesq-cancel]")?.addEventListener("click", closer);

    // tipo change
    $("pesqTipo")?.addEventListener("change", () => {
      try { applyTipoUI(); } catch { }
    });

    // chips: sistemas
    $("pesqSistemaAdd")?.addEventListener("click", () => {
      const sel = $("pesqSistemaSel");
      const v = String(sel?.value || "").trim();
      if (!v) return;
      if (!SYSTEMS.includes(v)) return;
      if (!sistemas.includes(v)) sistemas.push(v);
      renderChips($("pesqSistemaChips"), sistemas, (idx) => {
        sistemas.splice(idx, 1);
        renderChips($("pesqSistemaChips"), sistemas, () => { });
      });
      if (sel) sel.value = "";
    });

    // submit
    $("pesqForm")?.addEventListener("submit", savePesquisa);
  }

  // ===== helper universal =====
  // garante $ mesmo se algum patch remover/alterar
  window.$ = window.$ || function $(id) { return document.getElementById(id); };


  // boot
  initModalOpen();
})();



// ================== [PESQUISAS] alvo em modais separados (Pessoa / Veículo) ==================
(function armPesquisaTargetSplitModals() {
  if (window.__ATS_PESQ_TARGET_SPLIT__) return;
  window.__ATS_PESQ_TARGET_SPLIT__ = true;

  // Estado do alvo (fica em memória enquanto o modal está aberto)
  window.__ATS_PESQ_TARGET = window.__ATS_PESQ_TARGET || {
    tipo: "",
    pessoa: null,
    veiculo: null,
    resultadoPessoa: "",
    resultadoVeiculo: []
  };

  const $ = (id) => document.getElementById(id);

  function showModal(id) {
    const m = $(id);
    if (!m) return;
    m.removeAttribute("hidden");
    if (typeof window.openModal === "function") window.openModal(id);
    else {
      m.classList.add("show");
      m.setAttribute("aria-hidden", "false");
    }
  }

  function closeModal(id) {
    const m = $(id);
    if (!m) return;
    m.classList.remove("show");
    m.setAttribute("aria-hidden", "true");
    m.setAttribute("hidden", "hidden");
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function renderTargetSummary() {
    const row = $("pesqTargetRow");
    const sum = $("pesqTargetSummary");
    const btn = $("pesqTargetEdit");
    const tipo = String($("pesqTipo")?.value || "").trim();

    if (!row || !sum || !btn) return;

    // Mostra barra somente para Pessoa/Veículo
    if (tipo !== "Pessoa" && tipo !== "Veículo") {
      row.style.display = "none";
      sum.textContent = "—";
      return;
      row.style.display = "";
      btn.textContent = tipo === "Pessoa"
        ? "Detalhes da Pessoa..."
        : "Detalhes do Veículo...";

    }

    row.style.display = "";
    btn.textContent = tipo === "Pessoa" ? "Detalhes da Pessoa…" : "Detalhes do Veículo…";

    if (tipo === "Pessoa") {
      const p = window.__ATS_PESQ_TARGET.pessoa || {};
      const nome = (p.nome || "").trim();
      const vulgo = (p.vulgo || "").trim();
      const docTipo = (p.docTipo || "").trim();
      const docValor = (p.docValor || "").trim();
      const res = (window.__ATS_PESQ_TARGET.resultadoPessoa || "").trim();

      const parts = [];
      if (nome) parts.push(`<b>${esc(nome)}</b>`);
      if (vulgo) parts.push(`vulgo: ${esc(vulgo)}`);
      if (docTipo && docValor) parts.push(`${esc(docTipo)}: ${esc(docValor)}`);
      if (res) parts.push(`resultado: ${esc(res)}`);

      sum.innerHTML = parts.length ? parts.join(" • ") : "Nenhum detalhe preenchido.";
      return;
    }

    if (tipo === "Veículo") {
      const v = window.__ATS_PESQ_TARGET.veiculo || {};

      const placa = (v.placa || "").trim();
      const modelo = (v.modelo || "").trim();
      const cor = (v.cor || "").trim();
      const marca = (v.marca || "").trim();
      const chassi = (v.chassi || "").trim();
      const motor = (v.motor || "").trim();


      const res = Array.isArray(window.__ATS_PESQ_TARGET.resultadoVeiculo)
        ? window.__ATS_PESQ_TARGET.resultadoVeiculo
        : [];

      const parts = [];
      if (placa) parts.push(`placa: <b>${esc(placa)}</b>`);
      if (marca) parts.push(`marca: ${esc(marca)}`);
      if (modelo) parts.push(`modelo: ${esc(modelo)}`);
      if (cor) parts.push(`cor: ${esc(cor)}`);
      if (chassi) parts.push(`chassi: ${esc(chassi)}`);
      if (motor) parts.push(`motor: ${esc(motor)}`);
      if (res.length) parts.push(`resultado: ${esc(res.join(", "))}`);

      sum.innerHTML = parts.length ? parts.join(" • ") : "Nenhum detalhe preenchido.";

      return;
    }
  }


  // ====== PESQUISA: garante estado global (GLOBAL no window) ======
  window.ensurePesqTarget = window.ensurePesqTarget || function ensurePesqTarget() {
    if (!window.__ATS_PESQ_TARGET || typeof window.__ATS_PESQ_TARGET !== "object") {
      window.__ATS_PESQ_TARGET = {};
    }

    const t = window.__ATS_PESQ_TARGET;

    if (typeof t.tipo !== "string") t.tipo = "";
    if (!t.pessoa || typeof t.pessoa !== "object") t.pessoa = null;
    if (!t.veiculo || typeof t.veiculo !== "object") t.veiculo = null;

    if (typeof t.resultadoPessoa !== "string") t.resultadoPessoa = "";
    if (!Array.isArray(t.resultadoVeiculo)) t.resultadoVeiculo = [];

    return t;
  };


  // ======= MODAL PESSOA =======
  function openPessoaModal() {
    const p = window.__ATS_PESQ_TARGET.pessoa || {};
    if ($("pesqNome")) $("pesqNome").value = p.nome || "";
    if ($("pesqVulgo")) $("pesqVulgo").value = p.vulgo || "";
    if ($("pesqDocTipo")) $("pesqDocTipo").value = p.docTipo || "";
    if ($("pesqDocValor")) $("pesqDocValor").value = p.docValor || "";
    if ($("pesqResPessoa")) $("pesqResPessoa").value = window.__ATS_PESQ_TARGET.resultadoPessoa || "";

    showModal("pesqPessoaModal");
    setTimeout(() => { try { $("pesqNome")?.focus(); } catch { } }, 50);
  }

  function closePessoaModal() {
    closeModal("pesqPessoaModal");
  }



  // ======= MODAL VEÍCULO =======

  function fillPesqResVeicOptions() {
    const sel = $("pesqResVeicSel");
    if (!sel) return;

    const options = [
      "IPVA (Vencido)",
      "Licenciamento",
      "Multas",
      "Roubado",
      "Furtado",
      "Localizado",
      "Renajud",
      "Bloqueio diversos",
      "Nada consta"
    ];

    const current = Array.from(sel.options).map(o => o.value);
    const expected = ["", ...options];

    const same =
      current.length === expected.length &&
      current.every((v, i) => v === expected[i]);

    if (same) return;

    sel.innerHTML =
      `<option value="">—</option>` +
      options.map(v => `<option value="${v}">${v}</option>`).join("");
  }


  function renderVeicChips() {
    const box = $("pesqResVeicChips");
    if (!box) return;

    const arr = Array.isArray(window.__ATS_PESQ_TARGET.resultadoVeiculo)
      ? window.__ATS_PESQ_TARGET.resultadoVeiculo
      : [];

    box.innerHTML = arr.map((v, idx) => `
    <span style="display:inline-flex; align-items:center; gap:6px; padding:4px 8px; border:1px solid #e5e7eb; border-radius:999px; font-size:12px;">
      ${esc(v)}
      <button type="button" data-veic-chip="${idx}" style="border:0;background:transparent;cursor:pointer;opacity:.7;">✕</button>
    </span>
  `).join("");
  }



  // ✅ helper: preencher datalist com sugestões (marca/modelo/etc.)
  // precisa existir antes de openVeicModal() usar
  function fillDatalist(el, values) {
    if (!el) return;
    el.innerHTML = (values || [])
      .map(v => `<option value="${String(v).replace(/"/g, "&quot;")}"></option>`)
      .join("");
  }


  // ✅ fallback: se não carregaram o dicionário externo, usa o interno (MODELOS_BR)
  (function ensureVeicDict() {
    if (window.__ATS_VEIC_DICT__ && Object.keys(window.__ATS_VEIC_DICT__).length) return;

    // Se você tem um dict interno tipo MODELOS_BR (marca -> [modelos])
    if (typeof MODELOS_BR !== "undefined" && MODELOS_BR && typeof MODELOS_BR === "object") {
      window.__ATS_VEIC_DICT__ = MODELOS_BR;
      return;
    }

    // fallback final: pelo menos não quebra (fica vazio mesmo)
    window.__ATS_VEIC_DICT__ = window.__ATS_VEIC_DICT__ || {};
  })();



  function getAllMarcas() {
    return Object.keys(window.__ATS_VEIC_DICT__ || {}).sort((a, b) => a.localeCompare(b));
  }

  function getModelosForMarca(marca) {
    marca = String(marca || "").trim();
    const dict = window.__ATS_VEIC_DICT__ || {};
    if (dict[marca]) return dict[marca].slice();
    return [];
  }

  // =======================
  // Dropdown profissional
  // =======================
  function ddRender(ddEl, items, onPick) {
    if (!ddEl) return;

    ddEl.innerHTML = (items || [])
      .map(v => `<div class="it" data-v="${String(v).replace(/"/g, '&quot;')}">${String(v)}</div>`)
      .join("");

    ddEl.hidden = !items || !items.length;

    ddEl.onclick = (e) => {
      const it = e.target.closest(".it");
      if (!it) return;
      const v = it.getAttribute("data-v") || "";
      onPick(v);
      ddEl.hidden = true;
    };
  }

  function ddPositionUnderInput(inputEl, ddEl) {
    if (!inputEl || !ddEl) return;
    ddEl.style.width = (inputEl.offsetWidth ? (inputEl.offsetWidth + "px") : "100%");
  }

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function ddFilter(list, q) {
    const nq = norm(q);
    if (!nq) return list.slice(0, 200);
    return list.filter(v => norm(v).includes(nq)).slice(0, 200);
  }

  function armMarcaModeloDropdownOnce() {
    const marcaEl = $("pesqMarca");
    const modeloEl = $("pesqModelo");
    const ddMarca = document.getElementById("pesqMarcaDD");
    const ddModelo = document.getElementById("pesqModeloDD");

    if (!marcaEl || !modeloEl || !ddMarca || !ddModelo) return;
    if (marcaEl.__armedDD) return;

    const marcasAll = getAllMarcas();

    const showMarca = () => {
      ddPositionUnderInput(marcaEl, ddMarca);
      ddRender(ddMarca, ddFilter(marcasAll, marcaEl.value), (v) => {
        marcaEl.value = v;
        // ao trocar marca, limpa modelo e abre lista filtrada de modelos
        modeloEl.value = "";
        showModelo();
      });
      ddMarca.hidden = false;
    };

    const showModelo = () => {
      const marca = String(marcaEl.value || "").trim();
      const modelos = getModelosForMarca(marca);

      ddPositionUnderInput(modeloEl, ddModelo);
      ddRender(ddModelo, ddFilter(modelos, modeloEl.value), (v) => {
        modeloEl.value = v;
      });
      ddModelo.hidden = false;
    };

    marcaEl.addEventListener("focus", showMarca);
    marcaEl.addEventListener("input", showMarca);

    modeloEl.addEventListener("focus", showModelo);
    modeloEl.addEventListener("input", showModelo);

    // clique fora fecha
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#pesqMarca") && !e.target.closest("#pesqMarcaDD")) ddMarca.hidden = true;
      if (!e.target.closest("#pesqModelo") && !e.target.closest("#pesqModeloDD")) ddModelo.hidden = true;
    });

    marcaEl.__armedDD = true;
  }

  // =======================
  // MODAL VEÍCULO
  // =======================
  function openVeicModal() {
    const t = ensurePesqTarget();
    const v = (t.veiculo = (t.veiculo && typeof t.veiculo === "object") ? t.veiculo : {});

    if ($("pesqPlaca")) $("pesqPlaca").value = v.placa || "";
    if ($("pesqChassi")) $("pesqChassi").value = v.chassi || "";
    if ($("pesqMotor")) $("pesqMotor").value = v.motor || "";
    if ($("pesqCor")) $("pesqCor").value = v.cor || "";

    // ✅ Marca/Modelo são INPUT + dropdown (não select)
    if ($("pesqMarca")) $("pesqMarca").value = v.marca || "";
    if ($("pesqModelo")) $("pesqModelo").value = v.modelo || "";

    // 🆕 carrega observações
    if ($("pesqVeicObs")) $("pesqVeicObs").value = v.obs || "";

    // garante opções do select "Resultado (veículo)"
    try { fillPesqResVeicOptions(); } catch { }

    renderVeicChips();

    // ✅ arma o dropdown profissional (uma vez)
    armMarcaModeloDropdownOnce();

    showModal("pesqVeicModal");
    setTimeout(() => { try { $("pesqPlaca")?.focus(); } catch { } }, 50);
  }



  function closeVeicModal() {
    try {
      const t = ensurePesqTarget();
      const v = (t.veiculo = (t.veiculo && typeof t.veiculo === "object") ? t.veiculo : {});
      const obsEl = $("pesqVeicObs");
      if (obsEl) v.obs = String(obsEl.value || "").trim();
    } catch (e) {
      console.warn("[ATS] falha ao salvar obs do veículo:", e);
    }
    closeModal("pesqVeicModal");
  }




  // ======= Wiring (delegação) =======
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-pesq-pessoa-close]") || e.target.closest("[data-pesq-pessoa-cancel]")) {
      closePessoaModal();
      return;
    }
    if (e.target.closest("[data-pesq-veic-close]") || e.target.closest("[data-pesq-veic-cancel]")) {
      closeVeicModal();
      return;
    }

    const chipBtn = e.target.closest("[data-veic-chip]");
    if (chipBtn) {
      const idx = parseInt(chipBtn.getAttribute("data-veic-chip"), 10);
      const arr = Array.isArray(window.__ATS_PESQ_TARGET.resultadoVeiculo)
        ? window.__ATS_PESQ_TARGET.resultadoVeiculo
        : [];

      if (Number.isFinite(idx) && idx >= 0 && idx < arr.length) {
        const next = arr.slice();
        next.splice(idx, 1);
        window.__ATS_PESQ_TARGET.resultadoVeiculo = next;
        renderVeicChips();
      }
      return;
    }
  });

  // Tipo mudou → mostra/oculta barra de detalhes + atualiza contexto
  const tipoSel = $("pesqTipo");
  if (tipoSel && !tipoSel.__armedSplit) {
    tipoSel.addEventListener("change", () => {
      const tipo = String(tipoSel.value || "").trim();
      window.__ATS_PESQ_TARGET.tipo = tipo;

      // ✅ atualiza a barra/resumo
      renderTargetSummary();

      // ✅ UX: escolheu Pessoa/Veículo → abre modal automaticamente
      if (tipo === "Pessoa") {
        openPessoaModal();
        return;
      }
      if (tipo === "Veículo") {
        openVeicModal();
        return;
      }
    });

    tipoSel.__armedSplit = true;
  }

  // Botão "Detalhes…"
  const targetBtn = $("pesqTargetEdit");
  if (targetBtn && !targetBtn.__armedSplit) {
    targetBtn.addEventListener("click", () => {
      const tipo = String($("pesqTipo")?.value || "").trim();
      if (tipo === "Pessoa") openPessoaModal();
      else if (tipo === "Veículo") openVeicModal();
    });
    targetBtn.__armedSplit = true;
  }

  // Submit do modal pessoa → salva no estado
  const formPessoa = $("pesqPessoaForm");
  if (formPessoa && !formPessoa.__armedSplit) {
    formPessoa.addEventListener("submit", (e) => {
      e.preventDefault();

      const nome = ($("pesqNome")?.value || "").trim();
      if (!nome) {
        alert("Informe o nome completo da pessoa.");
        try { $("pesqNome")?.focus(); } catch { }
        return;
      }

      window.__ATS_PESQ_TARGET.pessoa = {
        nome,
        vulgo: ($("pesqVulgo")?.value || "").trim(),
        docTipo: ($("pesqDocTipo")?.value || "").trim(),
        docValor: ($("pesqDocValor")?.value || "").trim()
      };

      window.__ATS_PESQ_TARGET.resultadoPessoa = ($("pesqResPessoa")?.value || "").trim();

      closePessoaModal();
      renderTargetSummary();
    });

    formPessoa.__armedSplit = true;
  }


  // garante estado do alvo (não deixa null/undefined)
  window.__ATS_PESQ_TARGET = (window.__ATS_PESQ_TARGET && typeof window.__ATS_PESQ_TARGET === "object")
    ? window.__ATS_PESQ_TARGET
    : {};



  // Botão + resultado veículo (ÚNICO)
  const addResVeic = $("pesqResVeicAdd");
  if (addResVeic && !addResVeic.__armedSplit) {
    addResVeic.addEventListener("click", () => {
      const val = ($("pesqResVeicSel")?.value || "").trim();
      if (!val) return;

      const arr = Array.isArray(window.__ATS_PESQ_TARGET.resultadoVeiculo)
        ? window.__ATS_PESQ_TARGET.resultadoVeiculo
        : [];

      const next = arr.slice();
      if (!next.includes(val)) next.push(val);

      window.__ATS_PESQ_TARGET.resultadoVeiculo = next;
      renderVeicChips();

      if ($("pesqResVeicSel")) $("pesqResVeicSel").value = "";
    });

    addResVeic.__armedSplit = true;
  }

  // Submit do modal veículo → salva no estado (inclui MARCA + MODELO)
  const formVeic = $("pesqVeicForm");
  if (formVeic && !formVeic.__armedSplit) {
    formVeic.addEventListener("submit", (e) => {
      e.preventDefault();

      // pega estado atual (se já tinha algo)
      const cur = window.__ATS_PESQ_TARGET?.veiculo || {};

      // lê inputs
      const placa = ($("pesqPlaca")?.value || "").trim();
      const chassi = ($("pesqChassi")?.value || "").trim();
      const motor = ($("pesqMotor")?.value || "").trim();

      const marca = ($("pesqMarca")?.value || "").trim();
      const modelo = ($("pesqModelo")?.value || "").trim();
      const cor = ($("pesqCor")?.value || "").trim();

      // salva no estado (⭐ aqui está a correção)
      const obs = ($("pesqVeicObs")?.value || "").trim();

      window.__ATS_PESQ_TARGET.veiculo = {
        ...cur,
        placa,
        marca,
        modelo,
        cor,
        chassi,
        motor,
        obs
      };

      closeVeicModal();
      renderTargetSummary();
    });

    formVeic.__armedSplit = true;
  }




  // Marca → atualiza lista de modelos dinamicamente
  const marcaInput = $("pesqMarca");
  if (marcaInput && !marcaInput.__armedModels) {
    marcaInput.addEventListener("input", () => {
      const marca = (marcaInput.value || "").trim();
      const modelos = getModelosForMarca(marca);

      fillDatalist(document.getElementById("pesqModeloList"), modelos);

      // evita modelo incompatível com a nova marca
      if ($("pesqModelo")) $("pesqModelo").value = "";
    });

    marcaInput.__armedModels = true;
  }


  // Expor helper: valida antes de enviar (o savePesquisa usa isso)
  window.__ATS_VALIDATE_PESQ_TARGET__ = function validateTargetOrOpenModal(tipo) {
    tipo = String(tipo || "").trim();

    if (tipo === "Pessoa") {
      const nome = (window.__ATS_PESQ_TARGET.pessoa?.nome || "").trim();
      if (!nome) {
        openPessoaModal();
        return false;
      }
    }

    if (tipo === "Veículo") {
      // Sem obrigatório (por sua regra). Resultado obrigatório continua validado no savePesquisa.
      return true;
    }

    return true;
  };

  // Primeira renderização (se o DOM já estiver pronto e tipo já setado)
  try { renderTargetSummary(); } catch { }
})();

// ==================== [PESQUISAS SELF] Relatório do usuário ====================
window.openMyPesquisasReport = async function openMyPesquisasReport() {

  // 🔒 trava anti-duplo-disparo (se houver 2 handlers em algum lugar)
  if (window.__ATS_MY_PESQ_REPORT_BUSY__) return;
  window.__ATS_MY_PESQ_REPORT_BUSY__ = true;

  try {
    const r = await fetch(`/api/pesquisas/self?limit=2000`, {
      credentials: "include",
      cache: "no-store"
    });

    if (!r.ok) {
      alert("Falha ao carregar suas pesquisas.");
      return;
    }

    const j = await r.json().catch(() => ({}));
    const list = Array.isArray(j) ? j : (Array.isArray(j?.items) ? j.items : []);


    const esc = (s) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const cut = (s, fallback = "—") => {
      const v = String(s ?? "").trim();
      return `<span class="cut">${esc(v || fallback)}</span>`;
    };

    const clsResultado = (p) => {
      const tipo = String(p?.tipo || "");

      // Pessoa: marca como "alerta" quando é algo sensível
      if (tipo === "Pessoa") {
        const r = String(p?.resultadoPessoa || "").toLowerCase();

        if (!r) return "";
        if (r.includes("procurado") || r.includes("preso") || r.includes("evadido")) return "tag-warn";
        if (r.includes("criminal") || r.includes("medida") || r.includes("adolescente") || r.includes("desaparecida")) return "tag-warn";
        return ""; // "Nada consta" e outros ficam neutros
      }

      // Veículo: alerta se tem qualquer ocorrência
      if (tipo === "Veículo") {
        const arr = Array.isArray(p?.resultadoVeiculo) ? p.resultadoVeiculo : [];
        const txt = arr.join(" ").toLowerCase();
        if (!txt) return "";
        if (txt.includes("multas") || txt.includes("ipva") || txt.includes("licenciamento")) return "tag-warn";
        return "";
      }

      return "";
    };

    const clsPrisao = (p) => {
      const v = String(p?.prisao || "").toLowerCase();
      return v === "sim" ? "tag-yes" : "";
    };


    const w = window.open("", "_blank");
    if (!w) {
      alert("Pop-up bloqueado.");
      return;
    }



    w.document.open();
    w.document.write(`
      <html>
      <head>
        <meta charset="utf-8"/>
        <title>Minhas Pesquisas</title>
        <style>
          body{font-family:system-ui;padding:16px;}
          table{width:100%;border-collapse:collapse;font-size:12px;}
          th,td{border:1px solid #ddd;padding:6px;}
          th{background:#f3f4f6;}
        </style>
      </head>
      <body>
        <h2>Minhas Pesquisas</h2>
        <table>
          <thead>
            <tr>
              <th>Data</th><th>Hora</th><th>Tipo</th><th>Alvo</th><th>Resultado</th><th>Motivo</th><th>Prisão</th>
            </tr>
          </thead>
          <tbody>
         ${list.map(p => {
      let alvo = "—";
      let resultado = "—";

      if (p.tipo === "Pessoa") {
        alvo = p.pessoa?.nome || "Pessoa";
        resultado = p.resultadoPessoa || "—";
      } else if (p.tipo === "Veículo") {
        alvo = p.veiculo?.placa || "Veículo";
        resultado = Array.isArray(p.resultadoVeiculo)
          ? p.resultadoVeiculo.join(", ")
          : "—";
      }

      const resClass = clsResultado(p);
      const prisaoClass = clsPrisao(p);

      const resTxt = String(resultado || "—");
      const prisaoTxt = String(p.prisao || "—");

      const resIco = (resClass === "tag-warn") ? "⚠" : "•";
      const prisaoIco = (String(p.prisao || "").toLowerCase() === "sim") ? "✔" : "•";

      return `
                  <tr>
                    <td>${cut(p.data)}</td>
                    <td>${cut(p.hora)}</td>
                    <td>${cut(p.tipo)}</td>
                    <td>${cut(alvo)}</td>

                    <td title="${esc(resTxt)}">
                      <div class="cell">
                        <span class="ico">${resIco}</span>
                        <span class="cut ${resClass}">${esc(resTxt)}</span>
                      </div>
                    </td>

                    <td>${cut(p.motivo)}</td>

                    <td title="${esc(prisaoTxt)}">
                      <div class="cell">
                        <span class="ico">${prisaoIco}</span>
                        <span class="cut ${prisaoClass}">${esc(prisaoTxt)}</span>
                      </div>
                    </td>
                  </tr>
                `;
    }).join("")}

          </tbody>
        </table>
        <div style="display:flex; gap:10px; align-items:center; margin:10px 0 14px;">
        <button onclick="window.print()" style="padding:8px 12px; border:1px solid #ddd; border-radius:10px; background:#fff; cursor:pointer; font-weight:700;">
          Imprimir
        </button>
        <span style="font-size:12px; opacity:.7;">Dica: use Ctrl+P se preferir</span>
      </div>

      </body>
      </html>
    `);
    w.document.close();

  } catch (e) {
    console.error("[ATS] relatório self erro:", e);
    alert("Erro ao abrir relatório.");
  } finally {
    window.__ATS_MY_PESQ_REPORT_BUSY__ = false;
  }
}

  ;
// ================== [MY PESQ REPORT] delegação global (1x) ==================
(function armMyPesqReportGlobal() {
  if (window.__ATS_ARM_MY_PESQ_REPORT_GLOBAL__) return;
  window.__ATS_ARM_MY_PESQ_REPORT_GLOBAL__ = true;

  // Capture=true ajuda quando tem outras delegações
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest && e.target.closest("#btnMyPesqReport");
    if (!btn) return;

    // se estiver hidden (por role), não faz nada
    if (btn.style.display === "none") return;

    // trava anti-duplo clique
    if (btn.__busy) return;
    btn.__busy = true;

    try {
      if (!window.__ATS_AUTH?.ok) {
        alert("Você precisa estar logado.");
        return;
      }

      if (window.__ATS_AUTH?.role === "admin") {
        // você pediu: admin não precisa desse botão
        return;
      }

      if (typeof window.openMyPesquisasReport !== "function") {
        console.warn("[ATS] openMyPesquisasReport não existe no window");
        alert("Função do relatório ainda não foi carregada.");
        return;
      }

      await window.openMyPesquisasReport();
    } catch (err) {
      console.error("[ATS] abrir relatório do usuário falhou:", err);
      alert("Não foi possível abrir o relatório.");
    } finally {
      setTimeout(() => { try { btn.__busy = false; } catch { } }, 350);
    }
  }, true);
})();



// =========================================================
// Listener do radio "Não forneceu" (FORA do IIFE)
// =========================================================
if (!window.__ATS_IR_RECIBO_NAO_ARMED__) {
  window.__ATS_IR_RECIBO_NAO_ARMED__ = true;

  document.addEventListener("click", (e) => {
    if (e.target && e.target.id === "ir-recibo-nao") {
      const el = document.getElementById("irRecibo");
      if (el) {
        el.value = "Não fornecido";
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      console.log('✅ HTML "Não forneceu" ativado!');
    }
  });
};  // ✅ PONTO E VÍRGULA AQUI (fecha o if)


// ===================== AUTO-REFRESH LISTA (multiusuário) =====================
// - Atualiza a lista automaticamente p/ refletir cadastros de outros PCs
// - NÃO atualiza enquanto o modal estiver aberto em NEW/EDIT (pra não atrapalhar edição)
(function setupAutoRefreshList() {
  if (window.__ATS_AUTO_REFRESH__) return;
  window.__ATS_AUTO_REFRESH__ = true;

  function isEditingNow() {
    try {
      const modal = document.getElementById("add-member-modal");
      const modalOpen = !!(modal && modal.classList.contains("show"));

      // se as constantes não existirem ainda, não bloqueia refresh por isso
      const fs = (typeof window.formState !== "undefined") ? window.formState : undefined;
      const NEW = (typeof window.FORM_STATE !== "undefined") ? window.FORM_STATE?.NEW : undefined;
      const EDIT = (typeof window.FORM_STATE !== "undefined") ? window.FORM_STATE?.EDIT : undefined;

      const inEdit = (fs !== undefined && (fs === NEW || fs === EDIT));
      return modalOpen && (inEdit || fs === undefined);
    } catch {
      return false;
    }
  }

  async function safeRefresh() {
    try {
      if (isEditingNow()) return;

      if (typeof window.loadList === "function") await window.loadList();

      // reforça render (caso seu loadList não redesenhe por algum motivo)
      if (typeof window.rerenderMainList === "function") window.rerenderMainList();
      else if (typeof window.render === "function") window.render();
    } catch { }
  }

  // 1) a cada 10s
  setInterval(safeRefresh, 10000);

  // 2) quando volta pro navegador
  window.addEventListener("focus", () => safeRefresh());

  // 3) quando a aba volta a ficar visível
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) safeRefresh();
  });
})();


// ===================== SYNC LEVE (multiusuário) via /version =====================
(function setupFuncVersionSync() {
  if (window.__ATS_FUNCVER_SYNC__) return;
  window.__ATS_FUNCVER_SYNC__ = true;

  let lastVer = null;

  function modalOpenEditing() {
    try {
      const modal = document.getElementById("add-member-modal");
      const modalOpen = !!(modal && modal.classList.contains("show"));
      const fs = (typeof window.formState !== "undefined") ? window.formState : undefined;
      const NEW = (typeof window.FORM_STATE !== "undefined") ? window.FORM_STATE?.NEW : undefined;
      const EDIT = (typeof window.FORM_STATE !== "undefined") ? window.FORM_STATE?.EDIT : undefined;
      const inEdit = (fs !== undefined && (fs === NEW || fs === EDIT));
      return modalOpen && (inEdit || fs === undefined);
    } catch {
      return false;
    }
  }

  async function checkVersion() {
    try {
      if (!window.__ATS_AUTH?.ok) return; // respeita seu guard do loadList :contentReference[oaicite:3]{index=3}
      if (modalOpenEditing()) return;

      const res = await fetch(`/api/funcionarios/version?_=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;

      const j = await res.json().catch(() => ({}));
      const v = j?.version ?? null;
      if (!v) return;

      if (lastVer === null) {
        lastVer = v; // primeira leitura: só inicializa
        return;
      }

      if (String(v) !== String(lastVer)) {
        lastVer = v;

        // mudou no servidor → recarrega lista agora
        await window.loadList?.();

        // reforça render imediato
        try {
          if (typeof window.rerenderMainList === "function") window.rerenderMainList();
          else if (typeof window.render === "function") window.render();
        } catch { }
      }
    } catch { }
  }

  // bem responsivo sem pesar: 2s (request pequeno)
  // setInterval(checkVersion, 2000);
  // window.addEventListener("focus", () => checkVersion());
  //  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkVersion(); });
})();