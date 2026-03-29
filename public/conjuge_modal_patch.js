/* ========================================================================
   ATS — conjuge_modal_patch.js
   - Substitui a lógica de "DN do cônjuge" por "Orgão Público"
   - Abre modal menor para detalhes do local de trabalho do cônjuge
   - Mostra ícone no Profile Card quando houver orgaoPublico preenchido
   - Admin: pode editar/excluir/salvar
   - Readonly: apenas visualiza (sem botões no rodapé)
   ======================================================================== */
(function () {
    if (window.__ATS_CONJUGE_MODAL_PATCH__) return;
    window.__ATS_CONJUGE_MODAL_PATCH__ = true;

    const qs = (sel, root = document) => root.querySelector(sel);
    const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const onlyDigitsLocal = (s) => String(s || "").replace(/\D/g, "");

    function isAdmin() {
        return window.__ATS_AUTH?.ok && window.__ATS_AUTH?.role === "admin";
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

    function getSelectedReSafe() {
        try {
            if (typeof window.getSelectedRe === "function") return String(window.getSelectedRe() || "").trim();
            return String(window.__ATS_SELECTED_RE || "").trim();
        } catch {
            return "";
        }
    }

    function getSelectedEmployee() {
        const re = getSelectedReSafe();
        const list = Array.isArray(window.all) ? window.all : [];
        return list.find((x) => String(x?.re || "").trim() === re) || null;
    }

    function getFormEmployeePayload() {
        const orgao = String(qs("#orgaoPublico")?.value || "").trim();
        const detalhes = String(qs("#orgaoPublicoDetalhes")?.value || "").trim();
        return { orgaoPublico: orgao, orgaoPublicoDetalhes: detalhes };
    }

    function syncConjugeInfoButtonInForm() {
        const sel = qs("#orgaoPublico");
        const btn = qs("#btnConjugeInfo");
        if (!sel || !btn) return;

        const hasValue = !!String(sel.value || "").trim();
        btn.style.display = hasValue ? "inline-flex" : "none";
    }

    function applyConjugeReadonlyState(readonly) {
        const tx = qs("#conjugeInfoText");
        if (tx) tx.readOnly = !!readonly;
    }

    function applyConjugeActionsVisibility() {
        const footer = qs("#conjugeInfoActions");
        if (!footer) return;
        footer.style.display = isAdmin() ? "flex" : "none";
    }

    function ensureConjugeModal() {
        if (document.getElementById("conjuge-info-modal")) return;

        const modal = document.createElement("div");
        modal.id = "conjuge-info-modal";
        modal.className = "modal";
        modal.setAttribute("aria-hidden", "true");

        modal.innerHTML = `
      <div class="modal-content" style="max-width:560px; width:min(560px, 94vw);">
        <button class="modal-close" aria-label="Fechar">&times;</button>

        <h3 class="modal-title" style="display:flex; align-items:center; gap:8px;">
          <i class="fa-solid fa-building-shield"></i>
          Informações do cônjuge
        </h3>

        <div class="field-group" style="grid-template-columns:1fr;">
          <div class="field">
            <label for="conjugeInfoOrgao">Orgão Público</label>
            <input type="text" id="conjugeInfoOrgao" class="input" readonly>
          </div>

          <div class="field">
            <label for="conjugeInfoText">Local de trabalho / detalhes</label>
            <textarea
                id="conjugeInfoText"
                class="input"
                rows="6"
                maxlength="300"
                style="height:auto; min-height:132px; resize:vertical; line-height:1.35;"
                placeholder="Ex.: batalhão, unidade, setor, função, observações..."
                ></textarea>
          </div>
        </div>

        <div
          id="conjugeInfoActions"
          style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;"
        >
          <button type="button" id="btnConjugeInfoEdit" class="icon-btn" title="Editar" aria-label="Editar">
            <i class="fa-solid fa-pen"></i>
          </button>

          <button type="button" id="btnConjugeInfoDelete" class="icon-btn danger" title="Excluir" aria-label="Excluir">
            <i class="fa-solid fa-trash"></i>
          </button>

          <button
            type="button"
            id="btnConjugeInfoSave"
            class="btn primary"
            style="width:auto; padding:0 16px;"
          >
            Salvar
          </button>
        </div>
      </div>
    `;

        document.body.appendChild(modal);

        const closeBtn = qs(".modal-close", modal);
        if (closeBtn && !closeBtn.__armed) {
            closeBtn.addEventListener("click", () => {
                if (typeof window.closeModal === "function") window.closeModal("conjuge-info-modal");
                else {
                    modal.classList.remove("show");
                    modal.setAttribute("aria-hidden", "true");
                }
            });
            closeBtn.__armed = true;
        }

        if (!modal.__armedBg) {
            modal.addEventListener("click", (e) => {
                if (e.target !== modal) return;
                if (typeof window.closeModal === "function") window.closeModal("conjuge-info-modal");
                else {
                    modal.classList.remove("show");
                    modal.setAttribute("aria-hidden", "true");
                }
            });
            modal.__armedBg = true;
        }
    }

    function openConjugeModalFromForm() {
        ensureConjugeModal();

        const orgao = String(qs("#orgaoPublico")?.value || "").trim();
        if (!orgao) return;

        const detalhes = String(qs("#orgaoPublicoDetalhes")?.value || "").trim();

        const modal = qs("#conjuge-info-modal");
        const inpOrgao = qs("#conjugeInfoOrgao");
        const tx = qs("#conjugeInfoText");

        if (!modal || !inpOrgao || !tx) return;

        modal.dataset.source = "form";
        inpOrgao.value = orgao;
        tx.value = detalhes;

        applyConjugeActionsVisibility();
        applyConjugeReadonlyState(!isAdmin());

        if (typeof window.openModal === "function") window.openModal("conjuge-info-modal");
        else {
            modal.classList.add("show");
            modal.setAttribute("aria-hidden", "false");
        }
    }

    function openConjugeModalFromProfile() {
        ensureConjugeModal();

        const f = getSelectedEmployee();
        if (!f) return;

        const orgao = String(f.orgaoPublico || "").trim();
        if (!orgao) return;

        const detalhes = String(f.orgaoPublicoDetalhes || "").trim();

        const modal = qs("#conjuge-info-modal");
        const inpOrgao = qs("#conjugeInfoOrgao");
        const tx = qs("#conjugeInfoText");

        if (!modal || !inpOrgao || !tx) return;

        modal.dataset.source = "profile";
        modal.dataset.re = String(f.re || "").trim();

        inpOrgao.value = orgao;
        tx.value = detalhes;

        applyConjugeActionsVisibility();
        applyConjugeReadonlyState(!isAdmin());

        if (typeof window.openModal === "function") window.openModal("conjuge-info-modal");
        else {
            modal.classList.add("show");
            modal.setAttribute("aria-hidden", "false");
        }
    }

    function closeConjugeModal() {
        if (typeof window.closeModal === "function") {
            window.closeModal("conjuge-info-modal");
            return;
        }
        const modal = qs("#conjuge-info-modal");
        if (!modal) return;
        modal.classList.remove("show");
        modal.setAttribute("aria-hidden", "true");
    }

    async function saveConjugeFromProfile() {
        const modal = qs("#conjuge-info-modal");
        const re = String(modal?.dataset.re || "").trim();
        if (!re) return;

        const orgao = String(qs("#conjugeInfoOrgao")?.value || "").trim();
        const detalhes = String(qs("#conjugeInfoText")?.value || "").trim();

        try {
            const fd = new FormData();
            fd.set("orgaoPublico", orgao);
            fd.set("orgaoPublicoDetalhes", detalhes);

            const resp = await fetch(`/api/funcionarios/${encodeURIComponent(re)}`, {
                method: "PUT",
                body: fd,
                credentials: "include",
            });

            const txt = await resp.text().catch(() => "");
            let json = null;
            try { json = JSON.parse(txt || "{}"); } catch { }

            if (!resp.ok) {
                throw new Error(json?.message || txt || `HTTP ${resp.status}`);
            }

            if (Array.isArray(window.all)) {
                const idx = window.all.findIndex((x) => String(x?.re || "").trim() === re);
                if (idx >= 0) {
                    window.all[idx] = { ...window.all[idx], orgaoPublico: orgao, orgaoPublicoDetalhes: detalhes };
                }
            }

            const updated = getSelectedEmployee();
            if (updated && typeof window.openDetails === "function") {
                window.openDetails(updated);
            } else if (typeof window.render === "function") {
                window.render();
            }

            alert("Informações do cônjuge salvas.");
            closeConjugeModal();
        } catch (err) {
            console.error("[ATS] Falha ao salvar informações do cônjuge:", err);
            alert("Falha ao salvar informações do cônjuge.");
        }
    }

    function saveConjugeFromForm() {
        const hidden = qs("#orgaoPublicoDetalhes");
        const tx = qs("#conjugeInfoText");
        if (hidden && tx) hidden.value = tx.value || "";
        closeConjugeModal();
    }

    function clearConjugeInForm() {
        const hidden = qs("#orgaoPublicoDetalhes");
        if (hidden) hidden.value = "";
        const tx = qs("#conjugeInfoText");
        if (tx) tx.value = "";
    }

    function armEvents() {
        ensureConjugeModal();

        if (!document.__atsConjugePatchArmed) {
            document.__atsConjugePatchArmed = true;

            document.addEventListener("change", (e) => {
                const sel = e.target.closest("#orgaoPublico");
                if (!sel) return;

                const value = String(sel.value || "").trim();
                syncConjugeInfoButtonInForm();

                if (!value) {
                    clearConjugeInForm();
                    return;
                }

                openConjugeModalFromForm();
            });

            document.addEventListener("click", async (e) => {
                const btnForm = e.target.closest("#btnConjugeInfo");
                if (btnForm) {
                    e.preventDefault();
                    openConjugeModalFromForm();
                    return;
                }

                const btnCard = e.target.closest("[data-action='open-conjuge-info']");
                if (btnCard) {
                    e.preventDefault();
                    openConjugeModalFromProfile();
                    return;
                }

                const btnEdit = e.target.closest("#btnConjugeInfoEdit");
                if (btnEdit) {
                    if (!isAdmin()) return;
                    applyConjugeReadonlyState(false);
                    qs("#conjugeInfoText")?.focus();
                    return;
                }

                const btnDelete = e.target.closest("#btnConjugeInfoDelete");
                if (btnDelete) {
                    if (!isAdmin()) return;
                    if (!confirm("Apagar os detalhes do local de trabalho do cônjuge?")) return;

                    const tx = qs("#conjugeInfoText");
                    if (tx) {
                        tx.value = "";
                        tx.readOnly = false;
                        tx.focus();
                    }
                    return;
                }

                const btnSave = e.target.closest("#btnConjugeInfoSave");
                if (btnSave) {
                    if (!isAdmin()) return;

                    const source = String(qs("#conjuge-info-modal")?.dataset.source || "");
                    if (source === "profile") {
                        await saveConjugeFromProfile();
                        return;
                    }

                    saveConjugeFromForm();
                }
            });
        }

        setTimeout(() => {
            try { syncConjugeInfoButtonInForm(); } catch { }
        }, 0);
    }

    function patchHandleEditBridge() {
        if (window.__ATS_CONJUGE_PATCH_HANDLE_EDIT__) return;
        window.__ATS_CONJUGE_PATCH_HANDLE_EDIT__ = true;

        const original = window.handleEdit;
        if (typeof original !== "function") return;

        const patched = function (...args) {
            const out = original.apply(this, args);

            try {
                const func = args[0];
                const sel = qs("#orgaoPublico");
                const hidden = qs("#orgaoPublicoDetalhes");

                if (sel) sel.value = String(func?.orgaoPublico || "");
                if (hidden) hidden.value = String(func?.orgaoPublicoDetalhes || "");

                syncConjugeInfoButtonInForm();
            } catch (err) {
                console.warn("[ATS] patch conjuge handleEdit falhou:", err);
            }

            return out;
        };

        patched.__atsConjugePatched = true;
        window.handleEdit = patched;
    }

    function boot() {
        armEvents();
        patchHandleEditBridge();

        document.addEventListener("click", (ev) => {
            const btnNovo = ev.target.closest("#add-member-btn");
            if (!btnNovo) return;

            setTimeout(() => {
                const sel = qs("#orgaoPublico");
                const hidden = qs("#orgaoPublicoDetalhes");
                if (sel) sel.value = "";
                if (hidden) hidden.value = "";
                syncConjugeInfoButtonInForm();
            }, 0);
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot, { once: true });
    } else {
        boot();
    }

    window.syncConjugeInfoButtonInForm = syncConjugeInfoButtonInForm;
    window.openConjugeModalFromProfile = openConjugeModalFromProfile;
})();