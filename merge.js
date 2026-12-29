import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

export function initMerge() {
    const get = id => document.getElementById(id);

    const dropZone = get("mergeDropZone");
    const fileInput = get("mergeFiles");
    const fileSection = get("mergeFileSection");
    const fileCount = get("mergeFileCount");
    const clearAll = get("mergeClearAll");
    const fileList = get("mergeFileList");
    const mergeButton = get("mergeBtn");

    const progress = get("mergeProgress");
    const progressText = get("mergeProgressText");
    const progressBar = get("mergeProgressBar");

    const result = get("mergeResult");
    const outputName = get("mergeOutputName");
    const outputSize = get("mergeOutputSize");
    const downloadButton = get("mergeDownloadBtn");
    const resetButton = get("mergeResetBtn");
    const errorBox = get("mergeError");

    if (!dropZone || !fileInput || !mergeButton) {
        console.warn("PDF Merge: Required HTML elements were not found.");
        return;
    }

    const MAX_FILES = 50;
    const MAX_TOTAL_SIZE = 500 * 1024 * 1024;

    let files = [];
    let outputBlob = null;
    let outputUrl = null;
    let isProcessing = false;

    function formatSize(bytes) {
        if (!Number.isFinite(bytes) || bytes < 0) {
            return "0 Bytes";
        }

        if (bytes < 1024) {
            return `${bytes} Bytes`;
        }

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
            progressBar.setAttribute(
                "aria-valuenow",
                String(percent)
            );
        }
    }

    function hideProgress() {
        if (progress) progress.hidden = true;

        if (progressBar) {
            progressBar.style.width = "0%";
            progressBar.setAttribute("aria-valuenow", "0");
        }
    }

    function releaseOutputUrl() {
        if (outputUrl) {
            URL.revokeObjectURL(outputUrl);
            outputUrl = null;
        }

        outputBlob = null;
    }

    function updateInterface() {
        const total = files.length;

        if (fileSection) {
            fileSection.hidden = total === 0;
        }

        if (fileCount) {
            fileCount.textContent =
                `${total} ${total === 1 ? "PDF file" : "PDF files"}`;
        }

        if (clearAll) {
            clearAll.disabled = total === 0 || isProcessing;
        }

        if (mergeButton) {
            mergeButton.disabled = total < 2 || isProcessing;
        }

        if (fileList) {
            fileList.replaceChildren();

            files.forEach((file, index) => {
                const item = document.createElement("div");
                item.className = "file-list-item";

                const details = document.createElement("div");
                details.className = "file-list-details";

                const name = document.createElement("span");
                name.className = "file-name";
                name.textContent = file.name;

                const size = document.createElement("span");
                size.className = "file-size";
                size.textContent = formatSize(file.size);

                details.append(name, size);

                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "file-remove-btn";
                remove.textContent = "Remove";
                remove.setAttribute(
                    "aria-label",
                    `Remove ${file.name}`
                );
                remove.disabled = isProcessing;

                remove.addEventListener("click", () => {
                    if (isProcessing) return;

                    files.splice(index, 1);
                    updateInterface();
                    clearError();
                });

                item.append(details, remove);
                fileList.appendChild(item);
            });
        }
    }

    function addFiles(selectedFiles) {
        if (isProcessing) return;

        clearError();

        const incoming = Array.from(selectedFiles || []);
        const validFiles = incoming.filter(file => {
            const isPdf =
                file.type === "application/pdf" ||
                file.name.toLowerCase().endsWith(".pdf");

            if (!isPdf) {
                showError(
                    `${file.name} is not a PDF file. Only PDF files can be merged.`
                );
                return false;
            }

            return true;
        });

        for (const file of validFiles) {
            if (files.length >= MAX_FILES) {
                showError(`You can merge up to ${MAX_FILES} PDF files.`);
                break;
            }

            const alreadyAdded = files.some(existing =>
                existing.name === file.name &&
                existing.size === file.size &&
                existing.lastModified === file.lastModified
            );

            if (alreadyAdded) continue;

            const currentSize = files.reduce(
                (total, item) => total + item.size,
                0
            );

            if (currentSize + file.size > MAX_TOTAL_SIZE) {
                showError("The total upload size cannot exceed 500 MB.");
                break;
            }

            files.push(file);
        }

        updateInterface();
    }

    function setBusy(busy) {
        isProcessing = busy;

        if (mergeButton) {
            mergeButton.disabled = busy || files.length < 2;
            mergeButton.classList.toggle("loading", busy);

            if (busy) {
                mergeButton.dataset.originalText =
                    mergeButton.textContent;
                mergeButton.innerHTML =
                    '<span class="loading-spinner"></span> Merging PDFs...';
            } else if (mergeButton.dataset.originalText) {
                mergeButton.textContent =
                    mergeButton.dataset.originalText;
            }
        }

        if (fileInput) fileInput.disabled = busy;

        updateInterface();
    }

    async function mergePdfs() {
        if (isProcessing) return;

        clearError();

        if (files.length < 2) {
            showError("Please select at least two PDF files to merge.");
            return;
        }

        releaseOutputUrl();

        if (result) result.hidden = true;

        setBusy(true);

        try {
            const mergedPdf = await PDFDocument.create();

            for (let index = 0; index < files.length; index++) {
                const file = files[index];

                setProgress(
                    Math.round((index / files.length) * 85),
                    `Reading PDF ${index + 1} of ${files.length}...`
                );

                const bytes = await file.arrayBuffer();

                let sourcePdf;

                try {
                    sourcePdf = await PDFDocument.load(bytes, {
                        ignoreEncryption: false
                    });
                } catch (error) {
                    throw new Error(
                        `Unable to open "${file.name}". It may be password-protected or damaged.`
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
            }

            setProgress(92, "Preparing your merged PDF...");

            const mergedBytes = await mergedPdf.save();

            outputBlob = new Blob(
                [mergedBytes],
                { type: "application/pdf" }
            );

            const date = new Date();
            const timestamp = [
                date.getFullYear(),
                String(date.getMonth() + 1).padStart(2, "0"),
                String(date.getDate()).padStart(2, "0"),
                String(date.getHours()).padStart(2, "0"),
                String(date.getMinutes()).padStart(2, "0")
            ].join("");

            const filename = `merged-pdf-${timestamp}.pdf`;

            outputUrl = URL.createObjectURL(outputBlob);

            if (outputName) {
                outputName.textContent = filename;
            }

            if (outputSize) {
                outputSize.textContent = formatSize(outputBlob.size);
            }

            setProgress(100, "Your merged PDF is ready!");

            if (result) {
                result.hidden = false;
                result.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest"
                });
            }

            hideProgress();
        } catch (error) {
            console.error("PDF merge failed:", error);

            showError(
                error.message ||
                "Something went wrong while merging your PDFs. Please try again."
            );

            hideProgress();
        } finally {
            setBusy(false);
        }
    }

    function downloadMergedPdf() {
        if (!outputBlob || !outputUrl) {
            showError("Please merge your PDF files before downloading.");
            return;
        }

        const link = document.createElement("a");
        link.href = outputUrl;
        link.download = outputName?.textContent || "merged-pdf.pdf";

        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    function resetTool() {
        if (isProcessing) return;

        files = [];
        releaseOutputUrl();
        clearError();
        hideProgress();

        if (fileInput) {
            fileInput.value = "";
            fileInput.disabled = false;
        }

        if (result) result.hidden = true;

        updateInterface();

        dropZone.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    fileInput.addEventListener("change", event => {
        addFiles(event.target.files);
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
        if (
            event.key === "Enter" ||
            event.key === " "
        ) {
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
            addFiles(event.dataTransfer.files);
        }
    });

    clearAll?.addEventListener("click", () => {
        if (isProcessing) return;

        files = [];
        clearError();
        updateInterface();
    });

    mergeButton.addEventListener("click", mergePdfs);

    downloadButton?.addEventListener(
        "click",
        downloadMergedPdf
    );

    resetButton?.addEventListener("click", resetTool);

    updateInterface();
}