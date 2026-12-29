import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const el = {
    drop: $("imageDropZone"),
    files: $("imageFiles"),
    preview: $("imagePreviewSection"),
    count: $("imageFileCount"),
    clear: $("imageClearAll"),
    grid: $("imagePreviewGrid"),
    pageSize: $("imagePageSize"),
    orientation: $("imageOrientation"),
    margin: $("imageMargin"),
    convert: $("imageConvertBtn"),
    progress: $("imageProgress"),
    progressText: $("imageProgressText"),
    progressBar: $("imageProgressBar"),
    result: $("imageResult"),
    outputName: $("imageOutputName"),
    outputSize: $("imageOutputSize"),
    download: $("imageDownloadBtn"),
    reset: $("imageResetBtn"),
    error: $("imageError")
  };

  let selectedFiles = [];
  let downloadUrl = null;
  let outputBlob = null;
  let outputFilename = "";

  const MAX_FILES = 100;
  const MAX_TOTAL_SIZE = 500 * 1024 * 1024;

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  }

  function showError(message) {
    el.error.textContent = message;
    el.error.hidden = false;
  }

  function clearError() {
    el.error.textContent = "";
    el.error.hidden = true;
  }

  function setProgress(percent, message) {
    el.progress.hidden = false;
    el.progressText.textContent = message;
    el.progressBar.style.width = `${percent}%`;
    el.progressBar.setAttribute("role", "progressbar");
    el.progressBar.setAttribute("aria-valuemin", "0");
    el.progressBar.setAttribute("aria-valuemax", "100");
    el.progressBar.setAttribute("aria-valuenow", String(percent));
  }

  function releaseDownload() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = null;
    outputBlob = null;
    outputFilename = "";
  }

  function isSupportedImage(file) {
    const name = file.name.toLowerCase();
    return file.type === "image/jpeg" ||
      file.type === "image/png" ||
      /\.(jpe?g|png)$/.test(name);
  }

  function renderFiles() {
    el.grid.replaceChildren();
    el.count.textContent = selectedFiles.length;
    el.preview.hidden = selectedFiles.length === 0;

    selectedFiles.forEach((file, index) => {
      const card = document.createElement("div");
      card.className = "image-preview-card";

      const image = document.createElement("img");
      image.alt = file.name;
      image.src = URL.createObjectURL(file);
      image.style.maxWidth = "100%";

      const details = document.createElement("div");
      details.className = "image-preview-details";

      const name = document.createElement("strong");
      name.textContent = file.name;

      const size = document.createElement("small");
      size.textContent = formatSize(file.size);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-btn";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        URL.revokeObjectURL(image.src);
        selectedFiles.splice(index, 1);
        renderFiles();
        el.result.hidden = true;
        releaseDownload();
        clearError();
      });

      details.append(name, size);
      card.append(image, details, remove);
      el.grid.appendChild(card);
    });
  }

  function addFiles(fileList) {
    clearError();

    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    const invalid = incoming.filter(file => !isSupportedImage(file));

    if (invalid.length) {
      showError("Only JPG, JPEG and PNG images are supported.");
      return;
    }

    const combined = [...selectedFiles, ...incoming];

    if (combined.length > MAX_FILES) {
      showError(`You can select up to ${MAX_FILES} images.`);
      return;
    }

    const totalSize = combined.reduce((sum, file) => sum + file.size, 0);

    if (totalSize > MAX_TOTAL_SIZE) {
      showError("The total image size must not exceed 500 MB.");
      return;
    }

    selectedFiles = combined;
    renderFiles();
    el.result.hidden = true;
    el.progress.hidden = true;
    releaseDownload();
  }

  function getPageDimensions(width, height) {
    const size = el.pageSize.value;
    const orientation = el.orientation.value;

    let pageWidth;
    let pageHeight;

    if (size === "a4") {
      pageWidth = 595.28;
      pageHeight = 841.89;
    } else if (size === "letter") {
      pageWidth = 612;
      pageHeight = 792;
    } else {
      pageWidth = width * 0.75;
      pageHeight = height * 0.75;
    }

    if (orientation === "landscape" ||
        (orientation === "auto" && width > height)) {
      if (pageHeight > pageWidth) {
        [pageWidth, pageHeight] = [pageHeight, pageWidth];
      }
    } else if (orientation === "portrait") {
      if (pageWidth > pageHeight) {
        [pageWidth, pageHeight] = [pageHeight, pageWidth];
      }
    }

    return [pageWidth, pageHeight];
  }

  async function convertImages() {
    clearError();

    if (!selectedFiles.length) {
      showError("Please select at least one JPG or PNG image.");
      return;
    }

    if (el.convert.disabled) return;

    el.convert.disabled = true;
    el.result.hidden = true;
    releaseDownload();

    try {
      const pdf = await PDFDocument.create();
      const margin = Number(el.margin.value) || 0;

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];

        setProgress(
          Math.round((i / selectedFiles.length) * 85),
          `Processing image ${i + 1} of ${selectedFiles.length}...`
        );

        const bytes = await file.arrayBuffer();
        const isPNG = file.type === "image/png" ||
          file.name.toLowerCase().endsWith(".png");

        const embedded = isPNG
          ? await pdf.embedPng(bytes)
          : await pdf.embedJpg(bytes);

        const [pageWidth, pageHeight] = getPageDimensions(
          embedded.width,
          embedded.height
        );

        const page = pdf.addPage([pageWidth, pageHeight]);

        const availableWidth = Math.max(1, pageWidth - margin * 2);
        const availableHeight = Math.max(1, pageHeight - margin * 2);

        const scale = Math.min(
          availableWidth / embedded.width,
          availableHeight / embedded.height
        );

        const imageWidth = embedded.width * scale;
        const imageHeight = embedded.height * scale;

        page.drawImage(embedded, {
          x: (pageWidth - imageWidth) / 2,
          y: (pageHeight - imageHeight) / 2,
          width: imageWidth,
          height: imageHeight
        });
      }

      setProgress(92, "Creating your PDF...");

      const pdfBytes = await pdf.save();
      outputBlob = new Blob([pdfBytes], {
        type: "application/pdf"
      });

      outputFilename = "converted-images.pdf";
      downloadUrl = URL.createObjectURL(outputBlob);

      el.outputName.textContent = outputFilename;
      el.outputSize.textContent = formatSize(outputBlob.size);

      setProgress(100, "Your PDF is ready!");
      el.result.hidden = false;

    } catch (error) {
      console.error("Image to PDF error:", error);
      showError(
        error.message || "Unable to convert these images. Please try again."
      );
    } finally {
      el.convert.disabled = false;
    }
  }

  function downloadPDF() {
    if (!downloadUrl || !outputBlob) {
      showError("Your PDF is not ready. Please convert your images again.");
      return;
    }

    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = outputFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function resetTool() {
    selectedFiles = [];

    el.files.value = "";
    el.grid.replaceChildren();
    el.count.textContent = "0";
    el.preview.hidden = true;
    el.result.hidden = true;
    el.progress.hidden = true;
    el.progressBar.style.width = "0%";
    el.convert.disabled = false;

    clearError();
    releaseDownload();
  }

  el.files.addEventListener("change", event => {
    addFiles(event.target.files);
    event.target.value = "";
  });

  el.drop.addEventListener("dragover", event => {
    event.preventDefault();
    el.drop.classList.add("drag-over");
  });

  el.drop.addEventListener("dragleave", () => {
    el.drop.classList.remove("drag-over");
  });

  el.drop.addEventListener("drop", event => {
    event.preventDefault();
    el.drop.classList.remove("drag-over");
    addFiles(event.dataTransfer.files);
  });

  el.clear.addEventListener("click", resetTool);
  el.convert.addEventListener("click", convertImages);
  el.download.addEventListener("click", downloadPDF);
  el.reset.addEventListener("click", resetTool);

  window.addEventListener("beforeunload", releaseDownload);
})();
