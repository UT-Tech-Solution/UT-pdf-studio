import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.mjs";
import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

export function initUnprotect() {
  "use strict";

  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.mjs";

  const $ = id => document.getElementById(id);

  const e = {
    drop: $("unprotectDropZone"),
    file: $("unprotectFile"),
    preview: $("unprotectFilePreview"),
    name: $("unprotectFileName"),
    size: $("unprotectFileSize"),
    remove: $("unprotectRemoveBtn"),
    password: $("unprotectPassword"),
    toggle: $("unprotectTogglePassword"),
    button: $("unprotectBtn"),
    progress: $("unprotectProgress"),
    progressText: $("unprotectProgressText"),
    progressBar: $("unprotectProgressBar"),
    result: $("unprotectResult"),
    outputName: $("unprotectOutputName"),
    outputSize: $("unprotectOutputSize"),
    download: $("unprotectDownloadBtn"),
    reset: $("unprotectResetBtn"),
    error: $("unprotectError")
  };

  if (Object.values(e).some(element => !element)) {
    console.error("Unprotect: one or more required HTML elements are missing.");
    return;
  }

  let file = null;
  let downloadUrl = null;
  let outputBlob = null;
  let outputName = "";

  const formatSize = bytes => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  };

  function showError(message) {
    e.error.textContent = message;
    e.error.hidden = false;
  }

  function clearError() {
    e.error.textContent = "";
    e.error.hidden = true;
  }

  function setProgress(value, message) {
    e.progress.hidden = false;
    e.progressText.textContent = message;
    e.progressBar.style.width = `${value}%`;
    e.progressBar.setAttribute("role", "progressbar");
    e.progressBar.setAttribute("aria-valuemin", "0");
    e.progressBar.setAttribute("aria-valuemax", "100");
    e.progressBar.setAttribute("aria-valuenow", String(value));
  }

  function releaseDownload() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = null;
    outputBlob = null;
    outputName = "";
  }

  function selectFile(selected) {
    clearError();
    if (!selected) return;

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      showError("Please select a valid PDF file.");
      e.file.value = "";
      return;
    }

    if (selected.size > 500 * 1024 * 1024) {
      showError("Please choose a PDF smaller than 500 MB.");
      e.file.value = "";
      return;
    }

    file = selected;
    e.name.textContent = selected.name;
    e.size.textContent = formatSize(selected.size);
    e.preview.hidden = false;
    e.result.hidden = true;
    e.progress.hidden = true;
    releaseDownload();
  }

  async function unlockPDF() {
    clearError();

    if (!file) {
      showError("Please select a protected PDF.");
      return;
    }

    if (!e.password.value) {
      showError("Please enter the current PDF password.");
      return;
    }

    if (e.button.disabled) return;

    e.button.disabled = true;
    e.result.hidden = true;
    releaseDownload();

    let loadingTask;
    let pdf;

    try {
      setProgress(5, "Opening your protected PDF...");

      const bytes = new Uint8Array(await file.arrayBuffer());

      loadingTask = pdfjsLib.getDocument({
        data: bytes,
        password: e.password.value
      });

      pdf = await loadingTask.promise;

      if (!pdf.numPages) {
        throw new Error("This PDF does not contain any pages.");
      }

      const outputPDF = await PDFDocument.create();
      const scale = 2.5;

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        setProgress(
          10 + Math.round((pageNumber - 1) / pdf.numPages * 75),
          `Processing page ${pageNumber} of ${pdf.numPages}...`
        );

        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        const context = canvas.getContext("2d", {
          alpha: false
        });

        if (!context) {
          throw new Error("Your browser could not create a PDF rendering canvas.");
        }

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: context,
          viewport,
          background: "#ffffff"
        }).promise;

        const pngBlob = await new Promise((resolve, reject) => {
          canvas.toBlob(blob => {
            if (blob) resolve(blob);
            else reject(new Error("Could not render a PDF page."));
          }, "image/png");
        });

        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
        const embeddedImage = await outputPDF.embedPng(pngBytes);

        const pageWidth = viewport.width / scale;
        const pageHeight = viewport.height / scale;

        const outputPage = outputPDF.addPage([
          pageWidth,
          pageHeight
        ]);

        outputPage.drawImage(embeddedImage, {
          x: 0,
          y: 0,
          width: pageWidth,
          height: pageHeight
        });

        canvas.width = 1;
        canvas.height = 1;
        page.cleanup();
      }

      setProgress(90, "Creating your unlocked PDF...");

      const outputBytes = await outputPDF.save();

      outputBlob = new Blob([outputBytes], {
        type: "application/pdf"
      });

      outputName =
        `${file.name.replace(/\.pdf$/i, "")}-unlocked.pdf`;

      downloadUrl = URL.createObjectURL(outputBlob);

      e.outputName.textContent = outputName;
      e.outputSize.textContent = formatSize(outputBlob.size);

      setProgress(100, "Your unlocked PDF is ready!");
      e.result.hidden = false;

    } catch (err) {
      console.error("PDF unlock error:", err);

      if (err.name === "PasswordException" || err.code === 1 || err.code === 2) {
        showError("Incorrect PDF password. Please check it and try again.");
      } else {
        showError(
          err.message ||
          "Unable to unlock this PDF. Please check the password and try again."
        );
      }
    } finally {
      if (pdf) {
        try {
          await pdf.destroy();
        } catch (_) {}
      } else if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch (_) {}
      }

      e.button.disabled = false;
    }
  }

  function downloadPDF() {
    if (!downloadUrl || !outputBlob) {
      showError("Your unlocked PDF is not ready. Please try again.");
      return;
    }

    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = outputName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function resetTool() {
    file = null;
    e.file.value = "";
    e.password.value = "";
    e.preview.hidden = true;
    e.result.hidden = true;
    e.progress.hidden = true;
    e.progressBar.style.width = "0%";
    e.button.disabled = false;
    clearError();
    releaseDownload();
  }

  e.file.addEventListener("change", event => {
    selectFile(event.target.files?.[0]);
  });

  e.drop.addEventListener("dragover", event => {
    event.preventDefault();
    e.drop.classList.add("drag-over");
  });

  e.drop.addEventListener("dragleave", () => {
    e.drop.classList.remove("drag-over");
  });

  e.drop.addEventListener("drop", event => {
    event.preventDefault();
    e.drop.classList.remove("drag-over");
    selectFile(event.dataTransfer.files?.[0]);
  });

  e.toggle.addEventListener("click", () => {
    const visible = e.password.type === "password";
    e.password.type = visible ? "text" : "password";
    e.toggle.textContent = visible ? "Hide" : "Show";
    e.toggle.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  });

  e.remove.addEventListener("click", resetTool);
  e.button.addEventListener("click", unlockPDF);
  e.download.addEventListener("click", downloadPDF);
  e.reset.addEventListener("click", resetTool);

  window.addEventListener("beforeunload", releaseDownload);
}
