import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";

export function initCompare() {
    const get = id => document.getElementById(id);

    const dropZone1 = get("compareDropZone1");
    const input1 = get("compareFile1");
    const preview1 = get("comparePreview1");
    const name1 = get("compareName1");
    const size1 = get("compareSize1");
    const remove1 = get("compareRemove1");

    const dropZone2 = get("compareDropZone2");
    const input2 = get("compareFile2");
    const preview2 = get("comparePreview2");
    const name2 = get("compareName2");
    const size2 = get("compareSize2");
    const remove2 = get("compareRemove2");

    const compareButton = get("compareBtn");
    const progress = get("compareProgress");
    const progressText = get("compareProgressText");
    const progressBar = get("compareProgressBar");

    const result = get("compareResult");
    const originalPages = get("compareOriginalPages");
    const originalSize = get("compareOriginalSize");
    const modifiedPages = get("compareModifiedPages");
    const modifiedSize = get("compareModifiedSize");
    const pageDifference = get("comparePageDifference");
    const summaryText = get("compareSummaryText");
    const originalText = get("compareOriginalText");
    const modifiedText = get("compareModifiedText");
    const differences = get("compareDifferences");

    const resetButton = get("compareResetBtn");
    const errorBox = get("compareError");

    if (!dropZone1 || !dropZone2 || !compareButton) return;

    let file1 = null;
    let file2 = null;
    let isProcessing = false;

    function formatSize(bytes) {
        if (bytes < 1024) return `${bytes} Bytes`;

        const units = ["KB", "MB", "GB"];
        let size = bytes / 1024;
        let index = 0;

        while (size >= 1024 && index < units.length - 1) {
            size /= 1024;
            index++;
        }

        return `${size.toFixed(2)} ${units[index]}`;
    }

    function showError(message) {
        if (!errorBox) return;
        errorBox.textContent = message;
        errorBox.hidden = false;
    }

    function clearError() {
        if (!errorBox) return;
        errorBox.textContent = "";
        errorBox.hidden = true;
    }

    function setProgress(percent, message) {
        if (progress) progress.hidden = false;
        if (progressText) progressText.textContent = message;

        if (progressBar) {
            progressBar.style.width = `${percent}%`;
            progressBar.setAttribute("aria-valuenow", String(percent));
        }
    }

    function hideProgress() {
        if (progress) progress.hidden = true;
        if (progressBar) progressBar.style.width = "0%";
    }

    function updateInterface() {
        if (preview1) preview1.hidden = !file1;
        if (preview2) preview2.hidden = !file2;

        if (file1) {
            if (name1) name1.textContent = file1.name;
            if (size1) size1.textContent = formatSize(file1.size);
        }

        if (file2) {
            if (name2) name2.textContent = file2.name;
            if (size2) size2.textContent = formatSize(file2.size);
        }

        if (compareButton) {
            compareButton.disabled = !file1 || !file2 || isProcessing;
        }

        if (remove1) remove1.disabled = isProcessing;
        if (remove2) remove2.disabled = isProcessing;
    }

    function validateFile(file) {
        return file && (
            file.type === "application/pdf" ||
            /\.pdf$/i.test(file.name)
        );
    }

    function setFile(which, file) {
        if (!file || isProcessing) return;

        clearError();

        if (!validateFile(file)) {
            showError("Please select a valid PDF file.");
            return;
        }

        if (file.size > 500 * 1024 * 1024) {
            showError("Each PDF file cannot exceed 500 MB.");
            return;
        }

        if (which === 1) file1 = file;
        else file2 = file;

        if (result) result.hidden = true;

        updateInterface();
    }

    async function extractPdfData(file, onProgress) {
        const bytes = new Uint8Array(await file.arrayBuffer());

        const loadingTask = pdfjsLib.getDocument({
            data: bytes
        });

        const pdf = await loadingTask.promise;
        const pageTexts = [];

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            const page = await pdf.getPage(pageNumber);
            const content = await page.getTextContent();

            const text = content.items
                .map(item => item.str || "")
                .join(" ")
                .replace(/\s+/g, " ")
                .trim();

            pageTexts.push(text);

            if (onProgress) {
                onProgress(pageNumber, pdf.numPages);
            }
        }

        return {
            pageCount: pdf.numPages,
            pageTexts,
            size: file.size
        };
    }

    function comparePageTexts(first, second) {
        const maxPages = Math.max(
            first.pageTexts.length,
            second.pageTexts.length
        );

        const changed = [];
        const added = [];
        const removed = [];

        for (let index = 0; index < maxPages; index++) {
            const a = first.pageTexts[index];
            const b = second.pageTexts[index];

            if (a === undefined) {
                added.push(index + 1);
            } else if (b === undefined) {
                removed.push(index + 1);
            } else if (a !== b) {
                changed.push(index + 1);
            }
        }

        return { changed, added, removed };
    }

    function showPageList(element, pages, emptyMessage) {
        if (!element) return;

        element.replaceChildren();

        if (!pages.length) {
            element.textContent = emptyMessage;
            return;
        }

        element.textContent = pages.join(", ");
    }

    function renderComparison(first, second, differencesFound) {
        if (originalPages) {
            originalPages.textContent = String(first.pageCount);
        }

        if (originalSize) {
            originalSize.textContent = formatSize(first.size);
        }

        if (modifiedPages) {
            modifiedPages.textContent = String(second.pageCount);
        }

        if (modifiedSize) {
            modifiedSize.textContent = formatSize(second.size);
        }

        if (pageDifference) {
            const diff = second.pageCount - first.pageCount;

            pageDifference.textContent =
                diff > 0 ? `+${diff}` : String(diff);
        }

        const totalDifferences =
            differencesFound.changed.length +
            differencesFound.added.length +
            differencesFound.removed.length;

        if (summaryText) {
            summaryText.textContent = totalDifferences
                ? `The documents have differences across ${totalDifferences} page(s).`
                : "No text differences were detected between the documents.";
        }

        showPageList(
            originalText,
            differencesFound.removed,
            "No pages removed."
        );

        showPageList(
            modifiedText,
            differencesFound.added,
            "No pages added."
        );

        showPageList(
            differences,
            differencesFound.changed,
            "No changed pages detected."
        );

        if (result) {
            result.hidden = false;
            result.scrollIntoView({
                behavior: "smooth",
                block: "nearest"
            });
        }
    }

    async function comparePdfs() {
        if (isProcessing) return;

        clearError();

        if (!file1 || !file2) {
            showError("Please select both PDF files.");
            return;
        }

        if (file1 === file2) {
            showError("Please select two different PDF files.");
            return;
        }

        isProcessing = true;
        updateInterface();

        compareButton.dataset.originalText = compareButton.textContent;
        compareButton.innerHTML =
            '<span class="loading-spinner"></span> Comparing PDFs...';
        compareButton.classList.add("loading");

        if (result) result.hidden = true;

        try {
            setProgress(10, "Reading the original PDF...");

            const first = await extractPdfData(file1, (page, total) => {
                setProgress(
                    10 + Math.round((page / total) * 35),
                    `Reading original PDF: page ${page} of ${total}...`
                );
            });

            setProgress(50, "Reading the modified PDF...");

            const second = await extractPdfData(file2, (page, total) => {
                setProgress(
                    50 + Math.round((page / total) * 35),
                    `Reading modified PDF: page ${page} of ${total}...`
                );
            });

            setProgress(90, "Comparing document content...");

            const found = comparePageTexts(first, second);

            renderComparison(first, second, found);

            setProgress(100, "Comparison complete.");
            hideProgress();
        } catch (error) {
            console.error("PDF comparison failed:", error);

            showError(
                error.message ||
                "Unable to compare these PDFs. Please try again."
            );

            hideProgress();
        } finally {
            isProcessing = false;

            compareButton.classList.remove("loading");
            compareButton.textContent =
                compareButton.dataset.originalText || "Compare PDFs";

            updateInterface();
        }
    }

    function resetTool() {
        if (isProcessing) return;

        file1 = null;
        file2 = null;

        input1.value = "";
        input2.value = "";

        clearError();
        hideProgress();

        if (result) result.hidden = true;

        updateInterface();
    }

    function bindDropZone(zone, input, which) {
        input.addEventListener("change", event => {
            setFile(which, event.target.files?.[0]);
            input.value = "";
        });

        zone.addEventListener("click", event => {
            if (event.target.closest("button") || event.target.closest("input")) return;
            if (!isProcessing) input.click();
        });

        zone.addEventListener("dragover", event => {
            event.preventDefault();
            if (!isProcessing) zone.classList.add("drag-over");
        });

        zone.addEventListener("dragleave", event => {
            if (!zone.contains(event.relatedTarget)) {
                zone.classList.remove("drag-over");
            }
        });

        zone.addEventListener("drop", event => {
            event.preventDefault();
            zone.classList.remove("drag-over");

            if (!isProcessing) {
                setFile(which, event.dataTransfer.files?.[0]);
            }
        });
    }

    bindDropZone(dropZone1, input1, 1);
    bindDropZone(dropZone2, input2, 2);

    remove1?.addEventListener("click", () => {
        if (isProcessing) return;
        file1 = null;
        if (result) result.hidden = true;
        updateInterface();
    });

    remove2?.addEventListener("click", () => {
        if (isProcessing) return;
        file2 = null;
        if (result) result.hidden = true;
        updateInterface();
    });

    compareButton.addEventListener("click", comparePdfs);
    resetButton?.addEventListener("click", resetTool);

    updateInterface();
}