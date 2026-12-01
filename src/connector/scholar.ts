import type { DesktopSaveSummary } from "./desktop-connector";
import { collectScholarResults } from "./scholar-dom";
function button(label: string, className = "htx-button") {
    const element = document.createElement("button");
    element.type = "button";
    element.className = className;
    element.textContent = label;
    return element;
}
async function send(action: string, data: Record<string, unknown>) {
    const result = await chrome.runtime.sendMessage({ action, ...data });
    if (!result?.ok)
        throw Error(result?.error || "HighTex tidak dapat menerima referensi.");
    const outcome = result.data as Partial<DesktopSaveSummary> & { count?: number };
    if (outcome?.errors?.length) throw Error(outcome.errors.join(" "));
    return outcome ?? {};
}
function attach() {
    if (!document.getElementById("htx-scholar-styles")) {
        const style = document.createElement("style");
        style.id = "htx-scholar-styles";
        style.textContent = `.htx-button{font:500 12px system-ui!important;border:1px solid #dedede!important;color:#262626!important;background:#f5f5f5!important;border-radius:6px!important;padding:5px 9px!important;margin:4px 6px 4px 0!important;cursor:pointer!important}.htx-button:disabled{opacity:.6!important;cursor:wait!important}.htx-controls{display:flex;align-items:center;gap:5px;margin-top:7px}.htx-check{accent-color:#262626;margin-right:4px}.htx-toolbar{font:13px system-ui;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 14px;border:1px solid #dedede;border-radius:9px;background:#fafafa;margin:12px 0 20px;color:#262626}.htx-toolbar strong{margin-right:auto}.htx-toolbar [role=status]{width:100%;font-size:12px}`;
        document.head.append(style);
    }
    const cards = [...document.querySelectorAll(".gs_r.gs_or, .gsc_a_tr")];
    const results = collectScholarResults();
    for (const [index, card] of cards.entries()) {
        const result = results.find(result => result.id === (card.getAttribute("data-cid") || card.getAttribute("data-aid") || String(index)));
        if (!result) continue;
        const previous = card.querySelector<HTMLElement>("[data-hightex-result]");
        const signature = JSON.stringify(result.reference);
        if (previous?.dataset.hightexSignature === signature) continue;
        previous?.remove();
        const controls = document.createElement("div");
        controls.className = "htx-controls";
        controls.dataset.hightexResult = result.id;
        controls.dataset.hightexSignature = signature;
        const label = document.createElement("label");
        label.title = "Pilih referensi untuk disimpan bersama";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "htx-check";
        checkbox.dataset.hightexSelect = result.id;
        checkbox.setAttribute("aria-label", `Pilih ${result.reference.title}`);
        label.append(checkbox);
        const save = button("＋ Simpan ke HighTex");
        save.addEventListener("click", () => {
            save.disabled = true;
            save.textContent = "Menyimpan…";
            void send("connector:scholar-capture", { references: [result.reference] }).then(result => { save.textContent = result.queued ? "Menunggu HighTex" : "Tersimpan di HighTex"; })
                .catch(error => { save.textContent = "Coba lagi"; save.title = error.message; }).finally(() => { save.disabled = false; });
        });
        controls.append(label, save);
        const parent = card.querySelector(".gs_fl") || card.querySelector(".gsc_a_t") || card;
        parent.append(controls);
    }
    if (results.length && !document.querySelector("[data-hightex-toolbar]")) {
        const toolbar = document.createElement("div");
        toolbar.className = "htx-toolbar";
        toolbar.dataset.hightexToolbar = "";
        const title = document.createElement("strong");
        title.textContent = "HighTex";
        const logo = document.createElement("img");
        logo.src = chrome.runtime.getURL("icons/icon32.png");
        logo.alt = "";
        logo.width = 20; logo.height = 20;
        const select = button("Pilih semua");
        select.addEventListener("click", () => {
            const checks = [...document.querySelectorAll<HTMLInputElement>("[data-hightex-select]")];
            const checked = checks.some(check => !check.checked);
            checks.forEach(check => { check.checked = checked; });
            select.textContent = checked ? "Batal pilih" : "Pilih semua";
        });
        const status = document.createElement("span");
        status.setAttribute("role", "status");
        const save = button("Simpan terpilih");
        save.addEventListener("click", () => {
            const selected = new Set([...document.querySelectorAll<HTMLInputElement>("[data-hightex-select]:checked")].map(check => check.dataset.hightexSelect));
            const references = collectScholarResults().filter(result => selected.has(result.id)).map(result => result.reference);
            if (!references.length) {
                status.textContent = "Pilih hasil pencarian terlebih dahulu.";
                return;
            }
            save.disabled = true;
            void send("connector:scholar-capture", { references }).then(result => { status.textContent = result.queued ? `${result.queued} referensi menunggu HighTex.` : `${result.saved} referensi tersimpan di HighTex.`; })
                .catch(error => { status.textContent = error.message; }).finally(() => { save.disabled = false; });
        });
        const open = button("Buka workspace ↗");
        open.addEventListener("click", () => { void send("connector:open-workspace", {}).catch(error => { status.textContent = error.message; }); });
        toolbar.append(logo, title, select, save, open, status);
        const parent = document.querySelector("#gs_res_ccl_mid, #gs_res_ccl, #gsc_a_tw");
        if (parent)
            parent.prepend(toolbar);
    }
    for (const popup of document.querySelectorAll("#gs_cit, #gsc_oci, .gsc_oci_merged_snippet")) {
        if (popup.querySelector("[data-hightex-export]"))
            continue;
        const bib = [...popup.querySelectorAll<HTMLAnchorElement>("a[href]")].find(anchor => {
            try {
                return new URL(anchor.href).pathname === "/scholar.bib";
            }
            catch {
                return false;
            }
        });
        if (!bib)
            continue;
        const exportButton = button("Export BibTeX to HighTex");
        exportButton.dataset.hightexExport = "";
        exportButton.addEventListener("click", () => {
            exportButton.disabled = true;
            exportButton.textContent = "Mengambil BibTeX…";
            void send("connector:scholar-bibtex", { url: bib.href }).then(result => { exportButton.textContent = result.queued ? "Menunggu HighTex" : "Tersimpan di HighTex"; })
                .catch(error => { exportButton.textContent = "Coba lagi"; exportButton.title = error.message; })
                .finally(() => { exportButton.disabled = false; });
        });
        bib.insertAdjacentElement("afterend", exportButton);
    }
}
let scheduled = false;
const observer = new MutationObserver(() => { if (!scheduled) {
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; attach(); });
} });
observer.observe(document.body, { childList: true, subtree: true });
attach();
chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.action === "connector:scholar-results") {
        respond({ results: collectScholarResults() });
        return false;
    }
    return false;
});
