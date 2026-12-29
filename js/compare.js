import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.mjs";

export function initCompare() {
  "use strict";

  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.mjs";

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

  if (Object.values(e).some(element => !element)) {
    console.error("Compare: one or more required HTML elements are missing.");
    return;
  }

  let files = [null, null];
  let running = false;

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  }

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

  function selectFile(index, selected) {
    clearError();
    if (!selected) return;

    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      showError("Please select a valid PDF file.");
      return;
    }

    if (selected.size > 500 * 1024 * 1024) {
      showError("Please choose a PDF smaller than 500 MB.");
      return;
    }

    files[index] = selected;

    const number = index + 1;
    e[`name${number}`].textContent = selected.name;
    e[`size${number}`].textContent = formatSize(selected.size);
    e[`preview${number}`].hidden = false;

    e.result.hidden = true;
  }

  function removeFile(index) {
    files[index] = null;

    const number = index + 1;
    e[`file${number}`].value = "";
    e[`preview${number}`].hidden = true;
    e[`name${number}`].textContent = "";
    e[`size${number}`].textContent = "";

    e.result.hidden = true;
    e.progress.hidden = true;
    clearError();
  }

  async function extractPDF(file, index) {
    const bytes = new Uint8Array(await file.arrayBuffer());

    const loadingTask = pdfjsLib.getDocument({
      data: bytes
    });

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

        const completed =
          index === 0
            ? (pageNumber / pageCount) * 45
            : 45 + (pageNumber / pageCount) * 45;

        setProgress(
          Math.round(5 + completed),
          `Reading PDF ${index + 1}: page ${pageNumber} of ${pageCount}...`
        );

        page.cleanup();
      }

      return {
        pageCount,
        pages,
        text: pages.map((text, i) =>
          `Page ${i + 1}\n${text}`
        ).join("\n\n")
      };

    } finally {
      if (pdf) {
        try {
          await pdf.destroy();
        } catch (_) {}
      } else {
        try {
          await loadingTask.destroy();
        } catch (_) {}
      }
    }
  }

  function createDifferenceList(original, modified) {
    const differences = [];
    const maxPages = Math.max(
      original.pageCount,
      modified.pageCount
    );

    for (let i = 0; i < maxPages; i++) {
      const oldText = original.pages[i] ?? "";
      const newText = modified.pages[i] ?? "";

      if (oldText === newText) continue;

      differences.push({
        page: i + 1,
        original: oldText,
        modified: newText,
        type: !oldText
          ? "Page added"
          : !newText
            ? "Page removed"
            : "Text changed"
      });
    }

    return differences;
  }

  function renderDifferences(differences) {
    e.differences.replaceChildren();

    if (!differences.length) {
      e.differences.textContent =
        "No text differences detected. The extracted text matches on every page.";
      return;
    }

    differences.forEach(difference => {
      const card = document.createElement("div");
      card.className = "comparison-difference";

      const heading = document.createElement("h5");
      heading.textContent =
        `Page ${difference.page} — ${difference.type}`;

      const originalLabel = document.createElement("strong");
      originalLabel.textContent = "Original:";

      const originalText = document.createElement("p");
      originalText.textContent =
        difference.original || "(No text on this page)";

      const modifiedLabel = document.createElement("strong");
      modifiedLabel.textContent = "Modified:";

      const modifiedText = document.createElement("p");
      modifiedText.textContent =
        difference.modified || "(No text on this page)";

      card.append(
        heading,
        originalLabel,
        originalText,
        modifiedLabel,
        modifiedText
      );

      e.differences.appendChild(card);
    });
  }

  async function comparePDFs() {
    clearError();

    if (!files[0] || !files[1]) {
      showError("Please select both PDF files before comparing.");
      return;
    }

    if (running) return;

    running = true;
    e.button.disabled = true;
    e.result.hidden = true;

    try {
      setProgress(3, "Starting PDF comparison...");

      const original = await extractPDF(files[0], 0);
      const modified = await extractPDF(files[1], 1);

      setProgress(95, "Preparing comparison results...");

      const differences = createDifferenceList(
        original,
        modified
      );

      const pageDifference =
        modified.pageCount - original.pageCount;

      e.originalPages.textContent = original.pageCount;
      e.originalSize.textContent = formatSize(files[0].size);

      e.modifiedPages.textContent = modified.pageCount;
      e.modifiedSize.textContent = formatSize(files[1].size);

      e.pageDifference.textContent =
        pageDifference > 0
          ? `+${pageDifference}`
          : String(pageDifference);

      e.summary.textContent =
        `${differences.length} page(s) with text differences detected. ` +
        (pageDifference === 0
          ? "Both documents contain the same number of pages."
          : `The modified PDF has ${Math.abs(pageDifference)} ` +
            `${Math.abs(pageDifference) === 1 ? "page" : "pages"} ` +
            `${pageDifference > 0 ? "more" : "fewer"}.`);

      e.originalText.textContent =
        original.text || "No extractable text found in the original PDF.";

      e.modifiedText.textContent =
        modified.text || "No extractable text found in the modified PDF.";

      renderDifferences(differences);

      setProgress(100, "PDF comparison completed!");
      e.result.hidden = false;

    } catch (err) {
      console.error("PDF comparison error:", err);

      showError(
        err.message ||
        "Unable to compare these PDFs. Check that both files are valid and not password-protected."
      );

    } finally {
      running = false;
      e.button.disabled = false;
    }
  }

  function resetTool() {
    removeFile(0);
    removeFile(1);

    e.result.hidden = true;
    e.progress.hidden = true;
    e.progressBar.style.width = "0%";

    e.originalPages.textContent = "";
    e.originalSize.textContent = "";
    e.modifiedPages.textContent = "";
    e.modifiedSize.textContent = "";
    e.pageDifference.textContent = "";
    e.summary.textContent = "";
    e.originalText.textContent = "";
    e.modifiedText.textContent = "";
    e.differences.replaceChildren();

    e.button.disabled = false;
    running = false;
    clearError();
  }

  [0, 1].forEach(index => {
    const number = index + 1;

    e[`file${number}`].addEventListener("change", event => {
      selectFile(index, event.target.files?.[0]);
    });

    e[`drop${number}`].addEventListener("dragover", event => {
      event.preventDefault();
      e[`drop${number}`].classList.add("drag-over");
    });

    e[`drop${number}`].addEventListener("dragleave", () => {
      e[`drop${number}`].classList.remove("drag-over");
    });

    e[`drop${number}`].addEventListener("drop", event => {
      event.preventDefault();
      e[`drop${number}`].classList.remove("drag-over");
      selectFile(index, event.dataTransfer.files?.[0]);
    });

    e[`remove${number}`].addEventListener("click", () => {
      removeFile(index);
    });
  });

  e.button.addEventListener("click", comparePDFs);
  e.reset.addEventListener("click", resetTool);
}
