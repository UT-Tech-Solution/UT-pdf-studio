import {
  decryptPDF,
  isEncrypted
} from "https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-decrypt-lite@1.2.0/+esm";

(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const e = {
    drop: $("unprotectDropZone"), file: $("unprotectFile"),
    preview: $("unprotectFilePreview"), name: $("unprotectFileName"),
    size: $("unprotectFileSize"), remove: $("unprotectRemoveBtn"),
    password: $("unprotectPassword"), toggle: $("unprotectTogglePassword"),
    button: $("unprotectBtn"), progress: $("unprotectProgress"),
    progressText: $("unprotectProgressText"),
    progressBar: $("unprotectProgressBar"), result: $("unprotectResult"),
    outputName: $("unprotectOutputName"), outputSize: $("unprotectOutputSize"),
    download: $("unprotectDownloadBtn"), reset: $("unprotectResetBtn"),
    error: $("unprotectError")
  };

  let file = null, url = null, blob = null, filename = "";

  const size = n => n < 1024 ? `${n} B` :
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
    e.size.textContent = size(f.size);
    e.preview.hidden = false;
    e.result.hidden = true;
    e.progress.hidden = true;
    release();
  }

  async function unlock() {
    clearError();

    if (!file) return error("Please select a protected PDF.");
    if (!e.password.value) return error("Enter the current PDF password.");
    if (e.button.disabled) return;

    e.button.disabled = true;
    e.result.hidden = true;
    release();

    try {
      progress(15, "Reading your PDF...");
      const bytes = new Uint8Array(await file.arrayBuffer());

      progress(35, "Checking PDF protection...");
      const info = await isEncrypted(bytes);

      if (!info.encrypted) {
        throw new Error("This PDF does not appear to be password-protected.");
      }

      progress(55, "Removing password protection...");
      const decrypted = await decryptPDF(bytes, e.password.value);

      progress(85, "Preparing your unlocked PDF...");
      blob = new Blob([decrypted], { type: "application/pdf" });
      filename = `${file.name.replace(/\.pdf$/i, "")}-unlocked.pdf`;
      url = URL.createObjectURL(blob);

      e.outputName.textContent = filename;
      e.outputSize.textContent = size(blob.size);
      progress(100, "Your unlocked PDF is ready!");
      e.result.hidden = false;
    } catch (err) {
      console.error(err);
      error(err.message || "Unable to unlock this PDF. Check the password and try again.");
    } finally {
      e.button.disabled = false;
    }
  }

  function download() {
    if (!url) return error("Your unlocked PDF is not ready.");
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  }

  function reset() {
    file = null;
    e.file.value = "";
    e.password.value = "";
    e.preview.hidden = true;
    e.result.hidden = true;
    e.progress.hidden = true;
    e.progressBar.style.width = "0%";
    e.button.disabled = false;
    clearError();
    release();
  }

  e.file.addEventListener("change", ev => selectFile(ev.target.files[0]));
  e.drop.addEventListener("dragover", ev => {
    ev.preventDefault();
    e.drop.classList.add("drag-over");
  });
  e.drop.addEventListener("dragleave", () => e.drop.classList.remove("drag-over"));
  e.drop.addEventListener("drop", ev => {
    ev.preventDefault();
    e.drop.classList.remove("drag-over");
    selectFile(ev.dataTransfer.files[0]);
  });

  e.toggle.addEventListener("click", () => {
    e.password.type = e.password.type === "password" ? "text" : "password";
  });

  e.remove.addEventListener("click", reset);
  e.button.addEventListener("click", unlock);
  e.download.addEventListener("click", download);
  e.reset.addEventListener("click", reset);
  window.addEventListener("beforeunload", release);
})();
