import { encryptPDF } from "https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-encrypt-lite@1.2.0/+esm";

(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const e = {
    drop: $("protectDropZone"), file: $("protectFile"),
    preview: $("protectFilePreview"), name: $("protectFileName"),
    size: $("protectFileSize"), remove: $("protectRemoveBtn"),
    password: $("protectPassword"), toggle: $("protectTogglePassword"),
    strength: $("protectPasswordStrength"), label: $("protectStrengthLabel"),
    bar: $("protectStrengthBar"), confirm: $("protectConfirmPassword"),
    toggleConfirm: $("protectToggleConfirm"), button: $("protectBtn"),
    progress: $("protectProgress"), progressText: $("protectProgressText"),
    progressBar: $("protectProgressBar"), result: $("protectResult"),
    outputName: $("protectOutputName"), outputSize: $("protectOutputSize"),
    download: $("protectDownloadBtn"), reset: $("protectResetBtn"),
    error: $("protectError")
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

  function passwordStrength(value) {
    let score = 0;
    if (value.length >= 8) score++;
    if (value.length >= 12) score++;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
    if (/\d/.test(value)) score++;
    if (/[^A-Za-z0-9]/.test(value)) score++;

    const labels = ["Very Weak", "Weak", "Fair", "Good", "Strong", "Very Strong"];
    e.label.textContent = value ? labels[score] : "Not entered";
    e.bar.style.width = `${score * 20}%`;
    e.bar.dataset.strength = String(score);
    e.strength.setAttribute("aria-valuenow", String(score));
  }

  async function protect() {
    clearError();

    if (!file) return error("Please select a PDF file.");
    const password = e.password.value;
    if (password.length < 4) return error("Use a password with at least 4 characters.");
    if (password !== e.confirm.value) return error("The passwords do not match.");
    if (e.button.disabled) return;

    e.button.disabled = true;
    e.result.hidden = true;
    release();

    try {
      progress(15, "Reading your PDF...");
      const bytes = new Uint8Array(await file.arrayBuffer());

      progress(40, "Applying password protection...");
      const encrypted = await encryptPDF(bytes, password);

      progress(85, "Preparing your protected PDF...");
      blob = new Blob([encrypted], { type: "application/pdf" });
      filename = `${file.name.replace(/\.pdf$/i, "")}-protected.pdf`;
      url = URL.createObjectURL(blob);

      e.outputName.textContent = filename;
      e.outputSize.textContent = size(blob.size);
      progress(100, "Your protected PDF is ready!");
      e.result.hidden = false;
    } catch (err) {
      console.error(err);
      error(err.message || "Could not protect this PDF. It may be damaged or unsupported.");
    } finally {
      e.button.disabled = false;
    }
  }

  function download() {
    if (!url) return error("Your protected PDF is not ready.");
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  }

  function reset() {
    file = null;
    e.file.value = "";
    e.password.value = "";
    e.confirm.value = "";
    e.preview.hidden = true;
    e.result.hidden = true;
    e.progress.hidden = true;
    e.progressBar.style.width = "0%";
    e.button.disabled = false;
    passwordStrength("");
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

  e.password.addEventListener("input", () => passwordStrength(e.password.value));
  e.toggle.addEventListener("click", () => {
    e.password.type = e.password.type === "password" ? "text" : "password";
  });
  e.toggleConfirm.addEventListener("click", () => {
    e.confirm.type = e.confirm.type === "password" ? "text" : "password";
  });

  e.remove.addEventListener("click", reset);
  e.button.addEventListener("click", protect);
  e.download.addEventListener("click", download);
  e.reset.addEventListener("click", reset);
  window.addEventListener("beforeunload", release);
})();
