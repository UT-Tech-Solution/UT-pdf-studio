import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.mjs";

(() => {
  "use strict";

  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";

  const $ = id => document.getElementById(id);
  const e = {
    drop1: $("compareDropZone1"), file1: $("compareFile1"),
    preview1: $("comparePreview1"), name1: $("compareName1"),
    size1: $("compareSize1"), remove1: $("compareRemove1"),
    drop2: $("compareDropZone2"), file2: $("compareFile2"),
    preview2: $("comparePreview2"), name2: $("compareName2"),
    size2: $("compareSize2"), remove2: $("compareRemove2"),
    button: $("compareBtn"), progress: $("compareProgress"),
    progressText: $("compareProgressText"),
    progressBar: $("compareProgressBar"), result: $("compareResult"),
    originalPages: $("compareOriginalPages"),
    originalSize: $("compareOriginalSize"),
    modifiedPages: $("compareModifiedPages"),
    modifiedSize: $("compareModifiedSize"),
    pageDifference: $("comparePageDifference"),
    summary: $("compareSummaryText"),
    originalText: $("compareOriginalText"),
    modifiedText: $("compareModifiedText"),
    differences: $("compareDifferences"),
    reset: $("compareResetBtn"), error: $("compareError")
  };

  let files = [null, null];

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

  function selectFile(index, file) {
    clearError();
    if (!file) return;

    if (file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")) {
      error("Please select a valid PDF file.");
      return;
    }

    if (file.size > 500 * 1024 * 1024) {
      error("Please choose a PDF smaller than 500 MB.");
      return;
    }

    files[index] = file;
    const n = index + 1;
    e[`name${n}`].textContent = file.name;
    e[`size${n}`].textContent = formatSize(file.size);
    e[`preview${n}`].hidden = false;
    e.result.hidden = true;
  }

  function resetFile(index) {
    files[index] = null;
    const n = index + 1;
    e[`file${n}`].value = "";
    e[`preview${n}`].hidden = true;
    e[`name${n}`].textContent = "";
    e[`size${n}`].textContent = "";
    e.result.hidden = true;
  }

  async function extractPDF(file, index) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const task = pdfjsLib.getDocument({ data: bytes });
    const pdf = await task.promise;
    const pages = pdf.numPages;
    const textParts = [];

    for (let pageNumber = 1; pageNumber <= pages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map(item => item.str || "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      textParts.push(`Page ${pageNumber}\n${text}`);
      progress(
        Math.round(((index * 50) + (pageNumber / pages) * 45)),
        `Reading PDF ${index + 1}: page ${pageNumber} of ${pages}...`
      );
    }

    return { pages, text: textParts.join("\n\n") };
  }

  function wordDifferences(a, b) {
    const first = a.split(/\s+/).filter(Boolean);
    const second = b.split(/\s+/).filter(Boolean);
    const max = Math.max(first.length, second.length);
    const changes = [];

    for (let i = 0; i < max; i++) {
      if (first[i] !== second[i]) {
        changes.push({
          old: first[i] ?? "(none)",
          current: second[i] ?? "(none)"
        });
      }
    }

    return changes;
  }

  function safeText(parent, text) {
    parent.textContent = text || "No extractable text found.";
  }

  async function compare() {
    clearError();

    if (!files[0] || !files[1]) {
      return error("Please select both PDF files before comparing.");
    }

    if (e.button.disabled) return;
    e.button.disabled = true;
    e.result.hidden = true;

    try {
      progress(5, "Starting comparison...");

      const original = await extractPDF(files[0], 0);
      const modified = await extractPDF(files[1], 1);

      progress(95, "Preparing comparison results...");

      const changes = wordDifferences(original.text, modified.text);
      const pageDiff = modified.pages - original.pages;

      e.originalPages.textContent = original.pages;
      e.originalSize.textContent = formatSize(files[0].size);
      e.modifiedPages.textContent = modified.pages;
      e.modifiedSize.textContent = formatSize(files[1].size);
      e.pageDifference.textContent =
        pageDiff > 0 ? `+${pageDiff}` : String(pageDiff);

      e.summary.textContent =
        `${changes.length} text difference(s) detected. ` +
        (pageDiff === 0
          ? "Both PDFs have the same number of pages."
          : `The modified PDF has ${Math.abs(pageDiff)} ${Math.abs(pageDiff) === 1 ? "page" : "pages"} ${pageDiff > 0 ? "more" : "fewer"}.`);

      safeText(e.originalText, original.text);
      safeText(e.modifiedText, modified.text);

      e.differences.replaceChildren();

      if (!changes.length) {
        e.differences.textContent = "No text differences detected.";
      } else {
        const limit = 300;
        changes.slice(0, limit).forEach((change, index) => {
          const row = document.createElement("div");
          row.className = "comparison-difference";

          const number = document.createElement("strong");
          number.textContent = `${index + 1}. `;

          const oldText = document.createElement("span");
          oldText.textContent = `Original: ${change.old}`;

          const newText = document.createElement("span");
          newText.textContent = `Modified: ${change.current}`;

          row.append(number, oldText, document.createElement("br"), newText);
          e.differences.appendChild(row);
        });

        if (changes.length > limit) {
          const note = document.createElement("p");
          note.textContent = `Showing the first ${limit} differences out of ${changes.length}.`;
          e.differences.appendChild(note);
        }
      }

      progress(100, "Comparison complete!");
      e.result.hidden = false;

    } catch (err) {
      console.error(err);
      error(err.message || "Unable to compare these PDFs. Check that they are valid and not password-protected.");
    } finally {
      e.button.disabled = false;
    }
  }

  function reset() {
    resetFile(0);
    resetFile(1);
    e.result.hidden = true;
    e.progress.hidden = true;
    e.progressBar.style.width = "0%";
    e.button.disabled = false;
    clearError();
  }

  [0, 1].forEach(index => {
    const n = index + 1;

    e[`file${n}`].addEventListener("change", ev =>
      selectFile(index, ev.target.files[0]));

    e[`remove${n}`].addEventListener("click", () => resetFile(index));

    e[`drop${n}`].addEventListener("dragover", ev => {
      ev.preventDefault();
      e[`drop${n}`].classList.add("drag-over");
    });

    e[`drop${n}`].addEventListener("dragleave", () =>
      e[`drop${n}`].classList.remove("drag-over"));

    e[`drop${n}`].addEventListener("drop", ev => {
      ev.preventDefault();
      e[`drop${n}`].classList.remove("drag-over");
      selectFile(index, ev.dataTransfer.files[0]);
    });
  });

  e.button.addEventListener("click", compare);
  e.reset.addEventListener("click", reset);
})();
