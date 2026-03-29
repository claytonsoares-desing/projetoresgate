/* =====================================================================
   scripts.irprint.patch.js — patch seguro
   - Normaliza tipografia dos 3 campos do perfil (OPM Atual / Transferido-RPT / Data da transferência)
   - Converte checkbox do “Cartão de estacionamento” em Toggle-Switch
   - Implementa Print do Imposto de Renda (recibo em 2 vias) e bloqueia
     qualquer window.print() que abra a página inteira.
   - Idempotente (só arma uma vez)
   ===================================================================== */
(function () {
  if (window.__ATS_IR_PATCH_APPLIED__) return;
  window.__ATS_IR_PATCH_APPLIED__ = true;

  /* ----------------------- HELPERS BÁSICOS ----------------------- */
  function onlyDigitsLocal(s) {
    return String(s || "").replace(/\D/g, "");
  }

  // yyyy-mm-dd ou dd/mm/yyyy → dd/mm/yyyy (sem bug de fuso/UTC)
  function formatDateBR(s) {
    try {
      if (!s) return "";

      const str = String(s).trim();

      // já está em BR
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) return str;

      // trata ISO yyyy-mm-dd (ou yyyy-mm-ddTHH:MM...) ANTES de new Date()
      const m = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:\b|T)/);
      if (m) return `${m[3]}/${m[2]}/${m[1]}`;

      // fallback: tenta converter outros formatos
      const d = new Date(str);
      if (!isNaN(d.getTime())) return d.toLocaleDateString("pt-BR");
    } catch (_) { }

    return s || "";
  }

  /* ------------------ NORMALIZADOR CAMPOS DO PERFIL --------------- */
  function normalizeProfileFields(root) {
    root = root || document;
    const WANT = [
      { text: "OPM Atual", id: "detOpmAtual" },
      { text: "Transferido/RPT", id: "detTransferidoRpt" },
      { text: "Data da transferência", id: "detDataTransferencia" },
    ];
    const norm = (s) =>
      String(s || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

    WANT.forEach(({ text, id }) => {
      // já existe destino com id? só garante classes
      const valEl = root.querySelector("#" + id);
      if (valEl && valEl.closest(".pf-col")) {
        const col = valEl.closest(".pf-col");
        const label =
          col.querySelector(".label") || col.querySelector("strong, div, span");
        if (label) label.classList.add("label");
        valEl.classList.add("value");
        return;
      }
      // tenta localizar pela label textual
      root
        .querySelectorAll("aside.profile-card .pf-row .pf-col")
        .forEach((col) => {
          if (col.__ats_norm_ok) return;
          const first = Array.from(col.childNodes).find(
            (n) => n.nodeType === 1
          );
          if (!first) return;
          if (norm(first.textContent) === norm(text)) {
            first.classList.add("label");
            let val = first.nextElementSibling;
            if (!val) {
              val = document.createElement("span");
              val.textContent = "-";
              first.after(val);
            }
            val.classList.add("value");
            val.id = id;
            col.__ats_norm_ok = true;
          }
        });
    });
  }

  // Observa mudanças do painel de detalhes e reaplica normalização
  (function armDetailsObserver() {
    const el = document.getElementById("details");
    if (!el) return;
    const mo = new MutationObserver(() => normalizeProfileFields(el));
    mo.observe(el, { childList: true, subtree: true });
  })();

  /* --------------------- TOGGLE “CARTÃO DE ESTAC.” ---------------- */
  // injeta CSS do switch (se não houver)
  (function injectSwitchCss() {
    if (document.getElementById("ats-switch2-css")) return;
    const css = document.createElement("style");
    css.id = "ats-switch2-css";
    css.textContent = `
      #veicCartao{ position:absolute; opacity:0; width:0; height:0; }
      #veicCartao + .switch2-ui{
        display:inline-block; width:44px; height:24px; border-radius:999px;
        background:#d1d5db; position:relative; vertical-align:middle;
        transition:.2s ease; box-shadow:inset 0 0 0 2px rgba(0,0,0,.05);
        margin-left:8px;
      }
      #veicCartao + .switch2-ui::before{
        content:''; position:absolute; top:2px; left:2px; width:20px; height:20px;
        border-radius:50%; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,.3);
        transition:.2s ease;
      }
      #veicCartao:checked + .switch2-ui{ background:#2563eb; }
      #veicCartao:checked + .switch2-ui::before{ left:22px; }
    `;
    document.head.appendChild(css);
  })();

  function upgradeVeicCartaoSwitch() {
    const chk = document.getElementById("veicCartao");
    if (!chk) return;
    const sib = chk.nextElementSibling;
    if (sib && sib.classList && sib.classList.contains("switch2-ui")) return;
    const span = document.createElement("span");
    span.className = "switch2-ui";
    chk.insertAdjacentElement("afterend", span);
  }

  document.addEventListener("click", (e) => {
    const tabBtn = e.target.closest(
      '[data-tab="#tab-veiculos"], a[href="#tab-veiculos"]'
    );
    if (tabBtn) setTimeout(upgradeVeicCartaoSwitch, 0);
  });
  document.addEventListener("DOMContentLoaded", () =>
    setTimeout(upgradeVeicCartaoSwitch, 0)
  );

  /* ----------------------- IR: PRINT EM 2 VIAS -------------------- */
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
      return formatDateBR(s);
    } catch (_) { }
    try {
      const d = new Date(s);
      if (!isNaN(d)) return d.toLocaleDateString("pt-BR");
    } catch (_) { }
    return s || "—";
  }
  function ir_getSelectedRE() {
    try {
      if (typeof getSelectedRe === "function") return getSelectedRe();
    } catch (_) { }
    if (window.__ATS_SELECTED_RE) return window.__ATS_SELECTED_RE;
    const txt =
      document.querySelector(
        "aside.profile-card .pf-id, aside.profile-card .profile-id"
      )?.textContent || "";
    return ir_onlyDigits(txt);
  }

  // Nome do funcionário — robusto (perfil, fallback lista)
  function ir_getNomeAtual() {
    // 1) Perfil (DOM)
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

    // 2) Estado do perfil selecionado (mais confiável que DOM)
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

    // fallback: input do formulário (como no print do DevTools)
    const inp = document.querySelector("#nomeCompleto");
    if (inp && inp.value) {
      const t = String(inp.value).trim();
      if (t) return t;
    }


    return "";
  }




  function ir_getOpmAtual() {
    return (document.getElementById("detOpmAtual")?.textContent || "—").trim();
  }



  // Lê IR com prioridade: OBJ (funcionário selecionado) → #irHidden → lista #irList → funções globais → card
  function ir_pegarDadosIR() {
    // === 0) Fonte de verdade: objeto do funcionário selecionado (evita “vazamento” do último cadastro) ===
    const reSel = window.getSelectedRe?.() || window.__ATS_SELECTED_RE || "";
    const all = Array.isArray(window.all) ? window.all : [];
    const emp = all.find((x) => String(x?.re) === String(reSel)) || null;

    const empYears = emp
      ? Object.keys(emp)
        .map((k) => k.match(/^ir(\d{4})EntregueEm$/))
        .filter(Boolean)
        .map((m) => m[1])
        .sort((a, b) => Number(b) - Number(a))
      : [];

    // Se o funcionário NÃO tem IR no objeto, NÃO pode cair em hidden/lista (senão pega do último cadastrado).
    if (emp && empYears.length === 0) {
      return { exercicio: String(new Date().getFullYear()), entregueEm: "", recebidoPor: "", recibo: "" };
    }

    // Se tem ano(s) no objeto, usa o mais recente do OBJETO
    if (emp && empYears.length) {
      const y = empYears[0];
      const pe = emp[`ir${y}EntregueEm`] || "";
      const rp = emp[`ir${y}RecebidoPor`] || "";
      const rc = emp[`ir${y}Recibo`] || "";
      if (pe || rp || rc) {
        return { exercicio: y, entregueEm: pe, recebidoPor: rp, recibo: rc };
      }
      // Se por algum motivo existem as chaves mas estão vazias, retorna vazio (não deixa “vazar” do hidden)
      return { exercicio: y, entregueEm: "", recebidoPor: "", recibo: "" };
    }

    // 1) #irHidden (inputs ocultos irYYYYEntregueEm / RecebidoPor / Recibo)
    // Só chega aqui se NÃO houver emp selecionado, ou se você não tem window.all/getSelectedRe.
    const hidden = document.getElementById("irHidden");
    if (hidden) {
      const years = Array.from(
        hidden.querySelectorAll('input[id^="ir"][id$="EntregueEm"]')
      )
        .map((inp) => {
          const m = inp.id.match(/^ir(\d{4})EntregueEm$/);
          return m ? m[1] : null;
        })
        .filter(Boolean)
        .sort((a, b) => Number(b) - Number(a)); // ano mais recente
      if (years.length) {
        const y = years[0];
        const pe = hidden.querySelector(`#ir${y}EntregueEm`)?.value || "";
        const rp = hidden.querySelector(`#ir${y}RecebidoPor`)?.value || "";
        const rc = hidden.querySelector(`#ir${y}Recibo`)?.value || "";
        if (pe || rp || rc) {
          return { exercicio: y, entregueEm: pe, recebidoPor: rp, recibo: rc };
        }
      }
    }

    // 2) Lista visual #irList (primeira linha/mais recente)
    const row = document.querySelector("#irList li.mini-item");
    if (row) {
      const year =
        row.querySelector("strong")?.textContent?.trim() ||
        String(new Date().getFullYear());
      // sua lista renderiza como: <strong>YYYY</strong> — <span>DD/MM/AAAA</span> • <span>RecebidoPor</span> • <span>Recibo</span>
      const spans = row.querySelectorAll("span");
      const pe = spans[0]?.textContent?.trim() || ""; // entregueEm
      const rp = spans[1]?.textContent?.trim() || ""; // recebidoPor
      const rc = spans[2]?.textContent?.trim() || ""; // recibo
      if (pe || rp || rc) {
        return { exercicio: year, entregueEm: pe, recebidoPor: rp, recibo: rc };
      }
    }

    // 3) Funções globais (se existirem)
    try {
      if (typeof getIrYears === "function" && typeof readIrYear === "function") {
        const yrs = getIrYears();
        const y = yrs && yrs.length ? yrs[0] : String(new Date().getFullYear());
        const d = readIrYear(y) || {};
        if (d.entregueEm || d.recebidoPor || d.recibo) {
          return {
            exercicio: y,
            entregueEm: d.entregueEm || "",
            recebidoPor: d.recebidoPor || "",
            recibo: d.recibo || "",
          };
        }
      }
    } catch (_) { }

    // 4) Fallback último: tenta ler pelo card visível (labels)
    const card =
      document.getElementById("card-ir") || document.querySelector(".card.ir");
    const getByLabel = (labelText) => {
      if (!card) return "";
      const heads = card.querySelectorAll(".row-head, .label, strong, b");
      for (const h of heads) {
        const txt = (h.textContent || "").trim().toLowerCase();
        if (txt.includes(labelText)) {
          const val = h.parentElement?.querySelector(
            ".row-sub, .value, span, div:last-child"
          );
          if (val && val.textContent) return val.textContent.trim();
        }
      }
      const map = {
        "ir entregue em": "entregueEm",
        "recebido por": "recebidoPor",
        recibo: "recibo",
      };
      const key = map[labelText];
      if (key) {
        const el = card.querySelector(`[data-ir="${key}"]`);
        if (el && el.textContent) return el.textContent.trim();
      }
      return "";
    };

    const entregueEm = getByLabel("ir entregue em");
    const recebidoPor = getByLabel("recebido por");
    const recibo = getByLabel("recibo");
    const exercicio = /\b(19|20)\d{2}\b/.test(entregueEm)
      ? entregueEm.match(/\b(19|20)\d{2}\b/)[0]
      : String(new Date().getFullYear());

    return { exercicio, entregueEm, recebidoPor, recibo };
  }

  // === Helper para data do cabeçalho no estilo "13 FEV 2025" ===
  function ir_fmtHeadDate(s) {
    const str = String(s || "").trim();

    // dd/mm/yyyy
    const m1 = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

    // yyyy-mm-dd (ou yyyy-mm-ddTHH:MM...)
    const mIso = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:\b|T)/);

    let d, mm, yyyy;

    if (m1) {
      d = m1[1];
      mm = Number(m1[2]);
      yyyy = m1[3];
    } else if (mIso) {
      // evita bug de fuso (new Date("yyyy-mm-dd") → dia anterior)
      yyyy = mIso[1];
      mm = Number(mIso[2]);
      d = mIso[3];
    } else {
      const dt = new Date(str || Date.now());
      if (!isNaN(dt.getTime())) {
        d = String(dt.getDate()).padStart(2, "0");
        mm = dt.getMonth() + 1;
        yyyy = String(dt.getFullYear());
      } else {
        const t = new Date();
        d = String(t.getDate()).padStart(2, "0");
        mm = t.getMonth() + 1;
        yyyy = String(t.getFullYear());
      }
    }

    const M = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
    return `${d} ${M[mm - 1]} ${yyyy}`;
  }





  // === Substitua sua ir_buildHTML por ESTA versão
  function ir_buildHTML(data) {
    const dec =
      "Decreto 41.865, de 16/JUN/97, que, no âmbito do Estado de São Paulo, regula a declaração de bens dos agentes públicos estaduais em geral.";

    // Receita Federal (geométrico), preto (usa currentColor)
    const LOGO_SVG = `<i class="fa-solid fa-hand-holding-dollar" aria-hidden="true"></i>`;




    const css = `
    <style>
      :root{
        --ink:#111827;    /* texto principal */
        --mut:#6b7280;    /* texto secundário */
        --line:#e5e7eb;   /* linhas */
        --pill:#f2f3f5;   /* bloco claro */
      }
      *{ box-sizing:border-box }
      html,body{
        margin:0;
        font-family:Poppins,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;
        color:var(--ink);
        background:#f3f4f6;
      }
      .sheet{
        width:297mm;
        margin:8mm auto;
        padding:2mm 6mm 16mm;
      }
      .grid{
        display:grid;
        grid-template-columns:1fr 1fr;
        gap:12mm;
      }

      .card{
        background:#fff;
        border:1px solid var(--line);
        border-radius:10px;
        padding:16mm 14mm;
        box-shadow:0 1px 2px rgba(0,0,0,.03);
      }

      .top{
        display:flex;
        align-items:center;
        gap:10px;
        margin-bottom:10px;
      }
      .brand{
        display:flex;
        align-items:center;
        gap:10px
      }
      .brand .ico{
        display:inline-flex;
        width:34px;
        height:34px;
        align-items:center;
        justify-content:center
      }
      .brand .title{
        font-weight:700;
        font-size:26px;
        line-height:1.1;
      }
      .date{
        margin-top:2px;
        color:var(--mut);
        font-weight:500;
        letter-spacing:.5px;
        text-transform:uppercase;
        font-size:12px;
      }

      .row{
        display:flex;
        align-items:center;
        padding:10px 0;
        border-top:1px solid var(--line);
        font-size:14px;
      }
      .row:first-of-type{ margin-top:16px; }
      .label{ width:160px; color:var(--mut); text-align:left; }
      .value{ flex:1; text-align:right; font-weight:600; }

      .mutBlock{
        background:var(--pill);
        border-radius:8px;
        padding:14px;
        margin-top:18px;
        font-size:16px;
        color:var(--mut);
      }

      .mutBlock b{
        color:#475166;             /* “Declaração de Bens e Valores” em negrito mais escuro */
        font-weight:700;
      }

      .mutBlock .ex{
        margin-bottom:6px;
        color:#475166;             /* “Exercício: 2025” forte */
        font-weight:600;
        font-size:16px;            /* acompanha o bloco */
      }

      .foot{
        margin-top:8px;
        font-size:11px;
        color:var(--mut)
      }

      .vcut{
        position:fixed;
        top:8mm;
        bottom:8mm;
        left:50%;
        width:0;
        border-left:2px dashed #d1d5db;
        z-index:5;
      }

      /* Barra inferior com botão pill centralizado */
      .ir-toolbar{
        position:fixed;
        left:0;
        right:0;
        bottom:120px;
        display:flex;
        justify-content:center;
        z-index:20;
        pointer-events:none;
      }

      .ir-toolbar .ir-print-pill{
        pointer-events:auto;   /* reativa só no botão */
        }

      .ir-print-pill{
        padding:0.8rem 2.2rem;
        border-radius:999px;
        border:none;
        background:#020617;
        color:#f9fafb;
        font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
        font-size:0.9rem;
        font-weight:500;
        letter-spacing:0.01em;
        display:inline-flex;
        align-items:center;
        gap:0.5rem;
        box-shadow:0 10px 24px rgba(15,23,42,0.45);
        cursor:pointer;
      }

      .ir-print-pill .icon{
        font-size:1rem;
      }

      .ir-print-pill:hover{
        box-shadow:0 14px 32px rgba(15,23,42,0.55);
        transform:translateY(-1px);
      }

      .ir-print-pill:active{
        box-shadow:0 6px 18px rgba(15,23,42,0.40);
        transform:translateY(1px);
      }

      .ico i{ font-size:20px; line-height:1; }


      @media print{
        .ir-toolbar{
          display:none !important;
        }
      }

      /* ✅ força navegador a respeitar cores no print */
* {
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
  color-adjust: exact !important; /* compat */
}

@media print {
  html, body { background: #ffffff !important; }

  /* se seu card tem fundo / faixas cinzas, mantém */
  .card, .box, .panel {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  /* remove qualquer “economia” de cor que o navegador tente fazer */
  .muted, .label, .hint { opacity: 1 !important; }
}

    </style>
  `;

    const headerDate = ir_fmtHeadDate(data.entregueEm);

    const bloco = () => `
    <div class="card">
      <div class="top">
        <div class="brand">
          <span class="ico">${LOGO_SVG}</span>
          <div>
            <div class="title">Comprovante</div>            
          </div>
        </div>
      </div>

      <div class="row"><div class="label">Recibo nº</div>     <div class="value">${data.recibo || "—"}</div></div>
      <div class="row"><div class="label">Nome</div>          <div class="value">${data.nome || "—"}</div></div>
      <div class="row"><div class="label">RE • OPM</div>      <div class="value">${data.re ? data.re.replace(/^(\d{6})(\d)$/, "$1-$2") : "—"} • ${data.opmAtual || "—"}</div></div>
      <div class="row"><div class="label">IR entregue em</div><div class="value">${ir_fmtHeadDate(data.entregueEm) || "—"}</div></div>
      <div class="row"><div class="label">Recebido por</div>  <div class="value">${data.recebidoPor || "—"}</div></div>

      <div class="mutBlock">
        <b>Declaração de Bens e Valores</b><br>
        <span class="ex">Exercício: <b>${data.exercicio || "—"}</b></span>
      </div>

      <div class="foot">${dec}</div>
    </div>
  `;

    return `
<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Recibo IR</title>

    <!-- ✅ Carrega Font Awesome no documento do print -->
    <link rel="stylesheet" href="${location.origin}/assets/fontawesome.css">
    <!-- (opcional) se você usa Poppins local no sistema -->
    <link rel="stylesheet" href="${location.origin}/assets/poppins.css">

    ${css}
  </head>

      <body>
        <div class="vcut" aria-hidden="true"></div>

        <div class="sheet">
          <div class="grid">
            ${bloco()}${bloco()}
          </div>
        </div>

        <div class="ir-toolbar">
          <button type="button" class="ir-print-pill" onclick="window.print()">
            <span class="icon">🖨</span>
            <span>Imprimir / salvar PDF</span>
          </button>
        </div>
      </body>
    </html>
  `;
  }


  function ir_openPrint() {
    const emp = {
      nome: ir_getNomeAtual(),
      re: ir_getSelectedRE(),
      opmAtual: ir_getOpmAtual(),
    };
    const ir = ir_pegarDadosIR();
    const data = {
      nome: emp.nome || "—",
      re: emp.re || "",
      opmAtual: emp.opmAtual || "—",
      exercicio: ir.exercicio || String(new Date().getFullYear()),
      entregueEm: ir.entregueEm || "",
      recebidoPor: ir.recebidoPor || "",
      recibo: ir.recibo || "",
    };
    const html = ir_buildHTML(data);
    const w = window.open("", "_blank");
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      try {
        w.focus();
      } catch (_) { }
    }
  }

  // Listener do Print — CAPTURE + bloqueios agressivos
  (function armIrPrint() {
    const tryArm = () => {
      const card =
        document.getElementById("card-ir") ||
        document.querySelector(".card.ir");
      if (!card || card.__armedPrintV2) return;

      // normaliza botões/links de print e remove onclick inline
      card.querySelectorAll("button, a").forEach((el) => {
        const isPrint =
          el.matches('[data-act="ir-print"]') ||
          /print/i.test(el.textContent || "") ||
          el.classList.contains("btn-print") ||
          el.getAttribute("aria-label") === "Print";
        if (isPrint) {
          if (el.tagName === "BUTTON" && el.getAttribute("type") !== "button") {
            el.setAttribute("type", "button"); // evita submit
          }
          el.removeAttribute("onclick"); // evita window.print() inline
        }
      });

      const handler = (e) => {
        const btn = e.target.closest("button, a, .btn, .btn-ghost");
        if (!btn) return;
        const isPrint =
          btn.matches('[data-act="ir-print"]') ||
          /print/i.test(btn.textContent || "") ||
          btn.classList.contains("btn-print") ||
          btn.getAttribute("aria-label") === "Print";
        if (isPrint) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          ir_openPrint(); // abre o recibo direto
        }
      };

      // captura > bubble, para bloquear window.print() anexado depois
      card.addEventListener("click", handler, { capture: true });
      card.__armedPrintV2 = true;
    };

    tryArm();
    const det = document.getElementById("details");
    if (det) {
      const mo = new MutationObserver(tryArm);
      mo.observe(det, { childList: true, subtree: true });
    }
  })();
})();


// ===================== FIX: coleta robusta + data ISO sem -1 dia =====================
(function patchIrPrintGather() {
  // Se já patchamos antes, não repete
  if (window.__IR_PRINT_PATCHED__) return;

  const onlyDigits = (s) => String(s || "").replace(/\D/g, "");
  const getEl = (sel, root = document) => root.querySelector(sel);
  const getTxt = (sel, root = document) => (getEl(sel, root)?.textContent || "").trim();

  // dd/mm/aaaa preserva | yyyy-mm-dd vira local dd/mm/aaaa | fallback: string crua
  function toDateBR(val) {
    if (!val) return "";
    const s = String(val).trim();
    // já está em dd/mm/aaaa
    const mBR = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (mBR) return `${mBR[1]}/${mBR[2]}/${mBR[3]}`;
    // ISO yyyy-mm-dd (input type=date): NÃO usar Date.parse para evitar UTC(-1d)
    const mISO = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (mISO) return `${mISO[3]}/${mISO[2]}/${mISO[1]}`;
    return s;
  }

  // Nome no perfil (tenta várias estruturas)
  function getProfileName() {
    return (
      getTxt("#details .profile-card .name") ||
      getTxt("#details .profile-card .member-name") ||
      getTxt("#details .profile-card h2") ||
      getTxt("#details .profile-card h3") ||
      getTxt(".profile-card .name") ||
      getTxt(".profile-card .member-name") ||
      getTxt(".profile-card h2") ||
      getTxt(".profile-card h3") ||
      getTxt("#details .member-name") ||
      getTxt("#details h2") ||
      getTxt("#details h3") ||
      ""
    );
  }




  // OPM Atual (se existir o id criado por nós) — fallback vazio
  function getOpmAtual() {
    return (
      getTxt("#detOpmAtual") ||
      getTxt('#details [data-field="opmAtual"] .value') ||
      ""
    );
  }

  // RE: tenta achar 6-7 dígitos no bloco do perfil
  function getRE() {
    const scope = getEl("#details .profile-card") || document;
    const m = (scope.textContent || "").match(/\b(\d{6})(?:[- ]?(\d))\b/);
    if (m) return m[1] + (m[2] || "");
    return onlyDigits(
      getTxt(".sidebar .item.selected .re") || getTxt("#details .pf-re")
    );
  }

  // Última entrega do IR a partir dos inputs hidden (irYYYYEntregueEm/RecebidoPor/Recibo)
  function getIrLast() {
    const hidden = getEl("#irHidden");
    let yMax = 0, out = { entregueEm: "", recebidoPor: "", recibo: "" };
    if (hidden) {
      hidden.querySelectorAll('input[id^="ir"][id$="EntregueEm"]').forEach((inp) => {
        const m = inp.id.match(/^ir(\d{4})EntregueEm$/);
        if (m) {
          const y = Number(m[1]);
          if (y > yMax) {
            yMax = y;
            out.entregueEm = inp.value || "";
            out.recebidoPor = getEl(`#ir${y}RecebidoPor`, hidden)?.value || "";
            out.recibo = getEl(`#ir${y}Recibo`, hidden)?.value || "";
          }
        }
      });
    }
    // Fallback: tenta pegar do Card IR, se vazio
    if (!out.entregueEm && !out.recebidoPor && !out.recibo) {
      const card = getEl("#card-ir") || getEl(".card.ir");
      if (card) {
        out.entregueEm = getTxt('[data-field="entregueEm"], .row-sub', card);
        out.recebidoPor = getTxt('[data-field="recebidoPor"] .value, .row-sub', card);
        out.recibo = getTxt('[data-field="recibo"] .value, .row-sub', card);
      }
    }
    // normaliza data
    out.entregueEm = toDateBR(out.entregueEm);
    return out;
  }

  // Exercício: tenta do último ano armazenado; senão ano atual
  function getExercicio() {
    const hidden = getEl("#irHidden");
    if (hidden) {
      let yMax = 0;
      hidden.querySelectorAll('input[id^="ir"][id$="EntregueEm"]').forEach((inp) => {
        const m = inp.id.match(/^ir(\d{4})EntregueEm$/);
        if (m) yMax = Math.max(yMax, Number(m[1]));
      });
      if (yMax) return yMax;
    }
    return new Date().getFullYear();
  }

  // Substitui o ir_openPrint para usar a coleta robusta acima
  const originalBuild = window.ir_buildHTML;

  // =============== FIX DEFINITIVO: Recibo IR vinculado ao funcionário correto ===============
  (function () {
    if (window.__IR_RECIBO_FIX__) return;
    window.__IR_RECIBO_FIX__ = true;

    const onlyDigits = (s) => String(s || "").replace(/\D/g, "");
    const getEl = (sel, root = document) => root.querySelector(sel);
    const getTxt = (sel, root = document) => (getEl(sel, root)?.textContent || "").trim();
    const toDateBR = (val) => {
      if (!val) return "";
      const s = String(val).trim();
      const mBR = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (mBR) return `${mBR[1]}/${mBR[2]}/${mBR[3]}`;
      const mISO = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (mISO) return `${mISO[3]}/${mISO[2]}/${mISO[1]}`;
      return s;
    };

    // pega o funcionário selecionado em window.all pelo RE ativo
    function getSelectedEmployee() {
      const reSel = typeof getSelectedRe === 'function' ? getSelectedRe() : window.ATSSELECTEDRE || window.selectedRe;
      const arr = Array.isArray(window.all) ? window.all : [];
      return arr.find(f => onlyDigits(f?.re) === onlyDigits(reSel)) || null;
    }


    function getLastIRFor(f) {
      if (!f) return { exercicio: "", entregueEm: "", recebidoPor: "", recibo: "" };
      const anos = [];
      Object.keys(f).forEach((k) => {
        const m = k.match(/^ir(\d{4})(EntregueEm|RecebidoPor|Recibo)$/);
        if (m) anos.push(Number(m[1]));
      });
      anos.sort((a, b) => b - a);
      for (const ano of anos) {
        const entregue = f[`ir${ano}EntregueEm`] || "";
        const recebido = f[`ir${ano}RecebidoPor`] || "";
        const recibo = f[`ir${ano}Recibo`] || "";
        if (entregue || recebido || recibo)
          return {
            exercicio: String(ano),
            entregueEm: toDateBR(entregue),
            recebidoPor: recebido,
            recibo,
          };
      }
      // fallback: ano atual vazio
      return { exercicio: new Date().getFullYear(), entregueEm: "", recebidoPor: "", recibo: "" };
    }

    // usa o ir_buildHTML que já está definido em scripts.js (aquele layout bonitão em 2 vias)
    const originalBuild = window.ir_buildHTML;
    if (typeof originalBuild !== "function") {
      console.warn("[IR PATCH] ir_buildHTML não encontrado. Confirme a ordem de scripts.");
      return;
    }

    // ==========================================================
    // PATCH — Substitui a função principal de impressão (layout 2 vias)
    // ==========================================================
    window.ir_openPrint = function () {
      const f = getSelectedEmployee();
      if (!f) {
        alert("Selecione um funcionário primeiro.");
        return;
      }

      const ir = getLastIRFor(f);

      // tenta achar o nome em todas as variantes possíveis
      const nome =
        (f.perfil && (f.perfil.nomeCompleto || f.perfil.nome)) ||
        f.nomeCompleto ||
        f.nome ||
        "Funcionário sem nome";

      const opmAtual = f.opmAtual || f.opm || "—";
      const re = f.re || "—";



      // Payload consumido por ir_buildHTML
      // IMPORTANTE: mandamos nome **e** nomeCompleto,
      // porque o template antigo provavelmente usa `L.nomeCompleto`
      const payload = {
        nome,
        nomeCompleto: nome,
        opmAtual,
        re,
        exercicio: ir.exercicio,
        entregueEm: ir.entregueEm,
        recebidoPor: ir.recebidoPor,
        recibo: ir.recibo,
      };

      const html = originalBuild(payload);
      const w = window.open("", "recibo_ir");
      if (!w) {
        alert("Permita pop-ups para visualizar o recibo.");
        return;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
    };

    window.__IR_PRINT_PATCHED__ = true;
  })(); // fecha SOMENTE o IIFE aberto lá em cima

  // ==========================================================
  // PATCH — Recibo IR simplificado (HTML independente, opcional)
  // ==========================================================
  window.buildReciboIR = function (f) {
    if (!f) return "<p>Dados inválidos</p>";

    const nome =
      (f.perfil?.nomeCompleto || f.nomeCompleto || f.nome || "").trim() ||
      "Funcionário sem nome";

    const re = f.re || "—";
    const posto = f.posto || f.patente || "—";
    const opm = f.opm || f.opmOrigem || "—";

    // Gera número de recibo único (RE + timestamp)
    const reciboNum = `${re}-${Date.now().toString().slice(-6)}`;

    const meses = [
      "JAN", "FEV", "MAR", "ABR", "MAI", "JUN",
      "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"
    ];
    const hoje = new Date();
    const dataStr = `${String(hoje.getDate()).padStart(2, "0")} ${meses[hoje.getMonth()]
      } ${hoje.getFullYear()}`;

    return `
  <div style="font-family: system-ui; text-align:center; padding:24px;">
    <h2 style="margin-bottom:4px;">Comprovante de Entrega — IR ${hoje.getFullYear()}</h2>
    <p style="font-size:14px;">Recibo nº <b>${reciboNum}</b></p>
    <hr style="margin:18px 0; opacity:.2;">
    <p style="font-size:15px; line-height:1.6;">
      <b>Nome:</b> ${nome}<br>
      <b>Posto/Graduação:</b> ${posto}<br>
      <b>RE:</b> ${re}<br>
      <b>OPM de Origem:</b> ${opm}<br>
      <b>Data:</b> ${dataStr}
    </p>
    <hr style="margin:18px 0; opacity:.2;">
    <p style="font-size:13px; color:#555;">
      Declaro que o servidor acima entregou o comprovante de imposto de renda referente ao exercício de ${hoje.getFullYear()}.
    </p>
  </div>
  `;
  };

  // Garante compatibilidade com qualquer botão que use `printReciboIR(f)`
  window.printReciboIR = function (funcionario) {
    const html = originalBuild(payload);
    const w = window.open("", "recibo_ir");
    if (!w) {
      alert("Permita pop-ups para visualizar o recibo.");
      return;
    }

    w.document.open();
    w.document.write(html);
    w.document.close();

    // 🔧 PATCH: força o nome correto no comprovante 2-vias
    try {
      const doc = w.document;
      const nomeAlvo = nome || payload.nomeCompleto || payload.nome || "";

      // procura a linha cuja cabeça é "Nome" e troca o valor
      const rows = doc.querySelectorAll(".row-line");
      rows.forEach((row) => {
        const head = row.querySelector(".row-head");
        const sub = row.querySelector(".row-sub");
        if (
          head &&
          sub &&
          head.textContent &&
          head.textContent.trim().toLowerCase() === "nome"
        ) {
          sub.textContent = nomeAlvo;
        }
      });
    } catch (e) {
      console.warn("[IR PATCH] falha ao forçar nome no recibo 2-vias:", e);
    }
  };

  // ==========================================================
  // PATCH — garante que o comprovante de IR receba o NOME certo
  // ==========================================================
  (function patchIrNomeComprovante() {
    // Espera a página carregar para ter window.all e ir_openPrint definidos
    window.addEventListener("load", function () {
      // Se não existir ir_openPrint, não faz nada
      if (typeof window.ir_openPrint !== "function") {
        console.warn("[IR PATCH nome] ir_openPrint não encontrado.");
        return;
      }

      // Evita aplicar o patch mais de uma vez
      if (window.__IR_NOME_PATCHED__) return;
      window.__IR_NOME_PATCHED__ = true;

      const originalIrOpenPrint = window.ir_openPrint;

      window.ir_openPrint = function (payload) {
        try {
          let L = payload;

          // Se nada foi passado, mantém o comportamento original
          if (!L) {
            return originalIrOpenPrint(L);
          }

          // Se já veio nome preenchido, não mexe
          const jaTemNome =
            (L.nome && String(L.nome).trim() !== "") ||
            (L.nomeCompleto && String(L.nomeCompleto).trim() !== "");

          if (!jaTemNome) {
            const onlyDigits = (s) => String(s || "").replace(/\D/g, "");
            const reAlvo = onlyDigits(L.re || "");

            if (Array.isArray(window.all) && reAlvo) {
              const funcionario = window.all.find(
                (f) => onlyDigits(f.re) === reAlvo
              );

              if (funcionario) {
                const nomeDoFuncionario =
                  (funcionario.nomeCompleto &&
                    String(funcionario.nomeCompleto).trim()) ||
                  (funcionario.nome && String(funcionario.nome).trim()) ||
                  "";

                if (nomeDoFuncionario) {
                  // cria um novo objeto com o nome preenchido
                  L = Object.assign({}, L, {
                    nome: nomeDoFuncionario,
                    nomeCompleto: nomeDoFuncionario,
                  });
                }
              }
            }
          }
        } catch (e) {
          console.warn("[IR PATCH nome] falha ao preencher nome:", e);
        }

        // Chama a função original com o payload (possivelmente enriquecido)
        return originalIrOpenPrint(L);
      };
    });
  })();


})();