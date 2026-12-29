document.addEventListener("DOMContentLoaded", () => {
    const tabs = [...document.querySelectorAll(".tool-tab")];
    const panels = [...document.querySelectorAll(".tool-panel")];
    const backToTop = document.getElementById("backToTop");

    function activateTab(tabName) {
        const selectedTab = tabs.find(tab => tab.dataset.tab === tabName);
        const selectedPanel = document.getElementById(`panel-${tabName}`);

        if (!selectedTab || !selectedPanel) return;

        tabs.forEach(tab => {
            const active = tab === selectedTab;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
            tab.setAttribute("tabindex", active ? "0" : "-1");
        });

        panels.forEach(panel => {
            const active = panel === selectedPanel;
            panel.classList.toggle("active", active);
            panel.hidden = !active;
        });

        selectedPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            activateTab(tab.dataset.tab);
        });
    });

    if (backToTop) {
        backToTop.addEventListener("click", () => {
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    }

    // Load each tool safely so one error never breaks other tools
    const modules = [
        { path: "./merge.js", fn: "initMerge" },
        { path: "./split.js", fn: "initSplit" },
        { path: "./image-to-pdf.js", fn: "initImageToPdf" },
        { path: "./protect.js", fn: "initProtect" },
        { path: "./unprotect.js", fn: "initUnprotect" },
        { path: "./compare.js", fn: "initCompare" },
        { path: "./esign.js", fn: "initEsign" }
    ];

    modules.forEach(async (mod) => {
        try {
            const imported = await import(mod.path);
            if (typeof imported[mod.fn] === "function") {
                imported[mod.fn]();
            }
        } catch (err) {
            console.error(`Error loading ${mod.path}:`, err);
        }
    });
});
