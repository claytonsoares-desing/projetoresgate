/* ========================================================================
   ATS — info_modal_patch.js (HUB + Editor, com ROSTER e ajustes finais)
   - Ctrl+Alt+I → Auth por CPF → HUB
   - HUB: filtros (Todos EM, 1ª, 2ª, 3ª, FT, RPT, Transferidos)
           campo “Digitar RE (sem dígito)” + Adicionar
           lista mostra APENAS REs adicionados (ROSTER em localStorage)
   - Clique numa linha (ou Enter/Espaço) → abre Editor (modal de anotações)
   - Editor: textarea + Editar/Excluir/Salvar (Salvar dedup, alerta 1x)
   - Selo (escudo) no canto inferior-direito do card se houver anotação
   ======================================================================== */
(function () {
  const run = () => {
    // ===================== Helpers & Globals =====================
    const onlyDigitsLocal = (s) => String(s || "").replace(/\D/g, "");
    const fmtRe = (re) => onlyDigitsLocal(re);

    // RE sem dígito verificador (base = RE sem o último dígito quando houver DV)
    // Ex.: "1234567" (7 dígitos) => base "123456"; "123456" (sem DV) => "123456"
    function reBaseFrom(d) {
      const s = onlyDigitsLocal(d);
      return s.length > 6 ? s.slice(0, -1) : s;
    }

    // Máscara de RE: 000000-0 (desativada no HUB para digitar SEM DV)
    function applyReMask(inputEl) {
      if (!inputEl || inputEl.__reMaskArmed) return;
      const format = (val) => {
        const d = onlyDigitsLocal(val).slice(0, 7); // 6 + DV
        return d.length > 6 ? d.slice(0, 6) + "-" + d.slice(6) : d;
      };
      const handler = () => {
        inputEl.value = format(inputEl.value);
        inputEl.selectionStart = inputEl.selectionEnd = inputEl.value.length;
      };
      inputEl.addEventListener("input", handler);
      inputEl.addEventListener("blur", handler);
      handler();
      inputEl.__reMaskArmed = true;
    }

    const qs = (sel, scope = document) => scope.querySelector(sel);
    const qsa = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));
    const modalShown = (id) => {
      const el = qs("#" + id);
      return !!(el && (el.classList.contains("show") === true || el.getAttribute("aria-hidden") === "false"));
    };

    // CPFs autorizados (preencher!)
    if (!Array.isArray(window.AUTHORIZED_CPFS)) {
      window.AUTHORIZED_CPFS = [
        "319.934.508-58",
        "401.828.048-36",
        // ...
      ];
    }

    // Validação/autorização do CPF
    window.isCpfAuthorized = function isCpfAuthorized(cpf) {
      const d = onlyDigitsLocal(cpf);
      if (typeof window.cpfIsValid === "function" && !window.cpfIsValid(d)) return false;
      if (d.length !== 11) return false;
      const set = new Set((window.AUTHORIZED_CPFS || []).map(onlyDigitsLocal));
      return set.has(d);
    };

    // RE selecionado
    const getSelectedRe = () => {
      try {
        if (typeof window.getSelectedRe === "function") return window.getSelectedRe();
        return window.__ATS_SELECTED_RE || "";
      } catch {
        return "";
      }
    };
    const setSelectedRe = (re) => {
      window.__ATS_SELECTED_RE = fmtRe(re);
    };

    // ===== Secret storage via localStorage (BASE = RE sem DV, com compat) =====
    (function () {
      const keyFull = (re) => "secret:" + onlyDigitsLocal(re); // legado (com DV)
      const keyBase = (re) => "secret:" + reBaseFrom(re);      // padrão novo (sem DV)

      // getSecret: preferir FULL se existir (compat), senão BASE
      window.getSecret = function getSecret(re) {
        try {
          const f = localStorage.getItem(keyFull(re));
          if (f && String(f).trim()) return f;
          const b = localStorage.getItem(keyBase(re));
          return b || "";
        } catch {
          return "";
        }
      };

      // setSecret: SALVA só na BASE; remove FULL antigo
      window.setSecret = function setSecret(re, text) {
        const clean = String(text || "").trim();
        try {
          localStorage.removeItem(keyFull(re)); // remove legado
          if (clean) localStorage.setItem(keyBase(re), clean);
          else localStorage.removeItem(keyBase(re));
        } catch {}
        try {
          window.dispatchEvent(
            new CustomEvent("secret-changed", {
              detail: { re: re, has: !!clean },
            }),
          );
        } catch (e) {
          console.warn("[secret] falha ao dispatch secret-changed:", e);
        }
      };

      // hasSecret: se houver em QUALQUER formato (compat) → true
      window.hasSecret = function hasSecret(re) {
        try {
          return !!(
            localStorage.getItem(keyFull(re)) ||
            localStorage.getItem(keyBase(re))
          );
        } catch {
          return false;
        }
      };

      // clearSecret: remove FULL e BASE e dispara evento
      window.clearSecret = function clearSecret(re) {
        try {
          localStorage.removeItem(keyFull(re));
        } catch {}
        try {
          localStorage.removeItem(keyBase(re));
        } catch {}
        try {
          window.dispatchEvent(
            new CustomEvent("secret-changed", {
              detail: { re: re, has: false },
            }),
          );
        } catch (e) {
          console.warn("[secret] clearSecret falhou:", e);
        }
      };

      // utilitário opcional (console): apaga tudo
      window.clearAllSecrets = function clearAllSecrets() {
        const keys = Object.keys(localStorage).filter((k) =>
          /^secret:\d+$/.test(k),
        );
        keys.forEach((k) => {
          try {
            localStorage.removeItem(k);
          } catch {}
        });
        try {
          window.dispatchEvent(
            new CustomEvent("secret-changed", {
              detail: { re: "*", has: false },
            }),
          );
        } catch {}
        alert("Todas as anotações confidenciais foram limpas.");
      };
    })();

    // ===== Modal helpers (fallbacks) =====
    if (typeof window.openModal !== "function") {
      window.openModal = function (id) {
        const m = document.getElementById(id);
        if (!m) return;
        m.classList.add("show");
        m.setAttribute("aria-hidden", "false");
        const first = m.querySelector("input, textarea, button");
        if (first) first.focus();
      };
    }
    if (typeof window.closeModal !== "function") {
      window.closeModal = function (id) {
        const m = document.getElementById(id);
        if (!m) return;
        m.classList.remove("show");
        m.setAttribute("aria-hidden", "true");
      };
    }

    // ----- Tamanhos "A4" sem scroll bobo -----
    function __sizeInfoModals() {
      const editor = document.querySelector("#info-modal .modal-content");
      if (editor && !editor.__sized) {
        editor.classList.remove("small");
        Object.assign(editor.style, {
          width: "min(980px, 96vw)",
          maxWidth: "980px",
          maxHeight: "90vh",
          overflow: "auto",
        });
        const txt = document.getElementById("infoText");
        if (txt) {
          txt.style.minHeight = "60vh";
          txt.style.resize = "vertical";
        }
        editor.__sized = true;
      }

      const hub = document.querySelector("#info-hub-modal .modal-content");
      if (hub && !hub.__sized) {
        hub.classList.remove("small");
        Object.assign(hub.style, {
          width: "min(1100px, 98vw)",
          maxWidth: "1100px",
          maxHeight: "90vh",
          overflow: "auto",
        });
        hub.__sized = true;
      }
    }

    // remove traço/hífen/dash no início do texto (se existir)
    function cleanLeadingDash(s) {
      return String(s || "")
        .replace(/^[\s\u00A0]*[—–\-−•]+[\s\u00A0]*/u, "")
        .trim();
    }

    // ===== Selo “Informações” no card =====
    window.updateProfileSecretFlag = function updateProfileSecretFlag() {
      const re = getSelectedRe();
      const reBase = reBaseFrom(re);
      const card =
        document.querySelector(".details .profile-card") ||
        document.querySelector(".profile-card") ||
        document.getElementById("details");
      if (!card || !reBase) return;

      Array.from(card.querySelectorAll(".secret-flag")).forEach((el) =>
        el.remove(),
      );

      if (window.hasSecret && window.hasSecret(reBase)) {
        const cs = getComputedStyle(card);
        if (cs.position === "static") card.style.position = "relative";
        const flag = document.createElement("span");
        flag.className = "secret-flag";
        flag.innerHTML =
          '<i class="fa fa-shield-halved" aria-hidden="true"></i>' +
          '<span class="sr-only">Informações confidenciais</span>';
        Object.assign(flag.style, {
          position: "absolute",
          right: "10px",
          bottom: "10px",
          width: "24px",
          height: "24px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "999px",
          background: "#f1f5f9",
          border: "1px solid #e2e8f0",
          color: "#475569",
          pointerEvents: "none",
          zIndex: "10",
        });
        card.appendChild(flag);
      }
    };

    // Reage a mudanças de segredo → atualiza selo e re-render da lista
    (function () {
      function updateSidebarByRerender() {
        try {
          if (typeof window.render === "function") window.render();
        } catch {}
      }
      window.addEventListener("secret-changed", function () {
        try {
          if (typeof window.updateProfileSecretFlag === "function") {
            window.updateProfileSecretFlag();
          }
        } catch {}
        updateSidebarByRerender();
      });
    })();

    // ===== Injeta modais (Auth, HUB, Editor) =====
    function ensureInfoModals() {
      // Auth
      if (!qs("#info-auth-modal")) {
        const auth = document.createElement("div");
        auth.id = "info-auth-modal";
        auth.className = "modal";
        auth.setAttribute("aria-hidden", "true");
        auth.innerHTML =
          '<div class="modal-content small">' +
          '  <button class="modal-close" aria-label="Fechar">&times;</button>' +
          '  <h3 class="modal-title"><i class="fa fa-lock"></i> Acesso restrito</h3>' +
          '  <form id="infoAuthForm" autocomplete="off" novalidate>' +
          '    <div class="field-group" style="grid-template-columns:1fr;">' +
          '      <div class="field">' +
          '        <label for="infoAuthCpf">Informe seu CPF</label>' +
          '        <input type="text" id="infoAuthCpf" class="input" placeholder="000.000.000-00" inputmode="numeric">' +
          "      </div>" +
          "    </div>" +
          '    <div style="display:flex;gap:8px;justify-content:flex-end">' +
          '      <button type="button" id="infoAuthCancel" class="btn btn-small">Cancelar</button>' +
          '      <button type="submit" id="infoAuthOk" class="btn btn-small btn-primary">' +
          '        <i class="fa fa-unlock"></i> Entrar' +
          "      </button>" +
          "    </div>" +
          "  </form>" +
          "</div>";
        document.body.appendChild(auth);
      }

      // HUB
      if (!qs("#info-hub-modal")) {
        const hub = document.createElement("div");
        hub.id = "info-hub-modal";
        hub.className = "modal";
        hub.setAttribute("aria-hidden", "true");

        const chips = [
          "Todos EM",
          "1ª Cia",
          "2ª Cia",
          "3ª Cia",
          "Força Tática",
          "RPT",
          "Transferidos",
        ];
        const keys = ["all", "1cia", "2cia", "3cia", "ft", "rpt", "transf"];
        const chipsHtml = chips
          .map((t, i) => {
            const key = keys[i];
            return (
              '<button type="button" class="chip' +
              (i === 0 ? " is-active" : "") +
              '" data-key="' +
              key +
              '">' +
              t +
              "</button>"
            );
          })
          .join("");

        hub.innerHTML =
          '<div class="modal-content" style="max-width:960px">' +
          '  <button class="modal-close" aria-label="Fechar">&times;</button>' +
          '  <h3 class="modal-title"><i class="fa fa-shield-halved"></i> Informações confidenciais</h3>' +
          '  <div class="chipbar" id="infoHubFilters" style="display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:.75rem">' +
          chipsHtml +
          "</div>" +
          '  <div class="field-group" style="grid-template-columns: 1fr auto; align-items:end;">' +
          '    <div class="field">' +
          '      <label for="infoHubRE">Digitar RE</label>' +
          '      <input type="text" id="infoHubRE" class="input" placeholder="Ex.: 123456 (sem dígito)" inputmode="numeric">' +
          "    </div>" +
          '    <div class="field">' +
          '      <button type="button" id="infoHubAdd" class="btn"><i class="fa fa-plus"></i> Adicionar</button>' +
          "    </div>" +
          "  </div>" +
          '  <div class="field" style="margin-top:.25rem">' +
          '    <ul id="infoHubList" class="mini-list"></ul>' +
          "  </div>" +
          "</div>";
        document.body.appendChild(hub);
      }

      // Editor
      if (!qs("#info-modal")) {
        const info = document.createElement("div");
        info.id = "info-modal";
        info.className = "modal";
        info.setAttribute("aria-hidden", "true");
        info.innerHTML =
          '<div class="modal-content" style="max-width:760px; position:relative">' +
          '  <button class="modal-close" aria-label="Fechar">&times;</button>' +
          '  <h3 class="modal-title"><i class="fa fa-note-sticky"></i> Informações confidenciais</h3>' +
          '  <div class="field-group" style="grid-template-columns:1fr;">' +
          '    <div class="field">' +
          '      <label for="infoText">Anotações</label>' +
          '      <textarea id="infoText" class="input" rows="12" placeholder="Anote observações confidenciais deste funcionário..."></textarea>' +
          "    </div>" +
          "  </div>" +
          '  <div style="display:flex;justify-content:flex-end;gap:8px">' +
          '    <button type="button" id="btnInfoEdit" class="icon-btn" title="Editar"><i class="fa fa-pen"></i></button>' +
          '    <button type="button" id="btnInfoDelete" class="icon-btn danger" title="Excluir"><i class="fa fa-trash"></i></button>' +
          '    <button type="button" id="btnInfoSave" class="btn btn-form" style="width:auto;padding:0 16px;margin:0">Salvar</button>' +
          "  </div>" +
          "</div>";
        document.body.appendChild(info);
      }
    }

    // ===== EmpCache =====
    const EmpCache = {
      data: null,
      async load() {
        if (typeof window.ALL_EMPLOYEES_REF === "function") {
          try {
            const viaFn = await Promise.resolve(window.ALL_EMPLOYEES_REF());
            if (Array.isArray(viaFn) && viaFn.length) {
              this.data = viaFn;
              return viaFn;
            }
          } catch {}
        }

        const guess =
          window.__ATS_ALL ||
          window.ALL_EMPLOYEES ||
          window.all ||
          window.employees ||
          window.ALL ||
          [];
        if (Array.isArray(guess) && guess.length) {
          this.data = guess;
          return guess;
        }

        try {
          const res = await fetch("http://localhost:3000/api/funcionarios");
          if (res.ok) {
            const arr = await res.json();
            if (Array.isArray(arr)) {
              this.data = arr;
              return arr;
            }
          }
        } catch {}

        const keys = Object.keys(localStorage).filter((k) =>
          /^secret:\d+$/.test(k),
        );
        this.data = keys.map((k) => ({
          re: k.split(":")[1],
          nomeCompleto: "—",
          postoGrad: "—",
          opm: "—",
        }));
        return this.data;
      },
      normalize(emp) {
        const reFull = fmtRe(
          emp.re ||
            emp.RE ||
            emp.Re ||
            emp.codigo ||
            emp.cod ||
            emp.id ||
            emp.idFuncionario ||
            emp.matricula ||
            emp.matr ||
            emp.registro ||
            emp.reNumero ||
            emp.re_num ||
            emp.reSemDigito ||
            emp.re_sem_digito ||
            "",
        );
        const reBase = reBaseFrom(reFull);

        const nome =
          emp.nomeCompleto ||
          emp.nome_completo ||
          emp.nomeCivil ||
          emp.nome_guerra ||
          emp.nomeGuerra ||
          emp.nome ||
          emp.Nome ||
          emp["nome completo"] ||
          emp["Nome Completo"] ||
          "—";

        const pg =
          emp.postoGrad ||
          emp.posto_graduacao ||
          emp.postoGraduacao ||
          emp.graduacao ||
          emp.grad ||
          emp.patente ||
          emp.pg ||
          emp.PG ||
          emp.posto ||
          emp.funcao ||
          "—";

        let opm =
          emp.opm ||
          emp.OPM ||
          emp.status ||
          emp.lotacao ||
          emp.lotação ||
          emp.unidade ||
          emp.unidadeAtual ||
          emp.companhia ||
          emp.comp ||
          emp.cia ||
          emp.CIA ||
          emp.setor ||
          emp.departamento ||
          "";

        opm = String(opm).trim();
        if (opm === "—" || opm === "-") opm = "";

        return { re: reFull, reBase, nome, pg, opm };
      },
    };

    // ===== ROSTER =====
    const ROSTER_KEY = "secret:hubRoster";
    function loadRoster() {
      try {
        const raw = localStorage.getItem(ROSTER_KEY);
        const arr = JSON.parse(raw || "[]");
        return Array.isArray(arr)
          ? [...new Set(arr.map((r) => String(r).trim()))]
          : [];
      } catch {
        return [];
      }
    }
    function saveRoster(arr) {
      try {
        localStorage.setItem(ROSTER_KEY, JSON.stringify([...new Set(arr)]));
      } catch {}
    }
    function addToRoster(re) {
      const arr = loadRoster();
      if (!arr.includes(re)) arr.push(re);
      saveRoster(arr);
    }
    function removeFromRoster(re) {
      saveRoster(loadRoster().filter((x) => x !== re));
    }

    // ===== Render do HUB =====
    async function renderHub(filterKey = "all") {
      ensureInfoModals();
      const listEl = qs("#infoHubList");
      if (!listEl) return;

      const base = (await EmpCache.load()).map(EmpCache.normalize);
      const byRe = {};
      base.forEach((e) => {
        const full = String(e.re || "").trim();
        const baseKey = e.reBase || reBaseFrom(full);
        if (full) byRe[full] = e;
        if (baseKey && !(baseKey in byRe)) byRe[baseKey] = e;
      });

      const roster = loadRoster();
      const items = roster.map((re) => {
        const ref = byRe[re] || { re: re, nome: "—", pg: "—", opm: "—" };
        return { re: re, nome: ref.nome, pg: ref.pg, opm: ref.opm };
      });

      const matchesFilter = (opm) => {
        const s = String(opm || "").toLowerCase();
        switch (filterKey) {
          case "1cia":
            return /1.?cia|1ª/.test(s);
          case "2cia":
            return /2.?cia|2ª/.test(s);
          case "3cia":
            return /3.?cia|3ª/.test(s);
          case "ft":
            return /força|ft|tática/.test(s);
          case "rpt":
            return /rpt/.test(s);
          case "transf":
            return /transfer/.test(s);
          default:
            return true;
        }
      };

      const filtered = items.filter((it) => matchesFilter(it.opm));
      filtered.sort(
        (a, b) =>
          (a.nome || "").localeCompare(b.nome || "") ||
          (a.re || "").localeCompare(b.re || ""),
      );

      const head =
        '<li class="mini-item mini-head" style="font-weight:600; background:#f8fafc">' +
        "  <span>Posto/Grad</span>" +
        "  <span>RE</span>" +
        "  <span>Nome completo</span>" +
        '  <span style="text-align:right;">&nbsp;</span>' +
        "</li>";

      const rows = filtered
        .map((it) => {
          const pgTxt = cleanLeadingDash(it.pg) || "—";
          const opmVal = (it.opm || "").trim();
          const opmTag =
            opmVal && opmVal !== "—" && opmVal !== "-"
              ? '<span class="tag">' + opmVal + "</span>"
              : "";
          return (
            '<li class="mini-item emp-row" data-re="' +
            it.re +
            '" tabindex="0" role="button" style="cursor:pointer">' +
            '  <span style="display:flex;gap:.5rem;align-items:center">' +
            opmTag +
            "    <span>" +
            pgTxt +
            "</span>" +
            "  </span>" +
            "  <span>" +
            (it.re || "—") +
            "</span>" +
            '  <span class="col-name">' +
            (it.nome || "—") +
            "</span>" +
            '  <span class="row-actions" style="text-align:right;">' +
            '    <button type="button" class="icon-btn danger hub-del" title="Remover da lista"><i class="fa fa-trash"></i></button>' +
            "  </span>" +
            "</li>"
          );
        })
        .join("");

      listEl.innerHTML = head + rows;
      listEl.style.display = "grid";
      listEl.style.gap = ".5rem";
      qsa(".mini-item", listEl).forEach((li) => {
        li.style.display = "grid";
        li.style.gridTemplateColumns = "1.2fr 0.8fr 2fr auto";
        li.style.alignItems = "center";
      });
    }

    // ===== Atualiza escudos na sidebar (fallback simples) =====
    function refreshSidebarSecretFlags() {
      try {
        if (typeof window.render === "function") {
          window.render();
        } else {
          document
            .querySelectorAll(".secret-flag,.secretBadge,.secret-dot")
            .forEach((el) => el.remove());
        }
      } catch {}
    }

    // ===== Eventos do HUB =====
    function armHubEvents() {
      ensureInfoModals();

      const hubClose = qs("#info-hub-modal .modal-close");
      if (hubClose && !hubClose.__armed) {
        hubClose.addEventListener("click", () => window.closeModal("info-hub-modal"));
        hubClose.__armed = true;
      }

      const bar = qs("#infoHubFilters");
      if (bar && !bar.__armed) {
        bar.addEventListener("click", (e) => {
          const btn = e.target.closest(".chip");
          if (!btn) return;
          qsa(".chip", bar).forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
          renderHub(btn.dataset.key);
        });
        bar.__armed = true;
      }

      const reInp = qs("#infoHubRE");
      const addBtn = qs("#infoHubAdd");

      // Importante: deixar sem máscara para digitar SEM DV (formato "123456").
      // if (reInp) applyReMask(reInp);

      const doAdd = () => {
        const raw = fmtRe(reInp ? reInp.value || "" : "");
        const re = reBaseFrom(raw); // usa sempre BASE (sem DV)
        if (!re) {
          alert("Digite o RE SEM o dígito verificador (ex.: 123456).");
          if (reInp) reInp.focus();
          return;
        }
        addToRoster(re);
        setSelectedRe(re);
        if (typeof window.openInfoModal === "function") window.openInfoModal();
        const activeChip = qs("#infoHubFilters .chip.is-active");
        const active =
          (activeChip && activeChip.dataset ? activeChip.dataset.key : "all") ||
          "all";
        renderHub(active);
      };

      if (addBtn && !addBtn.__armed) {
        addBtn.addEventListener("click", (e) => {
          e.preventDefault();
          doAdd();
        });
        addBtn.__armed = true;
      }
      if (reInp && !reInp.__enterArmed) {
        reInp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            doAdd();
          }
        });
        reInp.__enterArmed = true;
      }

      const list = qs("#infoHubList");
      if (list && !list.__armed) {
        const openFromLi = (li) => {
          const re = li ? li.dataset.re : "";
          if (!re) return;
          setSelectedRe(re);
          if (typeof window.openInfoModal === "function") window.openInfoModal();
        };

        list.addEventListener("click", (e) => {
          const delBtn = e.target.closest(".hub-del");
          if (delBtn) {
            e.preventDefault();
            e.stopPropagation();

            const li = e.target.closest("li.emp-row");
            const re = li ? li.dataset.re : "";
            if (!re) return;

            if (
              !confirm(
                "Remover este RE da lista e limpar as anotações confidenciais?",
              )
            ) {
              return;
            }

            try {
              const digits = onlyDigitsLocal(re);
              const base = reBaseFrom(re);
              if (typeof window.clearSecret === "function") {
                window.clearSecret(digits);
                window.clearSecret(base);
              } else {
                try {
                  localStorage.removeItem("secret:" + digits);
                } catch {}
                try {
                  localStorage.removeItem("secret:" + base);
                } catch {}
                try {
                  window.dispatchEvent(
                    new CustomEvent("secret-changed", {
                      detail: { re: base, has: false },
                    }),
                  );
                } catch {}
              }
            } catch (err) {
              console.warn("[ATS] erro ao limpar confidencial pelo HUB:", err);
            }

            removeFromRoster(re);
            try {
              if (li && typeof li.remove === "function") li.remove();
            } catch {}

            try {
              if (typeof window.updateProfileSecretFlag === "function") {
                window.updateProfileSecretFlag();
              }
            } catch {}
            refreshSidebarSecretFlags();

            const activeChip = qs("#infoHubFilters .chip.is-active");
            const active =
              (activeChip && activeChip.dataset
                ? activeChip.dataset.key
                : "all") || "all";
            renderHub(active);

            return;
          }

          const li = e.target.closest("li.emp-row");
          if (li) openFromLi(li);
        });

        list.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            const li = e.target.closest("li.emp-row");
            if (li) {
              e.preventDefault();
              openFromLi(li);
            }
          }
          if (e.key === "Delete" || e.key === "Backspace") {
            const li = e.target.closest("li.emp-row");
            const re = li ? li.dataset.re : "";
            if (
              re &&
              confirm(
                "Remover este RE da lista e limpar as anotações confidenciais?",
              )
            ) {
              try {
                const digits = onlyDigitsLocal(re);
                const base = reBaseFrom(re);
                if (typeof window.clearSecret === "function") {
                  window.clearSecret(digits);
                  window.clearSecret(base);
                } else {
                  try {
                    localStorage.removeItem("secret:" + digits);
                  } catch {}
                  try {
                    localStorage.removeItem("secret:" + base);
                  } catch {}
                  try {
                    window.dispatchEvent(
                      new CustomEvent("secret-changed", {
                        detail: { re: base, has: false },
                      }),
                    );
                  } catch {}
                }
              } catch (err) {
                console.warn(
                  "[ATS] erro ao limpar confidencial pelo HUB (teclado):",
                  err,
                );
              }

              removeFromRoster(re);
              const activeChip = qs("#infoHubFilters .chip.is-active");
              const active =
                (activeChip && activeChip.dataset
                  ? activeChip.dataset.key
                  : "all") || "all";
              renderHub(active);
              refreshSidebarSecretFlags();
            }
          }
        });

        list.__armed = true;
      }
    }

    // ===== Editor =====
    function armEditorEvents() {
      ensureInfoModals();

      const infoClose = qs("#info-modal .modal-close");
      if (infoClose && !infoClose.__armed) {
        infoClose.addEventListener("click", () => window.closeModal("info-modal"));
        infoClose.__armed = true;
      }

      const btnEdit = qs("#btnInfoEdit");
      if (btnEdit && !btnEdit.__armed) {
        btnEdit.addEventListener("click", () => {
          const tx = qs("#infoText");
          if (tx) {
            tx.readOnly = false;
            tx.focus();
            tx.selectionStart = tx.value.length;
          }
        });
        btnEdit.__armed = true;
      }

      const btnDel = qs("#btnInfoDelete");
      if (btnDel && !btnDel.__armed) {
        btnDel.addEventListener("click", () => {
          const re = getSelectedRe();
          const reBase = reBaseFrom(re);
          if (!reBase) return;
          if (
            confirm(
              "Apagar as informações confidenciais deste funcionário?",
            )
          ) {
            if (typeof window.setSecret === "function")
              window.setSecret(reBase, "");
            const tx = qs("#infoText");
            if (tx) {
              tx.value = "";
              tx.readOnly = false;
            }
            if (
              typeof window.updateProfileSecretFlag === "function"
            )
              window.updateProfileSecretFlag();
          }
        });
        btnDel.__armed = true;
      }

      const btnSave = qs("#btnInfoSave");
      if (btnSave && !btnSave.__ats_save_capture_armed) {
        const handler = (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          if (btnSave.__ats_saving) return;
          btnSave.__ats_saving = true;
          setTimeout(() => (btnSave.__ats_saving = false), 700);

          const re = getSelectedRe();
          const reBase = reBaseFrom(re);
          if (!reBase) return false;

          const tx = qs("#infoText");
          const val = tx ? tx.value || "" : "";
          if (typeof window.setSecret === "function")
            window.setSecret(reBase, val);
          if (typeof window.updateProfileSecretFlag === "function")
            window.updateProfileSecretFlag();

          alert("Informações salvas.");

          if (typeof window.closeModal === "function")
            window.closeModal("info-modal");

          if (modalShown("info-hub-modal")) {
            const activeChip = qs("#infoHubFilters .chip.is-active");
            const active =
              (activeChip && activeChip.dataset
                ? activeChip.dataset.key
                : "all") || "all";
            renderHub(active);
          }
          return false;
        };
        btnSave.addEventListener("click", handler, true);
        btnSave.__ats_save_capture_armed = true;
      }
    }

    // ===== Fluxo de autenticação =====
    function handleInfoAuthOk() {
      const inp = document.getElementById("infoAuthCpf");
      const cpf = (inp ? inp.value : "").trim();

      if (!cpf) {
        alert("Informe o CPF.");
        if (inp) inp.focus();
        return false;
      }
      if (
        !(
          typeof window.isCpfAuthorized === "function" &&
          window.isCpfAuthorized(cpf)
        )
      ) {
        alert("CPF não autorizado.");
        if (inp) inp.focus();
        return false;
      }

      try {
        sessionStorage.setItem("atsInfoViewerCpf", onlyDigitsLocal(cpf));
      } catch {}

      if (typeof window.closeModal === "function")
        window.closeModal("info-auth-modal");

      const openHubSafe = () => {
        try {
          if (typeof window.openInfoHub === "function") {
            window.openInfoHub();
            return;
          }
          ensureInfoModals();
          armHubEvents && armHubEvents();
          const chip = document.querySelector(
            "#infoHubFilters .chip.is-active",
          );
          const key =
            (chip && chip.dataset ? chip.dataset.key : "all") || "all";
          Promise.resolve(renderHub(key)).then(() => {
            if (typeof window.openModal === "function")
              window.openModal("info-hub-modal");
            setTimeout(() => {
              const el = document.getElementById("infoHubRE");
              if (el) el.focus();
            }, 0);
          });
        } catch (err) {
          console.error("[ATS] Falha ao abrir HUB", err);
        }
      };

      try {
        requestAnimationFrame(openHubSafe);
      } catch {
        setTimeout(openHubSafe, 0);
      }

      return false;
    }

    // ===== APIs expostas =====
    window.openInfoAuth = function openInfoAuth() {
      ensureInfoModals();

      const authClose = qs("#info-auth-modal .modal-close");
      if (authClose && !authClose.__armed) {
        authClose.addEventListener("click", () =>
          window.closeModal("info-auth-modal"),
        );
        authClose.__armed = true;
      }
      const authCancel = qs("#infoAuthCancel");
      if (authCancel && !authCancel.__armed) {
        authCancel.addEventListener("click", () =>
          window.closeModal("info-auth-modal"),
        );
        authCancel.__armed = true;
      }

      const authCpf = qs("#infoAuthCpf");
      if (authCpf && !authCpf.__masked) {
        try {
          if (typeof window.applyCpfMask === "function")
            window.applyCpfMask(authCpf);
        } catch {}
        authCpf.__masked = true;
      }

      const form = qs("#infoAuthForm");
      if (form && !form.__armed) {
        const submitHandler = (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          handleInfoAuthOk();
          return false;
        };
        form.addEventListener("submit", submitHandler, true);
        form.__armed = true;
      }

      const ok = qs("#infoAuthOk");
      if (ok && !ok.__armed) {
        ok.addEventListener(
          "click",
          (e) => {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            handleInfoAuthOk();
            return false;
          },
          true,
        );
        ok.__armed = true;
      }

      if (authCpf && !authCpf.__enterArmed) {
        authCpf.addEventListener(
          "keydown",
          (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              e.stopImmediatePropagation();
              handleInfoAuthOk();
              return false;
            }
          },
          true,
        );
        authCpf.__enterArmed = true;
      }

      window.openModal("info-auth-modal");
      setTimeout(() => {
        if (authCpf) authCpf.focus();
      }, 0);
    };

    window.openInfoHub = async function openInfoHub() {
      ensureInfoModals();
      __sizeInfoModals();
      armHubEvents();
      const activeChip = qs("#infoHubFilters .chip.is-active");
      const key =
        (activeChip && activeChip.dataset ? activeChip.dataset.key : "all") ||
        "all";
      await renderHub(key);
      const hub = document.getElementById("info-hub-modal");
      if (hub) hub.style.zIndex = "10000";
      window.openModal("info-hub-modal");
      setTimeout(() => {
        const el = qs("#infoHubRE");
        if (el) el.focus();
      }, 0);
    };

    window.openInfoModal = function openInfoModal() {
      ensureInfoModals();
      armEditorEvents();
      const re = getSelectedRe();
      const reBase = reBaseFrom(re);
      if (!reBase) {
        alert("Selecione ou digite um RE primeiro.");
        return;
      }
      const tx = qs("#infoText");
      if (tx) {
        tx.value =
          (typeof window.getSecret === "function"
            ? window.getSecret(reBase)
            : "") || "";
        tx.readOnly = !!tx.value;
      }
      const info = document.getElementById("info-modal");
      if (info) info.style.zIndex = "10001";
      window.openModal("info-modal");
    };

    // ===== Hotkey (Ctrl+Alt+I) → Auth → HUB =====
    if (!window.__infoHotkeyArmed) {
      document.addEventListener("keydown", (e) => {
        if (e.ctrlKey && e.altKey && String(e.key).toLowerCase() === "i") {
          e.preventDefault();
          if (typeof window.openInfoAuth === "function")
            window.openInfoAuth();
        }
      });
      window.__infoHotkeyArmed = true;
    }

    // Atualiza o selo no card inicialmente
    try {
      if (typeof window.updateProfileSecretFlag === "function") {
        window.updateProfileSecretFlag();
      }
    } catch {}
  }; // fim de run

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run, { once: true });
  } else {
    run();
  }
})(); // fecha wrapper principal

// Evita que o submit do auth seja capturado por handlers globais do app
document.addEventListener(
  "submit",
  (e) => {
    const f = e.target;
    if (f && f.id === "infoAuthForm") {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }
  },
  true,
); // CAPTURE