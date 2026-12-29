import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

export function initMerge() {
    const $ = id => document.getElementById(id);

    // Exact element IDs from the supplied index.html
    const dropZone = $("mergeDropZone");
    const fileInput = $("mergeFiles");
    const fileSection = $("mergeFileSection");
    const fileCount = $("mergeFileCount");
    const clearAllButton = $("mergeClearAll");
    const fileList = $("mergeFileList");
    const mergeButton = $("mergeBtn");

    const progress = $("mergeProgress");
    const progressText = $("mergeProgressText");
    const progressBar = $("mergeProgressBar");

    const resultCard = $("mergeResult");
    const outputName = $("mergeOutputName");
    const outputSize = $("mergeOutputSize");
    const downloadButton = $("mergeDownloadBtn");
    const resetButton = $("mergeResetBtn");
    const errorBox = $("mergeError");

    if (
        !dropZone || !fileInput || !fileSection ||
        !fileCount || !clearAllButton || !fileList ||
        !mergeButton || !progress || !progressText ||
        !progressBar || !resultCard || !outputName ||
        !outputSize || !downloadButton || !resetButton ||
        !errorBox
    ) {
        console.error(
            "PDF Merge: One or more required HTML elements are missing."
        );
        return;
    }

    const MAX_FILES = 50;
    const MAX_TOTAL_SIZE = 500 * 1024 * 1024;

    let files = [];
    let isProcessing = false;
    let outputBlob = null;
    let outputUrl = null;

    const originalButtonText = mergeButton.textContent.trim();

    // --------------------------------------------------
    // Helpers
    // --------------------------------------------------

    function formatSize(bytes) {
        if (bytes < 1024) return `${bytes} Bytes`;

        const units = ["KB", "MB", "GB"];
        let size = bytes / 1024;
        let unitIndex = 0;

        while (size >= 1024 && unitIndex < units.length - 1) {
            size /= 1024;
            unitIndex++;
        }

        return `${size.toFixed(2)} ${units[unitIndex]}`;
    }

    function showError(message) {
        errorBox.textContent = message;
        errorBox.hidden = false;
    }

    function clearError() {
        errorBox.textContent = "";
        errorBox.hidden = true;
    }

    function setProgress(percent, message) {
        progress.hidden = false;
        progressText.textContent = message;

        progressBar.style.width = `${percent}%`;
        progressBar.setAttribute("aria-valuenow", String(percent));
        progressBar.setAttribute("role", "progressbar");
        progressBar.setAttribute("aria-valuemin", "0");
        progressBar.setAttribute("aria-valuemax", "100");
    }

    function hideProgress() {
        progress.hidden = true;
        progressText.textContent = "Preparing your files...";
        progressBar.style.width = "0%";
        progressBar.setAttribute("aria-valuenow", "0");
    }

    function releaseOutput() {
        if (outputUrl) {
            URL.revokeObjectURL(outputUrl);
            outputUrl = null;
        }

        outputBlob = null;
    }

    function setBusy(busy) {
        isProcessing = busy;

        mergeButton.disabled = busy || files.length < 2;
        clearAllButton.disabled = busy;
        fileInput.disabled = busy;

        mergeButton.classList.toggle("loading", busy);

        if (busy) {
            mergeButton.innerHTML =
                '<span class="loading-spinner"></span> Merging PDFs...';
        } else {
            mergeButton.textContent = originalButtonText;
        }

        renderFileList();
    }

    // --------------------------------------------------
    // File list and interface
    // --------------------------------------------------

    function renderFileList() {
        fileCount.textContent = String(files.length);
        fileSection.hidden = files.length === 0;

        clearAllButton.disabled = isProcessing || files.length === 0;
        mergeButton.disabled = isProcessing || files.length < 2;

        fileList.replaceChildren();

        files.forEach((file, index) => {
            const item = document.createElement("div");
            item.className = "file-list-item";

            const details = document.createElement("div");
            details.className = "file-list-details";

            const name = document.createElement("span");
            name.className = "file-name";
            name.textContent = file.name;
            name.title = file.name;

            const size = document.createElement("span");
            size.className = "file-size";
            size.textContent = formatSize(file.size);

            details.append(name, size);

            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.className = "file-remove-btn";
            removeButton.textContent = "Remove";
            removeButton.disabled = isProcessing;
            removeButton.setAttribute(
                "aria-label",
                `Remove ${file.name}`
            );

            removeButton.addEventListener("click", () => {
                if (isProcessing) return;

                files.splice(index, 1);
                clearError();
                releaseOutput();

                resultCard.hidden = true;
                renderFileList();
            });

            item.append(details, removeButton);
            fileList.appendChild(item);
        });
    }

    function isPdf(file) {
        return (
            file.type === "application/pdf" ||
            /\.pdf$/i.test(file.name)
        );
    }

    function addFiles(selectedFiles) {
        if (isProcessing) return;

        clearError();

        const incoming = Array.from(selectedFiles || []);

        if (!incoming.length) return;

        let addedCount = 0;

        for (const file of incoming) {
            if (!isPdf(file)) {
                showError(
                    `"${file.name}" is not a PDF file. Please select PDF files only.`
                );
                continue;
            }

            if (file.size === 0) {
                showError(`"${file.name}" is empty.`);
                continue;
            }

            if (files.length >= MAX_FILES) {
                showError(`You can merge a maximum of ${MAX_FILES} PDF files.`);
                break;
            }

            const duplicate = files.some(existing =>
                existing.name === file.name &&
                existing.size === file.size &&
                existing.lastModified === file.lastModified
            );

            if (duplicate) continue;

            const currentTotal = files.reduce(
                (total, existing) => total + existing.size,
                0
            );

            if (currentTotal + file.size > MAX_TOTAL_SIZE) {
                showError("The combined file size cannot exceed 500 MB.");
                break;
            }

            files.push(file);
            addedCount++;
        }

        if (addedCount > 0) {
            releaseOutput();
            resultCard.hidden = true;
        }

        renderFileList();
    }

    // --------------------------------------------------
    // Merge PDFs
    // --------------------------------------------------

    async function mergePdfs() {
        if (isProcessing) return;

        clearError();

        if (files.length < 2) {
            showError("Please select at least two PDF files to merge.");
            return;
        }

        releaseOutput();
        resultCard.hidden = true;

        setBusy(true);
        setProgress(0, "Preparing your PDF files...");

        try {
            const mergedPdf = await PDFDocument.create();

            let totalPages = 0;

            for (let index = 0; index < files.length; index++) {
                const file = files[index];

                const readPercent = Math.round(
                    (index / files.length) * 75
                );

                setProgress(
                    readPercent,
                    `Reading file ${index + 1} of ${files.length}: ${file.name}`
                );

                const fileBytes = await file.arrayBuffer();

                let sourcePdf;

                try {
                    sourcePdf = await PDFDocument.load(fileBytes);
                } catch (error) {
                    throw new Error(
                        `Unable to open "${file.name}". The PDF may be damaged, password-protected, or unsupported.`
                    );
                }

                const pageIndices = sourcePdf.getPageIndices();

                if (pageIndices.length === 0) {
                    throw new Error(
                        `"${file.name}" does not contain any pages.`
                    );
                }

                const copiedPages = await mergedPdf.copyPages(
                    sourcePdf,
                    pageIndices
                );

                copiedPages.forEach(page => {
                    mergedPdf.addPage(page);
                });

                totalPages += copiedPages.length;
            }

            if (totalPages === 0) {
                throw new Error("No PDF pages were found to merge.");
            }

            setProgress(85, "Creating your merged PDF...");

            const mergedBytes = await mergedPdf.save();

            outputBlob = new Blob(
                [mergedBytes],
                { type: "application/pdf" }
            );

            outputUrl = URL.createObjectURL(outputBlob);

            const timestamp = new Date()
                .toISOString()
                .replace(/[:.]/g, "-");

            const filename = `merged-pdf-${timestamp}.pdf`;

            outputName.textContent = filename;
            outputSize.textContent = formatSize(outputBlob.size);

            setProgress(100, "Your PDF is ready for download!");

            // Display the exact result card from the supplied HTML.
            resultCard.hidden = false;

            resultCard.scrollIntoView({
                behavior: "smooth",
                block: "nearest"
            });

        } catch (error) {
            console.error("PDF Merge Error:", error);

            releaseOutput();

            showError(
                error.message ||
                "Something went wrong while merging your PDFs. Please try again."
            );

        } finally {
            hideProgress();
            setBusy(false);
        }
    }

    // --------------------------------------------------
    // Download
    // --------------------------------------------------

    function downloadMergedPdf() {
        if (!outputBlob || !outputUrl) {
            showError("Please merge your PDF files before downloading.");
            return;
        }

        const link = document.createElement("a");

        link.href = outputUrl;
        link.download = outputName.textContent || "merged-pdf.pdf";

        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    // --------------------------------------------------
    // Reset / Process another file
    // --------------------------------------------------

    function resetTool() {
        if (isProcessing) return;

        files = [];

        releaseOutput();
        clearError();
        hideProgress();

        fileInput.value = "";
        fileInput.disabled = false;

        outputName.textContent = "";
        outputSize.textContent = "";

        resultCard.hidden = true;

        mergeButton.textContent = originalButtonText;
        mergeButton.classList.remove("loading");

        renderFileList();

        dropZone.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // --------------------------------------------------
    // Upload events
    // --------------------------------------------------

    fileInput.addEventListener("change", event => {
        addFiles(event.target.files);

        // Allows selecting the same file again later.
        fileInput.value = "";
    });

    dropZone.addEventListener("click", event => {
        if (
            event.target.closest("button") ||
            event.target.closest("input")
        ) {
            return;
        }

        if (!isProcessing) {
            fileInput.click();
        }
    });

    dropZone.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();

            if (!isProcessing) {
                fileInput.click();
            }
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
            addFiles(event.dataTransfer.files);
        }
    });

    // --------------------------------------------------
    // Button events
    // --------------------------------------------------

    clearAllButton.addEventListener("click", () => {
        if (isProcessing) return;

        files = [];

        releaseOutput();
        clearError();

        resultCard.hidden = true;

        renderFileList();
    });

    mergeButton.addEventListener("click", mergePdfs);

    downloadButton.addEventListener(
        "click",
        downloadMergedPdf
    );

    resetButton.addEventListener(
        "click",
        resetTool
    );

    // Initial state
    renderFileList();
    hideProgress();
    clearError();
    resultCard.hidden = true;
}
