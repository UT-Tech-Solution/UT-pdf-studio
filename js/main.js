import { initMerge } from "./merge.js";
import { initSplit } from "./split.js";
import { initImageToPdf } from "./image-to-pdf.js";
import { initProtect } from "./protect.js";
import { initUnprotect } from "./unprotect.js";
import { initCompare } from "./compare.js";
import { initEsign } from "./esign.js";

document.addEventListener("DOMContentLoaded", () => {
    const tabs = [...document.querySelectorAll(".tool-tab")];
    const panels = [...document.querySelectorAll(".tool-panel")];

    const backToTop = document.getElementById("backToTop");

    function activateTab(tabName) {
        const selectedTab = tabs.find(
            tab => tab.dataset.tab === tabName
        );

        const selectedPanel = document.getElementById(
            `panel-${tabName}`
        );

        if (!selectedTab || !selectedPanel) return;

        tabs.forEach(tab => {
            const active = tab === selectedTab;

            tab.classList.toggle("active", active);
            tab.setAttribute(
                "aria-selected",
                active ? "true" : "false"
            );
            tab.setAttribute("tabindex", active ? "0" : "-1");
        });

        panels.forEach(panel => {
            const active = panel === selectedPanel;

            panel.classList.toggle("active", active);
            panel.hidden = !active;
        });

        selectedPanel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            activateTab(tab.dataset.tab);
        });

        tab.addEventListener("keydown", event => {
            const currentIndex = tabs.indexOf(tab);
            let nextIndex = currentIndex;

            if (event.key === "ArrowDown" ||
                event.key === "ArrowRight") {
                nextIndex = (currentIndex + 1) % tabs.length;
            } else if (
                event.key === "ArrowUp" ||
                event.key === "ArrowLeft"
            ) {
                nextIndex =
                    (currentIndex - 1 + tabs.length) % tabs.length;
            } else if (event.key === "Home") {
                nextIndex = 0;
            } else if (event.key === "End") {
                nextIndex = tabs.length - 1;
            } else {
                return;
            }

            event.preventDefault();
            tabs[nextIndex].focus();
            activateTab(tabs[nextIndex].dataset.tab);
        });
    });

    function initializeTool(initializer, name) {
        try {
            initializer();
        } catch (error) {
            console.error(`Unable to initialize ${name}:`, error);
        }
    }

    initializeTool(initMerge, "PDF Merge");
    initializeTool(initSplit, "PDF Split");
    initializeTool(initImageToPdf, "Image to PDF");
    initializeTool(initProtect, "PDF Protect");
    initializeTool(initUnprotect, "PDF Unlock");
    initializeTool(initCompare, "PDF Compare");
    initializeTool(initEsign, "PDF Sign");

    function updateBackToTop() {
        if (!backToTop) return;

        backToTop.classList.toggle(
            "visible",
            window.scrollY > 350
        );
    }

    if (backToTop) {
        backToTop.addEventListener("click", () => {
            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        });

        window.addEventListener(
            "scroll",
            updateBackToTop,
            { passive: true }
        );

        updateBackToTop();
    }

    // Start with the Merge PDF tool selected.
    activateTab("merge");
});