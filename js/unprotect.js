import * as EncryptLibrary from "https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-encrypt-lite@1.2.0/+esm";

export function initUnprotect() {
    const get = id => document.getElementById(id);

    const dropZone = get("unprotectDropZone");
    const fileInput = get("unprotectFile");
    const preview = get("unprotectFilePreview");
    const fileName = get("unprotectFileName");
    const fileSize = get("unprotectFileSize");
    const removeButton = get("unprotectRemoveBtn");

    const passwordInput = get("unprotectPassword");
    const togglePassword = get("unprotectTogglePassword");
    const actionButton = get("unprotectBtn");

    const progress = get("unprotectProgress");
    const progressText = get("unprotectProgressText");
    const progressBar = get("unprotectProgressBar");

    const result = get("unprotectResult");
    const outputName = get("unprotectOutputName");
    const outputSize = get("unprotectOutputSize");
    const downloadButton = get("unprotectDownloadBtn");
    const resetButton = get("unprotectResetBtn");
    const errorBox = get("unprotectError");

    if (!dropZone || !fileInput || !actionButton) return;

    let selectedFile = null;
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

    function releaseOutput() {
        if (outputUrl) URL.revokeObjectURL(outputUrl);
        outputUrl = null;
        outputBlob = null;
    }

    function updateInterface() {
        if (preview) preview.hidden = !selectedFile;

        if (selectedFile) {
            if (fileName) fileName.textContent = selectedFile.name;
            if (fileSize) fileSize.textContent = formatSize(selectedFile.size);
        }

        if (actionButton) {
            actionButton.disabled = !selectedFile || isProcessing;
        }

        if (removeButton) removeButton.disabled = isProcessing;
    }

    function setBusy(busy) {
        isProcessing = busy;

        actionButton.disabled = busy || !selectedFile;

        if (busy) {
            actionButton.dataset.originalText = actionButton.textContent;
            actionButton.innerHTML =
                '<span class="loading-spinner"></span> Unlocking PDF...';
        } else if (actionButton.dataset.originalText) {
            actionButton.textContent = actionButton.dataset.originalText;
        }

        actionButton.classList.toggle("loading", busy);

        fileInput.disabled = busy;
        passwordInput.disabled = busy;

        updateInterface();
    }

    function selectFile(file) {
        if (!file || isProcessing) return;

        clearError();

        const valid =
            file.type === "application/pdf" ||
            /\.pdf$/i.test(file.name);

        if (!valid) {
            showError("Please select a valid PDF file.");
            return;
        }

        if (file.size > 500 * 1024 * 1024) {
            showError("The PDF file cannot exceed 500 MB.");
            return;
        }

        selectedFile = file;
        releaseOutput();

        if (result) result.hidden = true;

        updateInterface();
    }

    async function unlockPdf() {
        if (isProcessing) return;

        clearError();

        if (!selectedFile) {
            showError("Please select a PDF file first.");
            return;
        }

        const password = passwordInput?.value || "";

        if (!password) {
            showError("Please enter the PDF password.");
            return;
        }

        const decryptFunction =
            EncryptLibrary.decryptPDF ||
            EncryptLibrary.decryptPdf ||
            EncryptLibrary.unlockPDF;

        if (typeof decryptFunction !== "function") {
            showError(
                "The selected encryption package does not expose a supported PDF decryption function. Please verify the package API before using this tool."
            );
            return;
        }

        releaseOutput();
        if (result) result.hidden = true;

        setBusy(true);

        try {
            setProgress(15, "Reading your protected PDF...");

            const inputBytes = new Uint8Array(
                await selectedFile.arrayBuffer()
            );

            setProgress(45, "Checking your password...");

            const decryptedResult = await decryptFunction(
                inputBytes,
                password
            );

            const decryptedBytes =
                decryptedResult instanceof Uint8Array
                    ? decryptedResult
                    : decryptedResult instanceof ArrayBuffer
                        ? new Uint8Array(decryptedResult)
                        : decryptedResult?.data instanceof Uint8Array
                            ? decryptedResult.data
                            : null;

            if (!decryptedBytes) {
                throw new Error(
                    "The decryption service returned an unsupported result."
                );
            }

            setProgress(85, "Preparing your unlocked PDF...");

            outputBlob = new Blob(
                [decryptedBytes],
                { type: "application/pdf" }
            );

            outputUrl = URL.createObjectURL(outputBlob);

            const baseName = selectedFile.name.replace(/\.pdf$/i, "");

            if (outputName) {
                outputName.textContent = `${baseName}-unlocked.pdf`;
            }

            if (outputSize) {
                outputSize.textContent = formatSize(outputBlob.size);
            }

            setProgress(100, "Your unlocked PDF is ready!");

            if (result) {
                result.hidden = false;
                result.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest"
                });
            }

            hideProgress();
        } catch (error) {
            console.error("PDF unlock failed:", error);

            showError(
                error.message ||
                "Unable to unlock this PDF. Check your password and try again."
            );

            hideProgress();
        } finally {
            setBusy(false);
        }
    }

    function downloadPdf() {
        if (!outputBlob || !outputUrl) {
            showError("Please unlock your PDF before downloading.");
            return;
        }

        const link = document.createElement("a");
        link.href = outputUrl;
        link.download = outputName?.textContent || "unlocked.pdf";
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    function resetTool() {
        if (isProcessing) return;

        selectedFile = null;
        releaseOutput();
        clearError();
        hideProgress();

        fileInput.value = "";
        passwordInput.value = "";
        fileInput.disabled = false;
        passwordInput.disabled = false;

        if (result) result.hidden = true;

        updateInterface();
    }

    togglePassword?.addEventListener("click", () => {
        if (!passwordInput) return;

        passwordInput.type =
            passwordInput.type === "password" ? "text" : "password";
    });

    fileInput.addEventListener("change", event => {
        selectFile(event.target.files?.[0]);
        fileInput.value = "";
    });

    dropZone.addEventListener("click", event => {
        if (event.target.closest("button") || event.target.closest("input")) return;
        if (!isProcessing) fileInput.click();
    });

    dropZone.addEventListener("dragover", event => {
        event.preventDefault();
        if (!isProcessing) dropZone.classList.add("drag-over");
    });

    dropZone.addEventListener("dragleave", event => {
        if (!dropZone.contains(event.relatedTarget)) {
            dropZone.classList.remove("drag-over");
        }
    });

    dropZone.addEventListener("drop", event => {
        event.preventDefault();
        dropZone.classList.remove("drag-over");
        if (!isProcessing) selectFile(event.dataTransfer.files?.[0]);
    });

    removeButton?.addEventListener("click", () => {
        if (isProcessing) return;

        selectedFile = null;
        releaseOutput();
        clearError();

        if (result) result.hidden = true;
        updateInterface();
    });

    actionButton.addEventListener("click", unlockPdf);
    downloadButton?.addEventListener("click", downloadPdf);
    resetButton?.addEventListener("click", resetTool);

    updateInterface();
}