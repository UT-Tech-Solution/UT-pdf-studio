export function initCompare() {
  "use strict";

  const $ = id => document.getElementById(id);

  const e = {
    drop1: $("compareDropZone1"),
    file1: $("compareFile1"),
    preview1: $("comparePreview1"),
    name1: $("compareName1"),
    size1: $("compareSize1"),
    remove1: $("compareRemove1"),

    drop2: $("compareDropZone2"),
    file2: $("compareFile2"),
    preview2: $("comparePreview2"),
    name2: $("compareName2"),
    size2: $("compareSize2"),
    remove2: $("compareRemove2"),

    button: $("compareBtn"),
    progress: $("compareProgress"),
    progressText: $("compareProgressText"),
    progressBar: $("compareProgressBar"),

    result: $("compareResult"),
    originalPages: $("compareOriginalPages"),
    originalSize: $("compareOriginalSize"),
    modifiedPages: $("compareModifiedPages"),
    modifiedSize: $("compareModifiedSize"),
    pageDifference: $("comparePageDifference"),
    summary: $("compareSummaryText"),
    originalText: $("compareOriginalText"),
    modifiedText: $("compareModifiedText"),
    differences: $("compareDifferences"),

    reset: $("compareResetBtn"),
    error: $("compareError")
  };

  if (!e.file1 || !e.file2 || !e.button) return;

  let files = [null, null];
  let running = false;

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  }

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

  function selectFile(index, selected) {
    clearError();
    if (!selected) return;

    if (selected.type !== "application/pdf" && !selected.name.toLowerCase().endsWith(".pdf")) {
      showError("Please select a valid PDF file.");
      return;
    }

    files[index] = selected;
    const n = index + 1;
    if (e[`name${n}`]) e[`name${n}`].textContent = selected.name;
    if (e[`size${n}`]) e[`size${n}`].textContent = formatSize(selected.size);
    if (e[`preview${n}`]) e[`preview${n}`].hidden = false;
    if (e.result) e.result.hidden = true;
  }

  function removeFile(index) {
    files[index] = null;
    const n = index + 1;
    if (e[`file${n}`]) e[`file${n}`].value = "";
    if (e[`preview${n}`]) e[`preview${n}`].hidden = true;
    if (e.result) e.result.hidden = true;
    if (e.progress) e.progress.hidden = true;
    clearError();
  }

  async function extractPDF(pdfjsLib, file, index) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjsLib.getDocument({ data: bytes });
    let pdf;

    try {
      pdf = await loadingTask.promise;
      const pages = [];
      const pageCount = pdf.numPages;

      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const text = content.items
          .filter(item => typeof item.str === "string")
          .map(item => item.str)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();

        pages.push(text);
        const completed = index === 0 ? (pageNumber / pageCount) * 40 : 40 + (pageNumber / pageCount) * 40;
        setProgress(Math.round(10 + completed), `Reading PDF ${index + 1}: page ${pageNumber} of ${pageCount}...`);
        page.cleanup();
      }

      return {
        pageCount,
        pages,
        text: pages.map((t, i) => `Page ${i + 1}\n${t}`).join("\n\n")
      };
    } finally {
      if (pdf) try { await pdf.destroy(); } catch (_) {}
      else try { await loadingTask.destroy(); } catch (_) {}
    }
  }

  async function comparePDFs() {
    clearError();
    if (!files[0] || !files[1]) return showError("Please select both PDF files before comparing.");
    if (running) return;

    running = true;
    e.button.disabled = true;
    if (e.result) e.result.hidden = true;

    try {
      setProgress(5, "Loading comparison engine...");

      const CDN = ["https:/", "cdn.jsdelivr.net", "npm"].join("/");
      const pdfjsLib = await import(`${CDN}/pdfjs-dist@4.4.168/build/pdf.min.mjs`);
      pdfjsLib.GlobalWorkerOptions.workerSrc = `${CDN}/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs`;

      const original = await extractPDF(pdfjsLib, files[0], 0);
      const modified = await extractPDF(pdfjsLib, files[1], 1);

      setProgress(95, "Preparing comparison results...");

      const differences = [];
      const maxPages = Math.max(original.pageCount, modified.pageCount);
      for (let i = 0; i < maxPages; i++) {
        const oldText = original.pages[i] ?? "";
        const newText = modified.pages[i] ?? "";
        if (oldText !== newText) {
          differences.push({
            page: i + 1,
            original: oldText,
            modified: newText,
            type: !oldText ? "Page added" : !newText ? "Page removed" : "Text changed"
          });
        }
      }

      const pageDiff = modified.pageCount - original.pageCount;

      if (e.originalPages) e.originalPages.textContent = original.pageCount;
      if (e.originalSize) e.originalSize.textContent = formatSize(files[0].size);
      if (e.modifiedPages) e.modifiedPages.textContent = modified.pageCount;
      if (e.modifiedSize) e.modifiedSize.textContent = formatSize(files[1].size);
      if (e.pageDifference) e.pageDifference.textContent = pageDiff > 0 ? `+${pageDiff}` : String(pageDiff);

      if (e.summary) {
        e.summary.textContent =
          `${differences.length} page(s) with text differences detected. ` +
          (pageDiff === 0
            ? "Both documents have the same number of pages."
            : `Modified PDF has ${Math.abs(pageDiff)} ${Math.abs(pageDiff) === 1 ? "page" : "pages"} ${pageDiff > 0 ? "more" : "fewer"}.`);
      }

      if (e.originalText) e.originalText.textContent = original.text || "No text found in original PDF.";
      if (e.modifiedText) e.modifiedText.textContent = modified.text || "No text found in modified PDF.";

      if (e.differences) {
        e.differences.replaceChildren();
        if (!differences.length) {
          e.differences.textContent = "No text differences detected. Both files match.";
        } else {
          differences.forEach(diff => {
            const card = document.createElement("div");
            card.className = "comparison-difference";
            card.innerHTML = `<h5>Page ${diff.page} — ${diff.type}</h5><strong>Original:</strong><p>${diff.original || "(Empty)"}</p><strong>Modified:</strong><p>${diff.modified || "(Empty)"}</p>`;
            e.differences.appendChild(card);
          });
        }
      }

      setProgress(100, "PDF comparison completed!");
      if (e.result) e.result.hidden = false;

    } catch (err) {
      console.error("PDF comparison error:", err);
      showError(err.message || "Unable to compare these PDFs. Make sure neither file is password-protected.");
    } finally {
      running = false;
      e.button.disabled = false;
    }
  }

  function resetTool() {
    removeFile(0);
    removeFile(1);
    if (e.result) e.result.hidden = true;
    if (e.progress) e.progress.hidden = true;
    clearError();
  }

  [0, 1].forEach(index => {
    const n = index + 1;
    e[`file${n}`].addEventListener("change", ev => selectFile(index, ev.target.files?.[0]));
    if (e[`drop${n}`]) {
      e[`drop${n}`].addEventListener("dragover", ev => { ev.preventDefault(); e[`drop${n}`].classList.add("drag-over"); });
      e[`drop${n}`].addEventListener("dragleave", () => e[`drop${n}`].classList.remove("drag-over"));
      e[`drop${n}`].addEventListener("drop", ev => { ev.preventDefault(); e[`drop${n}`].classList.remove("drag-over"); selectFile(index, ev.dataTransfer.files?.[0]); });
    }
    if (e[`remove${n}`]) e[`remove${n}`].addEventListener("click", () => removeFile(index));
  });

  e.button.addEventListener("click", comparePDFs);
  if (e.reset) e.reset.addEventListener("click", resetTool);
}
