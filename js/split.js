import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const el = {
    drop: $("splitDropZone"),
    file: $("splitFile"),
    preview: $("splitFilePreview"),
    name: $("splitFileName"),
    size: $("splitFileSize"),
    pages: $("splitPageCount"),
    remove: $("splitRemoveBtn"),
    ranges: $("splitPageRanges"),
    button: $("splitBtn"),
    progress: $("splitProgress"),
    progressText: $("splitProgressText"),
    progressBar: $("splitProgressBar"),
    result: $("splitResult"),
    outputName: $("splitOutputName"),
    outputSize: $("splitOutputSize"),
    download: $("splitDownloadBtn"),
    reset: $("splitResetBtn"),
    error: $("splitError")
  };

  let selectedFile = null;
  let downloadUrl = null;
  let outputBlob = null;
  let outputFilename = "";

  const formatSize = bytes => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  };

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

  function displayFile(file) {
    clearError();

    if (!file) return;
    if (file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")) {
      showError("Please select a valid PDF file.");
      el.file.value = "";
      return;
    }

    if (file.size > 500 * 1024 * 1024) {
      showError("The PDF is too large. Please choose a file under 500 MB.");
      el.file.value = "";
      return;
    }

    selectedFile = file;
    el.name.textContent = file.name;
    el.size.textContent = formatSize(file.size);
    el.pages.textContent = "PDF selected";
    el.preview.hidden = false;
    el.result.hidden = true;
    el.progress.hidden = true;
    releaseDownload();
  }

  function parsePageRanges(value, totalPages) {
    const input = value.trim();

    if (!input) {
      throw new Error("Enter the page numbers or ranges you want to extract.");
    }

    const pages = new Set();
    const parts = input.split(",");

    for (const rawPart of parts) {
      const part = rawPart.trim();

      if (!part) {
        throw new Error("Please check the page range format.");
      }

      const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
      const single = part.match(/^(\d+)$/);

      if (range) {
        const start = Number(range[1]);
        const end = Number(range[2]);

        if (start < 1 || end < 1 || start > end || end > totalPages) {
          throw new Error(`Invalid page range: ${part}. This PDF has ${totalPages} pages.`);
        }

        for (let page = start; page <= end; page++) {
          pages.add(page - 1);
        }
      } else if (single) {
        const page = Number(single[1]);

        if (page < 1 || page > totalPages) {
          throw new Error(`Page ${page} is outside the document. This PDF has ${totalPages} pages.`);
        }

        pages.add(page - 1);
      } else {
        throw new Error(`Invalid page entry: "${part}". Use formats such as 1, 3-5, 8.`);
      }
    }

    return [...pages].sort((a, b) => a - b);
  }

  async function splitPDF() {
    clearError();

    if (!selectedFile) {
      showError("Please select a PDF file first.");
      return;
    }

    if (el.button.disabled) return;

    el.button.disabled = true;
    el.result.hidden = true;
    releaseDownload();

    try {
      setProgress(10, "Reading your PDF...");

      const sourceBytes = await selectedFile.arrayBuffer();
      const sourcePDF = await PDFDocument.load(sourceBytes);
      const totalPages = sourcePDF.getPageCount();

      if (!totalPages) {
        throw new Error("This PDF does not contain any pages.");
      }

      const pageIndexes = parsePageRanges(el.ranges.value, totalPages);

      setProgress(35, "Preparing selected pages...");

      const newPDF = await PDFDocument.create();
      const copiedPages = await newPDF.copyPages(sourcePDF, pageIndexes);

      copiedPages.forEach(page => newPDF.addPage(page));

      setProgress(75, "Creating your new PDF...");

      const pdfBytes = await newPDF.save();
      outputBlob = new Blob([pdfBytes], { type: "application/pdf" });

      const baseName = selectedFile.name.replace(/\.pdf$/i, "");
      outputFilename = `${baseName}-pages.pdf`;

      downloadUrl = URL.createObjectURL(outputBlob);

      el.outputName.textContent = outputFilename;
      el.outputSize.textContent = formatSize(outputBlob.size);

      setProgress(100, "Your selected pages are ready!");

      el.result.hidden = false;
    } catch (error) {
      console.error("PDF split error:", error);
      showError(error.message || "Unable to split this PDF. Please try another file.");
    } finally {
      el.button.disabled = false;
    }
  }

  function downloadPDF() {
    if (!downloadUrl || !outputBlob) {
      showError("Your PDF is not ready. Please split the file again.");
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
    selectedFile = null;
    el.file.value = "";
    el.ranges.value = "";
    el.preview.hidden = true;
    el.result.hidden = true;
    el.progress.hidden = true;
    el.progressBar.style.width = "0%";
    el.button.disabled = false;
    clearError();
    releaseDownload();
  }

  el.file.addEventListener("change", event => {
    displayFile(event.target.files?.[0]);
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

    const file = event.dataTransfer.files?.[0];
    if (!file) return;

    displayFile(file);
  });

  el.remove.addEventListener("click", resetTool);
  el.button.addEventListener("click", splitPDF);
  el.download.addEventListener("click", downloadPDF);
  el.reset.addEventListener("click", resetTool);

  window.addEventListener("beforeunload", releaseDownload);
})();
