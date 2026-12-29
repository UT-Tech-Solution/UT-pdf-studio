import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

export function initEsign() {
    const get = id => document.getElementById(id);

    const dropZone = get("esignDropZone");
    const fileInput = get("esignFile");
    const preview = get("esignFilePreview");
    const fileName = get("esignFileName");
    const fileSize = get("esignFileSize");
    const pageCount = get("esignPageCount");
    const removeButton = get("esignRemoveBtn");

    const canvas = get("signatureCanvas");
    const placeholder = get("signaturePlaceholder");
    const clearSignatureButton = get("esignClearBtn");
    const signatureStatus = get("signatureStatus");

    const targetPageInput = get("esignTargetPage");
    const positionInput = get("esignPosition");
    const sizeInput = get("esignSize");

    const signButton = get("esignBtn");
    const progress = get("esignProgress");
    const progressText = get("esignProgressText");
    const progressBar = get("esignProgressBar");

    const result = get("esignResult");
    const outputName = get("esignOutputName");
    const outputSize = get("esignOutputSize");
    const downloadButton = get("esignDownloadBtn");
    const resetButton = get("esignResetBtn");
    const errorBox = get("esignError");

    if (!dropZone || !fileInput || !canvas || !signButton) return;

    const context = canvas.getContext("2d");

    let selectedFile = null;
    let outputBlob = null;
    let outputUrl = null;
    let isProcessing = false;
    let isDrawing = false;
    let hasSignature = false;
    let lastPoint = null;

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

    function resizeCanvas() {
        const rect = canvas.getBoundingClientRect();

        if (!rect.width || !rect.height) return;

        const ratio = window.devicePixelRatio || 1;

        const oldCanvas = document.createElement("canvas");
        oldCanvas.width = canvas.width;
        oldCanvas.height = canvas.height;

        if (canvas.width && canvas.height) {
            oldCanvas.getContext("2d").drawImage(canvas, 0, 0);
        }

        canvas.width = Math.round(rect.width * ratio);
        canvas.height = Math.round(rect.height * ratio);

        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.lineWidth = 2.2;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.strokeStyle = "#172033";

        if (oldCanvas.width && oldCanvas.height && hasSignature) {
            context.drawImage(
                oldCanvas,
                0,
                0,
                oldCanvas.width,
                oldCanvas.height,
                0,
                0,
                rect.width,
                rect.height
            );
        }
    }

    function getPointerPosition(event) {
        const rect = canvas.getBoundingClientRect();

        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
    }

    function startDrawing(event) {
        if (isProcessing) return;

        event.preventDefault();

        isDrawing = true;
        lastPoint = getPointerPosition(event);

        canvas.setPointerCapture?.(event.pointerId);

        context.beginPath();
        context.moveTo(lastPoint.x, lastPoint.y);
    }

    function draw(event) {
        if (!isDrawing || isProcessing) return;

        event.preventDefault();

        const point = getPointerPosition(event);

        context.beginPath();
        context.moveTo(lastPoint.x, lastPoint.y);
        context.lineTo(point.x, point.y);
        context.stroke();

        lastPoint = point;
        hasSignature = true;

        if (placeholder) placeholder.hidden = true;

        if (signatureStatus) {
            signatureStatus.textContent = "Signature added";
        }
    }

    function stopDrawing(event) {
        if (!isDrawing) return;

        isDrawing = false;
        lastPoint = null;

        if (event?.pointerId !== undefined) {
            try {
                canvas.releasePointerCapture(event.pointerId);
            } catch (_) {
                // Pointer capture may already have been released.
            }
        }
    }

    function clearSignature() {
        context.clearRect(0, 0, canvas.width, canvas.height);

        hasSignature = false;

        if (placeholder) placeholder.hidden = false;

        if (signatureStatus) {
            signatureStatus.textContent = "No signature added";
        }
    }

    function updateInterface() {
        if (preview) preview.hidden = !selectedFile;

        if (selectedFile) {
            if (fileName) fileName.textContent = selectedFile.name;
            if (fileSize) fileSize.textContent = formatSize(selectedFile.size);
        }

        if (signButton) {
            signButton.disabled =
                !selectedFile || !hasSignature || isProcessing;
        }

        if (removeButton) removeButton.disabled = isProcessing;
    }

    async function selectFile(file) {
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

        try {
            const bytes = await file.arrayBuffer();

            const pdf = await PDFDocument.load(bytes, {
                ignoreEncryption: false
            });

            selectedFile = file;

            if (pageCount) {
                pageCount.textContent = `${pdf.getPageCount()} pages`;
            }

            if (targetPageInput) {
                targetPageInput.min = "1";
                targetPageInput.max = String(pdf.getPageCount());
                targetPageInput.value = "1";
            }

            releaseOutput();

            if (result) result.hidden = true;

            updateInterface();
        } catch (error) {
            console.error("Unable to read PDF:", error);
            showError(
                "Unable to open this PDF. It may be damaged or password-protected."
            );
        }
    }

    function setBusy(busy) {
        isProcessing = busy;

        if (busy) {
            signButton.dataset.originalText = signButton.textContent;
            signButton.innerHTML =
                '<span class="loading-spinner"></span> Adding Signature...';
        } else if (signButton.dataset.originalText) {
            signButton.textContent = signButton.dataset.originalText;
        }

        signButton.classList.toggle("loading", busy);

        fileInput.disabled = busy;
        if (targetPageInput) targetPageInput.disabled = busy;
        if (positionInput) positionInput.disabled = busy;
        if (sizeInput) sizeInput.disabled = busy;

        updateInterface();
    }

    function getSignatureBlob() {
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => {
                if (!blob) {
                    reject(new Error("Unable to create the signature image."));
                    return;
                }

                resolve(blob);
            }, "image/png");
        });
    }

    function getSignaturePlacement(page, image, position, scale) {
        const pageWidth = page.getWidth();
        const pageHeight = page.getHeight();

        const margin = 35;
        const width = image.width * scale;
        const height = image.height * scale;

        let x = (pageWidth - width) / 2;
        let y = margin;

        switch (position) {
            case "bottom-left":
                x = margin;
                y = margin;
                break;

            case "bottom-center":
                x = (pageWidth - width) / 2;
                y = margin;
                break;

            case "bottom-right":
                x = pageWidth - width - margin;
                y = margin;
                break;

            case "top-left":
                x = margin;
                y = pageHeight - height - margin;
                break;

            case "top-center":
                x = (pageWidth - width) / 2;
                y = pageHeight - height - margin;
                break;

            case "top-right":
                x = pageWidth - width - margin;
                y = pageHeight - height - margin;
                break;
        }

        return {
            x: Math.max(0, x),
            y: Math.max(0, y),
            width: Math.min(width, pageWidth),
            height: Math.min(height, pageHeight)
        };
    }

    async function signPdf() {
        if (isProcessing) return;

        clearError();

        if (!selectedFile) {
            showError("Please select a PDF file first.");
            return;
        }

        if (!hasSignature) {
            showError("Please draw your signature before continuing.");
            return;
        }

        const targetPage = Number(targetPageInput?.value || 1);

        releaseOutput();
        if (result) result.hidden = true;

        setBusy(true);

        try {
            setProgress(10, "Opening your PDF...");

            const pdfBytes = await selectedFile.arrayBuffer();

            const pdf = await PDFDocument.load(pdfBytes, {
                ignoreEncryption: false
            });

            const totalPages = pdf.getPageCount();

            if (
                !Number.isInteger(targetPage) ||
                targetPage < 1 ||
                targetPage > totalPages
            ) {
                throw new Error(
                    `Please enter a page number between 1 and ${totalPages}.`
                );
            }

            setProgress(35, "Preparing your signature...");

            const signatureBlob = await getSignatureBlob();
            const signatureBytes = await signatureBlob.arrayBuffer();

            const signatureImage = await pdf.embedPng(signatureBytes);

            const selectedSize = sizeInput?.value || "medium";

            const targetWidth =
                selectedSize === "small" ? 110 :
                selectedSize === "large" ? 220 :
                160;

            const scale = targetWidth / signatureImage.width;

            const page = pdf.getPage(targetPage - 1);

            const placement = getSignaturePlacement(
                page,
                signatureImage,
                positionInput?.value || "bottom-right",
                scale
            );

            setProgress(65, "Adding your signature...");

            page.drawImage(signatureImage, {
                ...placement
            });

            setProgress(85, "Saving your signed PDF...");

            const outputBytes = await pdf.save();

            outputBlob = new Blob(
                [outputBytes],
                { type: "application/pdf" }
            );

            outputUrl = URL.createObjectURL(outputBlob);

            const baseName = selectedFile.name.replace(/\.pdf$/i, "");

            if (outputName) {
                outputName.textContent = `${baseName}-signed.pdf`;
            }

            if (outputSize) {
                outputSize.textContent = formatSize(outputBlob.size);
            }

            setProgress(100, "Your signed PDF is ready!");

            if (result) {
                result.hidden = false;
                result.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest"
                });
            }

            hideProgress();
        } catch (error) {
            console.error("PDF signing failed:", error);

            showError(
                error.message ||
                "Unable to add your signature. Please try again."
            );

            hideProgress();
        } finally {
            setBusy(false);
        }
    }

    function downloadPdf() {
        if (!outputBlob || !outputUrl) {
            showError("Please add your signature before downloading.");
            return;
        }

        const link = document.createElement("a");
        link.href = outputUrl;
        link.download = outputName?.textContent || "signed.pdf";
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
        clearSignature();

        fileInput.value = "";
        fileInput.disabled = false;

        if (targetPageInput) {
            targetPageInput.value = "1";
            targetPageInput.disabled = false;
        }

        if (positionInput) positionInput.disabled = false;
        if (sizeInput) sizeInput.disabled = false;

        if (result) result.hidden = true;

        updateInterface();
    }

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

    canvas.addEventListener("pointerdown", startDrawing);
    canvas.addEventListener("pointermove", draw);
    canvas.addEventListener("pointerup", stopDrawing);
    canvas.addEventListener("pointercancel", stopDrawing);
    canvas.addEventListener("pointerleave", stopDrawing);

    canvas.style.touchAction = "none";

    clearSignatureButton?.addEventListener("click", () => {
        if (isProcessing) return;
        clearSignature();
        updateInterface();
    });

    removeButton?.addEventListener("click", () => {
        if (isProcessing) return;

        selectedFile = null;
        releaseOutput();
        clearError();

        if (result) result.hidden = true;

        updateInterface();
    });

    signButton.addEventListener("click", signPdf);
    downloadButton?.addEventListener("click", downloadPdf);
    resetButton?.addEventListener("click", resetTool);

    if ("ResizeObserver" in window) {
        const observer = new ResizeObserver(() => resizeCanvas());
        observer.observe(canvas);
    } else {
        window.addEventListener("resize", resizeCanvas);
    }

    requestAnimationFrame(() => {
        resizeCanvas();
        updateInterface();
    });
}