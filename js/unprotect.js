export function initUnprotect() {
  "use strict";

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

  if (!e.file || !e.button || !e.password) return;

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
    if (!e.error) return alert(message);
    e.error.textContent = message;
    e.error.hidden = false;
  }

  function clearError() {
    if (!e.error) return;
    e.error.textContent = "";
    e.error.hidden = true;
  }

  function setProgress(value, message) {
    if (!e.progress) return;
    e.progress.hidden = false;
    if (e.progressText) e.progressText.textContent = message;
    if (e.progressBar) e.progressBar.style.width = `${value}%`;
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

    if (selected.type !== "application/pdf" && !selected.name.toLowerCase().endsWith(".pdf")) {
      showError("Please select a valid PDF file.");
      e.file.value = "";
      return;
    }

    file = selected;
    if (e.name) e.name.textContent = selected.name;
    if (e.size) e.size.textContent = formatSize(selected.size);
    if (e.preview) e.preview.hidden = false;
    if (e.result) e.result.hidden = true;
    if (e.progress) e.progress.hidden = true;
    releaseDownload();
  }

  async function unlockPDF() {
    clearError();
    if (!file) return showError("Please select a protected PDF.");
    if (!e.password.value) return showError("Please enter the current PDF password.");
    if (e.button.disabled) return;

    e.button.disabled = true;
    if (e.result) e.result.hidden = true;
    releaseDownload();

    let loadingTask, pdf;

    try {
      setProgress(5, "Loading PDF engine...");

      const CDN = "https://cdn.jsdelivr.net/npm";
      const pdfjsMod = await import(`${CDN}/pdfjs-dist@3.11.174/+esm`);
      const pdfjsLib = pdfjsMod.default || pdfjsMod;
      const { PDFDocument } = await import(`${CDN}/pdf-lib@1.17.1/+esm`);

      pdfjsLib.GlobalWorkerOptions.workerSrc = `${CDN}/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;

      setProgress(15, "Opening your protected PDF...");
      const bytes = new Uint8Array(await file.arrayBuffer());

      loadingTask = pdfjsLib.getDocument({ data: bytes, password: e.password.value });
      pdf = await loadingTask.promise;

      const outputPDF = await PDFDocument.create();
      const scale = 2.0;

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        setProgress(
          15 + Math.round(((pageNumber - 1) / pdf.numPages) * 70),
          `Unlocking page ${pageNumber} of ${pdf.numPages}...`
        );

        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        const context = canvas.getContext("2d", { alpha: false });
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: context, viewport, background: "#ffffff" }).promise;

        const pngBlob = await new Promise((resolve, reject) => {
          canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Render failed"))), "image/png");
        });

        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
        const embeddedImage = await outputPDF.embedPng(pngBytes);

        const pageWidth = viewport.width / scale;
        const pageHeight = viewport.height / scale;
        const outputPage = outputPDF.addPage([pageWidth, pageHeight]);
        outputPage.drawImage(embeddedImage, { x: 0, y: 0, width: pageWidth, height: pageHeight });

        canvas.width = 1;
        canvas.height = 1;
        page.cleanup();
      }

      setProgress(90, "Creating your unlocked PDF...");
      const outputBytes = await outputPDF.save();

      outputBlob = new Blob([outputBytes], { type: "application/pdf" });
      outputName = `${file.name.replace(/\.pdf$/i, "")}-unlocked.pdf`;
      downloadUrl = URL.createObjectURL(outputBlob);

      if (e.outputName) e.outputName.textContent = outputName;
      if (e.outputSize) e.outputSize.textContent = formatSize(outputBlob.size);

      setProgress(100, "Your unlocked PDF is ready!");
      if (e.result) e.result.hidden = false;

    } catch (err) {
      console.error("PDF unlock error:", err);
      if (err.name === "PasswordException" || err.code === 1 || err.code === 2) {
        showError("Incorrect PDF password. Please check it and try again.");
      } else {
        showError(err.message || "Unable to unlock this PDF. Please check the password.");
      }
    } finally {
      if (pdf) try { await pdf.destroy(); } catch (_) {}
      else if (loadingTask) try { await loadingTask.destroy(); } catch (_) {}
      e.button.disabled = false;
    }
  }

  function downloadPDF() {
    if (!downloadUrl) return showError("Your unlocked PDF is not ready.");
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
    if (e.preview) e.preview.hidden = true;
    if (e.result) e.result.hidden = true;
    if (e.progress) e.progress.hidden = true;
    if (e.progressBar) e.progressBar.style.width = "0%";
    e.button.disabled = false;
    clearError();
    releaseDownload();
  }

  e.file.addEventListener("change", ev => selectFile(ev.target.files?.[0]));
  if (e.drop) {
    e.drop.addEventListener("dragover", ev => { ev.preventDefault(); e.drop.classList.add("drag-over"); });
    e.drop.addEventListener("dragleave", () => e.drop.classList.remove("drag-over"));
    e.drop.addEventListener("drop", ev => { ev.preventDefault(); e.drop.classList.remove("drag-over"); selectFile(ev.dataTransfer.files?.[0]); });
  }
  if (e.toggle) {
    e.toggle.addEventListener("click", () => {
      const visible = e.password.type === "password";
      e.password.type = visible ? "text" : "password";
      e.toggle.textContent = visible ? "Hide" : "Show";
    });
  }
  if (e.remove) e.remove.addEventListener("click", resetTool);
  e.button.addEventListener("click", unlockPDF);
  if (e.download) e.download.addEventListener("click", downloadPDF);
  if (e.reset) e.reset.addEventListener("click", resetTool);
}
