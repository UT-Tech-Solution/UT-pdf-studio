import * as EncryptLibrary from "https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-encrypt-lite@1.2.0/+esm";

export function initProtect() {
    const get = id => document.getElementById(id);

    const dropZone = get("protectDropZone");
    const fileInput = get("protectFile");
    const preview = get("protectFilePreview");
    const fileName = get("protectFileName");
    const fileSize = get("protectFileSize");
    const removeButton = get("protectRemoveBtn");

    const passwordInput = get("protectPassword");
    const togglePassword = get("protectTogglePassword");
    const confirmInput = get("protectConfirmPassword");
    const toggleConfirm = get("protectToggleConfirm");

    const strength = get("protectPasswordStrength");
    const strengthLabel = get("protectStrengthLabel");
    const strengthBar = get("protectStrengthBar");

    const protectButton = get("protectBtn");
    const progress = get("protectProgress");
    const progressText = get("protectProgressText");
    const progressBar = get("protectProgressBar");

    const result = get("protectResult");
    const outputName = get("protectOutputName");
    const outputSize = get("protectOutputSize");
    const downloadButton = get("protectDownloadBtn");
    const resetButton = get("protectResetBtn");
    const errorBox = get("protectError");

    if (!dropZone || !fileInput || !protectButton) return;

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

        if (protectButton) {
            protectButton.disabled = !selectedFile || isProcessing;
        }

        if (removeButton) removeButton.disabled = isProcessing;
    }

    function calculateStrength(password) {
        let score = 0;

        if (password.length >= 8) score++;
        if (password.length >= 12) score++;
        if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
        if (/\d/.test(password)) score++;
        if (/[^A-Za-z0-9]/.test(password)) score++;

        return score;
    }

    function updateStrength() {
        const password = passwordInput?.value || "";
        const score = calculateStrength(password);

        const labels = [
            "Enter a password",
            "Very weak",
            "Weak",
            "Fair",
            "Strong",
            "Very strong"
        ];

        if (strengthLabel) {
            strengthLabel.textContent = labels[score];
        }

        if (strengthBar) {
            strengthBar.style.width = `${score * 20}%`;
            strengthBar.dataset.strength =
                score >= 4 ? "strong" :
                score >= 3 ? "medium" :
                score > 0 ? "weak" : "empty";
        }

        if (strength) {
            strength.setAttribute("aria-label", labels[score]);
        }
    }

    function setBusy(busy) {
        isProcessing = busy;

        protectButton.disabled = busy || !selectedFile;

        if (busy) {
            protectButton.dataset.originalText = protectButton.textContent;
            protectButton.innerHTML =
                '<span class="loading-spinner"></span> Protecting PDF...';
        } else if (protectButton.dataset.originalText) {
            protectButton.textContent = protectButton.dataset.originalText;
        }

        protectButton.classList.toggle("loading", busy);

        fileInput.disabled = busy;
        passwordInput.disabled = busy;
        confirmInput.disabled = busy;

        updateInterface();
    }

    async function selectFile(file) {
        if (!file || isProcessing) return;

        clearError();

        const valid =
            file.type === "application/pdf" ||
            /\.pdf$/i.test(file.name);

        if (!valid) {
            showError("Please select a PDF file.");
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

    async function protectPdf() {
        if (isProcessing) return;

        clearError();

        if (!selectedFile) {
            showError("Please select a PDF file first.");
            return;
        }

        const password = passwordInput?.value || "";
        const confirmation = confirmInput?.value || "";

        if (password.length < 8 || password.length > 128) {
            showError("Your password must contain between 8 and 128 characters.");
            return;
        }

        if (/\s/.test(password)) {
            showError("Please do not use spaces in your password.");
            return;
        }

        if (password !== confirmation) {
            showError("The passwords do not match.");
            return;
        }

        if (typeof EncryptLibrary.encryptPDF !== "function") {
            showError(
                "The PDF encryption service did not load the expected encryptPDF function. Please verify the library version and its API."
            );
            return;
        }

        releaseOutput();
        if (result) result.hidden = true;

        setBusy(true);

        try {
            setProgress(15, "Reading your PDF...");

            const inputBytes = new Uint8Array(
                await selectedFile.arrayBuffer()
            );

            setProgress(40, "Adding password protection...");

            const encryptedResult = await EncryptLibrary.encryptPDF(
                inputBytes,
                password
            );

            const encryptedBytes =
                encryptedResult instanceof Uint8Array
                    ? encryptedResult
                    : encryptedResult instanceof ArrayBuffer
                        ? new Uint8Array(encryptedResult)
                        : encryptedResult?.data instanceof Uint8Array
                            ? encryptedResult.data
                            : null;

            if (!encryptedBytes) {
                throw new Error(
                    "The encryption service returned an unsupported result."
                );
            }

            setProgress(85, "Preparing your protected PDF...");

            outputBlob = new Blob(
                [encryptedBytes],
                { type: "application/pdf" }
            );

            outputUrl = URL.createObjectURL(outputBlob);

            const baseName = selectedFile.name.replace(/\.pdf$/i, "");

            if (outputName) {
                outputName.textContent = `${baseName}-protected.pdf`;
            }

            if (outputSize) {
                outputSize.textContent = formatSize(outputBlob.size);
            }

            setProgress(100, "Your protected PDF is ready!");

            if (result) {
                result.hidden = false;
                result.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest"
                });
            }

            hideProgress();
        } catch (error) {
            console.error("PDF protection failed:", error);

            showError(
                error.message ||
                "Unable to protect this PDF. Please try again."
            );

            hideProgress();
        } finally {
            setBusy(false);
        }
    }

    function downloadPdf() {
        if (!outputBlob || !outputUrl) {
            showError("Please protect your PDF before downloading.");
            return;
        }

        const link = document.createElement("a");
        link.href = outputUrl;
        link.download = outputName?.textContent || "protected.pdf";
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
        confirmInput.value = "";

        passwordInput.disabled = false;
        confirmInput.disabled = false;
        fileInput.disabled = false;

        if (result) result.hidden = true;

        updateStrength();
        updateInterface();
    }

    function toggleVisibility(input) {
        if (!input) return;
        input.type = input.type === "password" ? "text" : "password";
    }

    togglePassword?.addEventListener("click", () => {
        toggleVisibility(passwordInput);
    });

    toggleConfirm?.addEventListener("click", () => {
        toggleVisibility(confirmInput);
    });

    passwordInput?.addEventListener("input", updateStrength);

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

    protectButton.addEventListener("click", protectPdf);
    downloadButton?.addEventListener("click", downloadPdf);
    resetButton?.addEventListener("click", resetTool);

    updateStrength();
    updateInterface();
}