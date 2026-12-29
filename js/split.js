import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

export function initSplit() {
    const get = id => document.getElementById(id);

    const dropZone = get("splitDropZone");
    const fileInput = get("splitFile");
    const preview = get("splitFilePreview");
    const fileName = get("splitFileName");
    const fileSize = get("splitFileSize");
    const pageCount = get("splitPageCount");
    const removeButton = get("splitRemoveBtn");
    const rangesInput = get("splitPageRanges");
    const splitButton = get("splitBtn");

    const progress = get("splitProgress");
    const progressText = get("splitProgressText");
    const progressBar = get("splitProgressBar");

    const result = get("splitResult");
    const outputName = get("splitOutputName");
    const outputSize = get("splitOutputSize");
    const downloadButton = get("splitDownloadBtn");
    const resetButton = get("splitResetBtn");
    const errorBox = get("splitError");

    if (!dropZone || !fileInput || !splitButton) {
        console.warn("PDF Split: Required HTML elements were not found.");
        return;
    }

    const MAX_FILE_SIZE = 500 * 1024 * 1024;

    let selectedFile = null;
    let selectedPageCount = 0;
    let outputBlob = null;
    let outputUrl = null;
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

        if (progressText) {
            progressText.textContent = message;
        }

        if (progressBar) {
            progressBar.style.width = `${percent}%`;
            progressBar.setAttribute("aria-valuenow", String(percent));
        }
    }

    function hideProgress() {
        if (progress) progress.hidden = true;

        if (progressBar) {
            progressBar.style.width = "0%";
            progressBar.setAttribute("aria-valuenow", "0");
        }
    }

    function releaseOutput() {
        if (outputUrl) {
            URL.revokeObjectURL(outputUrl);
            outputUrl = null;
        }

        outputBlob = null;
    }

    function updateInterface() {
        if (preview) {
            preview.hidden = !selectedFile;
        }

        if (fileName && selectedFile) {
            fileName.textContent = selectedFile.name;
        }

        if (fileSize && selectedFile) {
            fileSize.textContent = formatSize(selectedFile.size);
        }

        if (pageCount) {
            pageCount.textContent = selectedPageCount
                ? `${selectedPageCount} pages`
                : "";
        }

        if (splitButton) {
            splitButton.disabled =
                !selectedFile || isProcessing;
        }

        if (removeButton) {
            removeButton.disabled = isProcessing;
        }
    }

    async function selectFile(file) {
        if (isProcessing || !file) return;

        clearError();

        const isPdf =
            file.type === "application/pdf" ||
            file.name.toLowerCase().endsWith(".pdf");

        if (!isPdf) {
            showError("Please select a valid PDF file.");
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            showError("The PDF file cannot exceed 500 MB.");
            return;
        }

        releaseOutput();

        if (result) result.hidden = true;

        selectedFile = null;
        selectedPageCount = 0;
        updateInterface();

        try {
            const bytes = await file.arrayBuffer();

            const pdf = await PDFDocument.load(bytes, {
                ignoreEncryption: false
            });

            const totalPages = pdf.getPageCount();

            if (totalPages < 1) {
                throw new Error("This PDF does not contain any pages.");
            }

            selectedFile = file;
            selectedPageCount = totalPages;

            if (rangesInput) {
                rangesInput.placeholder =
                    `Example: 1, 3-5, 8 (1-${totalPages})`;
            }

            updateInterface();
        } catch (error) {
            console.error("Unable to read PDF:", error);

            selectedFile = null;
            selectedPageCount = 0;
            updateInterface();

            showError(
                error.message ||
                "Unable to open this PDF. It may be damaged or password-protected."
            );
        }
    }

    function parsePageRanges(value, totalPages) {
        const input = String(value || "").trim();

        if (!input) {
            throw new Error(
                "Please enter the page numbers or ranges you want to extract."
            );
        }

        const parts = input.split(",");
        const pages = [];
        const seen = new Set();

        for (const rawPart of parts) {
            const part = rawPart.trim();

            if (!part) {
                throw new Error("Please check your page range format.");
            }

            const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
            const singleMatch = part.match(/^(\d+)$/);

            let start;
            let end;

            if (rangeMatch) {
                start = Number(rangeMatch[1]);
                end = Number(rangeMatch[2]);
            } else if (singleMatch) {
                start = Number(singleMatch[1]);
                end = start;
            } else {
                throw new Error(
                    `Invalid page range: "${part}". Use a format such as 1, 3-5, 8.`
                );
            }

            if (
                !Number.isSafeInteger(start) ||
                !Number.isSafeInteger(end) ||
                start < 1 ||
                end < 1
            ) {
                throw new Error("Page numbers must be positive whole numbers.");
            }

            if (start > end) {
                throw new Error(
                    `The starting page cannot be greater than the ending page in "${part}".`
                );
            }

            if (end > totalPages) {
                throw new Error(
                    `Page ${end} is outside this PDF. It contains ${totalPages} pages.`
                );
            }

            for (let page = start; page <= end; page++) {
                if (!seen.has(page)) {
                    pages.push(page);
                    seen.add(page);
                }
            }
        }

        return pages;
    }

    function setBusy(busy) {
        isProcessing = busy;

        if (splitButton) {
            splitButton.disabled = busy || !selectedFile;
            splitButton.classList.toggle("loading", busy);

            if (busy) {
                splitButton.dataset.originalText =
                    splitButton.textContent;

                splitButton.innerHTML =
                    '<span class="loading-spinner"></span> Creating PDF...';
            } else if (splitButton.dataset.originalText) {
                splitButton.textContent =
                    splitButton.dataset.originalText;
            }
        }

        if (fileInput) fileInput.disabled = busy;
        if (rangesInput) rangesInput.disabled = busy;

        updateInterface();
    }

    async function splitPdf() {
        if (isProcessing) return;

        clearError();

        if (!selectedFile) {
            showError("Please select a PDF file first.");
            return;
        }

        let selectedPages;

        try {
            selectedPages = parsePageRanges(
                rangesInput?.value,
                selectedPageCount
            );
        } catch (error) {
            showError(error.message);
            return;
        }

        releaseOutput();

        if (result) result.hidden = true;

        setBusy(true);

        try {
            setProgress(10, "Opening your PDF...");

            const bytes = await selectedFile.arrayBuffer();

            const sourcePdf = await PDFDocument.load(bytes, {
                ignoreEncryption: false
            });

            const newPdf = await PDFDocument.create();

            setProgress(35, "Selecting your pages...");

            const zeroBasedIndices = selectedPages.map(
                pageNumber => pageNumber - 1
            );

            const copiedPages = await newPdf.copyPages(
                sourcePdf,
                zeroBasedIndices
            );

            copiedPages.forEach(page => newPdf.addPage(page));

            setProgress(75, "Preparing your new PDF...");

            const pdfBytes = await newPdf.save();

            outputBlob = new Blob(
                [pdfBytes],
                { type: "application/pdf" }
            );

            outputUrl = URL.createObjectURL(outputBlob);

            const baseName = selectedFile.name.replace(/\.pdf$/i, "");
            const filename = `${baseName}-pages.pdf`;

            if (outputName) {
                outputName.textContent = filename;
            }

            if (outputSize) {
                outputSize.textContent = formatSize(outputBlob.size);
            }

            setProgress(100, "Your PDF is ready!");

            if (result) {
                result.hidden = false;
                result.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest"
                });
            }

            hideProgress();
        } catch (error) {
            console.error("PDF split failed:", error);

            showError(
                error.message ||
                "Unable to split this PDF. Please check the file and try again."
            );

            hideProgress();
        } finally {
            setBusy(false);
        }
    }

    function downloadPdf() {
        if (!outputBlob || !outputUrl) {
            showError("Please create your PDF before downloading.");
            return;
        }

        const link = document.createElement("a");
        link.href = outputUrl;
        link.download = outputName?.textContent || "split-pdf.pdf";

        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    function resetTool() {
        if (isProcessing) return;

        selectedFile = null;
        selectedPageCount = 0;

        releaseOutput();
        clearError();
        hideProgress();

        if (fileInput) {
            fileInput.value = "";
            fileInput.disabled = false;
        }

        if (rangesInput) {
            rangesInput.value = "";
            rangesInput.disabled = false;
        }

        if (result) result.hidden = true;

        updateInterface();

        dropZone.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    fileInput.addEventListener("change", event => {
        const file = event.target.files?.[0];

        if (file) selectFile(file);

        fileInput.value = "";
    });

    dropZone.addEventListener("click", event => {
        if (
            event.target.closest("button") ||
            event.target.closest("input")
        ) {
            return;
        }

        if (!isProcessing) fileInput.click();
    });

    dropZone.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();

            if (!isProcessing) fileInput.click();
        }
    });

    dropZone.addEventListener("dragover", event => {
        event.preventDefault();

        if (!isProcessing) {
            dropZone.classList.add("drag-over");
        }
    });

    dropZone.addEventListener("dragleave", event => {
        if (!dropZone.contains(event.relatedTarget)) {
            dropZone.classList.remove("drag-over");
        }
    });

    dropZone.addEventListener("drop", event => {
        event.preventDefault();
        dropZone.classList.remove("drag-over");

        if (!isProcessing) {
            selectFile(event.dataTransfer.files?.[0]);
        }
    });

    removeButton?.addEventListener("click", () => {
        if (isProcessing) return;

        selectedFile = null;
        selectedPageCount = 0;

        releaseOutput();
        clearError();

        if (fileInput) fileInput.value = "";
        if (rangesInput) rangesInput.value = "";
        if (result) result.hidden = true;

        updateInterface();
    });

    splitButton.addEventListener("click", splitPdf);

    downloadButton?.addEventListener("click", downloadPdf);

    resetButton?.addEventListener("click", resetTool);

    updateInterface();
}