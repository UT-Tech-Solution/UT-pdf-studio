import { PDFDocument } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";

(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const e = {
    drop: $("esignDropZone"), file: $("esignFile"),
    preview: $("esignFilePreview"), name: $("esignFileName"),
    size: $("esignFileSize"), pages: $("esignPageCount"),
    remove: $("esignRemoveBtn"), canvas: $("signatureCanvas"),
    placeholder: $("signaturePlaceholder"), clear: $("esignClearBtn"),
    status: $("signatureStatus"), targetPage: $("esignTargetPage"),
    position: $("esignPosition"), sizeOption: $("esignSize"),
    button: $("esignBtn"), progress: $("esignProgress"),
    progressText: $("esignProgressText"),
    progressBar: $("esignProgressBar"), result: $("esignResult"),
    outputName: $("esignOutputName"), outputSize: $("esignOutputSize"),
    download: $("esignDownloadBtn"), reset: $("esignResetBtn"),
    error: $("esignError")
  };

  const ctx = e.canvas.getContext("2d");
  let file = null, url = null, blob = null, filename = "";
  let drawing = false, hasSignature = false, lastPoint = null;

  const formatSize = n => n < 1024 ? `${n} B` :
    n < 1048576 ? `${(n / 1024).toFixed(1)} KB` :
    `${(n / 1048576).toFixed(2)} MB`;

  function error(message) {
    e.error.textContent = message;
    e.error.hidden = false;
  }

  function clearError() {
    e.error.textContent = "";
    e.error.hidden = true;
  }

  function progress(value, message) {
    e.progress.hidden = false;
    e.progressText.textContent = message;
    e.progressBar.style.width = `${value}%`;
    e.progressBar.setAttribute("aria-valuenow", value);
  }

  function release() {
    if (url) URL.revokeObjectURL(url);
    url = blob = null;
    filename = "";
  }

  function clearSignature() {
    ctx.clearRect(0, 0, e.canvas.width, e.canvas.height);
    hasSignature = false;
    drawing = false;
    lastPoint = null;
    e.placeholder.hidden = false;
    e.status.textContent = "No signature added";
  }

  function selectFile(f) {
    clearError();
    if (!f) return;

    if (f.type !== "application/pdf" &&
        !f.name.toLowerCase().endsWith(".pdf")) {
      error("Please select a valid PDF file.");
      return;
    }

    if (f.size > 500 * 1024 * 1024) {
      error("Please choose a PDF smaller than 500 MB.");
      return;
    }

    file = f;
    e.name.textContent = f.name;
    e.size.textContent = formatSize(f.size);
    e.pages.textContent = "PDF selected";
    e.preview.hidden = false;
    e.result.hidden = true;
    e.progress.hidden = true;
    release();
  }

  function pointFromEvent(event) {
    const rect = e.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * e.canvas.width / rect.width,
      y: (event.clientY - rect.top) * e.canvas.height / rect.height
    };
  }

  function startDrawing(event) {
    event.preventDefault();
    drawing = true;
    lastPoint = pointFromEvent(event);

    try {
      e.canvas.setPointerCapture(event.pointerId);
    } catch (_) {}

    ctx.beginPath();
    ctx.moveTo(lastPoint.x, lastPoint.y);
  }

  function draw(event) {
    if (!drawing) return;
    event.preventDefault();

    const point = pointFromEvent(event);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#172033";

    ctx.beginPath();
    ctx.moveTo(lastPoint.x, lastPoint.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();

    lastPoint = point;
    hasSignature = true;
    e.placeholder.hidden = true;
    e.status.textContent = "Signature captured";
  }

  function stopDrawing() {
    drawing = false;
    lastPoint = null;
  }

  function signatureDimensions(pageWidth, pageHeight, imageWidth, imageHeight) {
    const choice = e.sizeOption.value;
    const maxWidth = choice === "small" ? 110 :
      choice === "large" ? 240 : 175;

    const scale = Math.min(maxWidth / imageWidth, 75 / imageHeight, 1);
    return {
      width: imageWidth * scale,
      height: imageHeight * scale
    };
  }

  function getCoordinates(page, width, height) {
    const margin = 36;
    const position = e.position.value;

    let x = margin;
    let y = margin;

    if (position.includes("right")) x = page.getWidth() - width - margin;
    if (position.includes("center")) x = (page.getWidth() - width) / 2;
    if (position.startsWith("top")) y = page.getHeight() - height - margin;

    return { x, y };
  }

  async function signPDF() {
    clearError();

    if (!file) return error("Please select a PDF file.");
    if (!hasSignature) return error("Please draw your signature first.");
    if (e.button.disabled) return;

    e.button.disabled = true;
    e.result.hidden = true;
    release();

    try {
      progress(10, "Reading your PDF...");
      const bytes = await file.arrayBuffer();
      const pdf = await PDFDocument.load(bytes);
      const pageCount = pdf.getPageCount();

      const pageNumber = Number(e.targetPage.value);
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pageCount) {
        throw new Error(`Enter a page number between 1 and ${pageCount}.`);
      }

      progress(40, "Preparing your signature...");
      const pngData = e.canvas.toDataURL("image/png");
      const signature = await pdf.embedPng(pngData);

      const page = pdf.getPage(pageNumber - 1);
      const dimensions = signatureDimensions(
        page.getWidth(),
        page.getHeight(),
        signature.width,
        signature.height
      );

      const coords = getCoordinates(page, dimensions.width, dimensions.height);

      progress(70, "Adding your signature...");
      page.drawImage(signature, {
        x: coords.x,
        y: coords.y,
        width: dimensions.width,
        height: dimensions.height
      });

      progress(90, "Creating your signed PDF...");
      const output = await pdf.save();

      blob = new Blob([output], { type: "application/pdf" });
      filename = `${file.name.replace(/\.pdf$/i, "")}-signed.pdf`;
      url = URL.createObjectURL(blob);

      e.outputName.textContent = filename;
      e.outputSize.textContent = formatSize(blob.size);
      progress(100, "Your signed PDF is ready!");
      e.result.hidden = false;

    } catch (err) {
      console.error(err);
      error(err.message || "Unable to sign this PDF. Please try again.");
    } finally {
      e.button.disabled = false;
    }
  }

  function download() {
    if (!url) return error("Your signed PDF is not ready.");
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  }

  function reset() {
    file = null;
    e.file.value = "";
    e.preview.hidden = true;
    e.result.hidden = true;
    e.progress.hidden = true;
    e.progressBar.style.width = "0%";
    e.button.disabled = false;
    e.targetPage.value = "1";
    clearSignature();
    clearError();
    release();
  }

  e.file.addEventListener("change", ev => selectFile(ev.target.files[0]));

  e.drop.addEventListener("dragover", ev => {
    ev.preventDefault();
    e.drop.classList.add("drag-over");
  });

  e.drop.addEventListener("dragleave", () =>
    e.drop.classList.remove("drag-over"));

  e.drop.addEventListener("drop", ev => {
    ev.preventDefault();
    e.drop.classList.remove("drag-over");
    selectFile(ev.dataTransfer.files[0]);
  });

  e.canvas.addEventListener("pointerdown", startDrawing);
  e.canvas.addEventListener("pointermove", draw);
  e.canvas.addEventListener("pointerup", stopDrawing);
  e.canvas.addEventListener("pointercancel", stopDrawing);
  e.canvas.addEventListener("pointerleave", stopDrawing);

  e.clear.addEventListener("click", clearSignature);
  e.remove.addEventListener("click", reset);
  e.button.addEventListener("click", signPDF);
  e.download.addEventListener("click", download);
  e.reset.addEventListener("click", reset);

  clearSignature();
  window.addEventListener("beforeunload", release);
})();
