import { PDFDocument, PageSizes, degrees } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

export function initImageToPdf() {
    const get = id => document.getElementById(id);

    const dropZone = get("imageDropZone");
    const fileInput = get("imageFiles");
    const previewSection = get("imagePreviewSection");
    const fileCount = get("imageFileCount");
    const clearAll = get("imageClearAll");
    const previewGrid = get("imagePreviewGrid");

    const pageSizeInput = get("imagePageSize");
    const orientationInput = get("imageOrientation");
    const marginInput = get("imageMargin");

    const convertButton = get("imageConvertBtn");
    const progress = get("imageProgress");
    const progressText = get("imageProgressText");
    const progressBar = get("imageProgressBar");

    const result = get("imageResult");
    const outputName = get("imageOutputName");
    const outputSize = get("imageOutputSize");
    const downloadButton = get("imageDownloadBtn");
    const resetButton = get("imageResetBtn");
    const errorBox = get("imageError");

    if (!dropZone || !fileInput || !convertButton) return;

    const MAX_FILES = 100;
    const MAX_TOTAL_SIZE = 500 * 1024 * 1024;

    let files = [];
    let outputBlob = null;
    let outputUrl = null;
    let isProcessing = false;

    const supportedTypes = [
        "image/jpeg",
        "image/png"
    ];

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
        if (previewSection) {
            previewSection.hidden = files.length === 0;
        }

        if (fileCount) {
            fileCount.textContent =
                `${files.length} ${files.length === 1 ? "image" : "images"}`;
        }

        if (clearAll) clearAll.disabled = isProcessing || files.length === 0;
        if (convertButton) convertButton.disabled = isProcessing || files.length === 0;

        if (!previewGrid) return;

        previewGrid.replaceChildren();

        files.forEach((file, index) => {
            const card = document.createElement("div");
            card.className = "image-preview-card";

            const image = document.createElement("img");
            image.alt = file.name;
            image.src = URL.createObjectURL(file);

            const name = document.createElement("span");
            name.className = "image-preview-name";
            name.textContent = file.name;

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "file-remove-btn";
            remove.textContent = "Remove";
            remove.disabled = isProcessing;
            remove.addEventListener("click", () => {
                if (isProcessing) return;
                files.splice(index, 1);
                updateInterface();
            });

            card.append(image, name, remove);
            previewGrid.appendChild(card);
        });
    }

    function addFiles(selectedFiles) {
        if (isProcessing) return;

        clearError();

        for (const file of Array.from(selectedFiles || [])) {
            const validType =
                supportedTypes.includes(file.type) ||
                /\.(jpe?g|png)$/i.test(file.name);

            if (!validType) {
                showError("Only JPG, JPEG and PNG images are supported.");
                continue;
            }

            if (files.length >= MAX_FILES) {
                showError(`You can add up to ${MAX_FILES} images.`);
                break;
            }

            const totalSize = files.reduce(
                (sum, item) => sum + item.size,
                0
            );

            if (totalSize + file.size > MAX_TOTAL_SIZE) {
                showError("The total image upload size cannot exceed 500 MB.");
                break;
            }

            const duplicate = files.some(item =>
                item.name === file.name &&
                item.size === file.size &&
                item.lastModified === file.lastModified
            );

            if (!duplicate) files.push(file);
        }

        updateInterface();
    }

    function loadImage(file) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const image = new Image();

            image.onload = () => {
                URL.revokeObjectURL(url);
                resolve(image);
            };

            image.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error(`Unable to read image: ${file.name}`));
            };

            image.src = url;
        });
    }

    function getPageDimensions(image) {
        const selectedSize = pageSizeInput?.value || "a4";
        const orientation = orientationInput?.value || "auto";

        let dimensions;

        if (selectedSize === "letter") {
            dimensions = [...PageSizes.Letter];
        } else if (selectedSize === "fit") {
            return [image.width, image.height];
        } else {
            dimensions = [...PageSizes.A4];
        }

        const isLandscape = orientation === "landscape" ||
            (orientation === "auto" && image.width > image.height);

        if (orientation === "portrait") {
            if (dimensions[0] > dimensions[1]) {
                dimensions.reverse();
            }
        } else if (isLandscape) {
            if (dimensions[1] > dimensions[0]) {
                dimensions.reverse();
            }
        }

        return dimensions;
    }

    function setBusy(busy) {
        isProcessing = busy;

        if (convertButton) {
            convertButton.disabled = busy || files.length === 0;
            convertButton.classList.toggle("loading", busy);

            if (busy) {
                convertButton.dataset.originalText = convertButton.textContent;
                convertButton.innerHTML =
                    '<span class="loading-spinner"></span> Creating PDF...';
            } else if (convertButton.dataset.originalText) {
                convertButton.textContent = convertButton.dataset.originalText;
            }
        }

        fileInput.disabled = busy;
        if (pageSizeInput) pageSizeInput.disabled = busy;
        if (orientationInput) orientationInput.disabled = busy;
        if (marginInput) marginInput.disabled = busy;

        updateInterface();
    }

    async function convertImages() {
        if (isProcessing) return;

        clearError();

        if (!files.length) {
            showError("Please add at least one image.");
            return;
        }

        releaseOutput();
        if (result) result.hidden = true;

        setBusy(true);

        try {
            const pdf = await PDFDocument.create();
            const margin = Number(marginInput?.value || 0);

            for (let index = 0; index < files.length; index++) {
                const file = files[index];

                setProgress(
                    Math.round((index / files.length) * 85),
                    `Adding image ${index + 1} of ${files.length}...`
                );

                const image = await loadImage(file);
                const bytes = await file.arrayBuffer();

                const isPng =
                    file.type === "image/png" ||
                    /\.png$/i.test(file.name);

                const embeddedImage = isPng
                    ? await pdf.embedPng(bytes)
                    : await pdf.embedJpg(bytes);

                const [pageWidth, pageHeight] = getPageDimensions(image);

                const page = pdf.addPage([pageWidth, pageHeight]);

                const availableWidth = Math.max(1, pageWidth - margin * 2);
                const availableHeight = Math.max(1, pageHeight - margin * 2);

                const scale = Math.min(
                    availableWidth / embeddedImage.width,
                    availableHeight / embeddedImage.height
                );

                const width = embeddedImage.width * scale;
                const height = embeddedImage.height * scale;

                page.drawImage(embeddedImage, {
                    x: (pageWidth - width) / 2,
                    y: (pageHeight - height) / 2,
                    width,
                    height
                });
            }

            setProgress(92, "Preparing your PDF...");

            const bytes = await pdf.save();

            outputBlob = new Blob(
                [bytes],
                { type: "application/pdf" }
            );

            outputUrl = URL.createObjectURL(outputBlob);

            if (outputName) {
                outputName.textContent = "images-to-pdf.pdf";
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
            console.error("Image to PDF failed:", error);

            showError(
                error.message ||
                "Unable to convert these images. Please try again."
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
        link.download = outputName?.textContent || "images-to-pdf.pdf";
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    function resetTool() {
        if (isProcessing) return;

        files = [];
        releaseOutput();
        clearError();
        hideProgress();

        fileInput.value = "";
        fileInput.disabled = false;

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
        ) return;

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

        if (!isProcessing) addFiles(event.dataTransfer.files);
    });

    clearAll?.addEventListener("click", () => {
        if (isProcessing) return;
        files = [];
        clearError();
        updateInterface();
    });

    convertButton.addEventListener("click", convertImages);
    downloadButton?.addEventListener("click", downloadPdf);
    resetButton?.addEventListener("click", resetTool);

    updateInterface();
}