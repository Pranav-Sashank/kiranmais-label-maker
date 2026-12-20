(function () {
  const STORAGE_KEYS = {
    addr1: 'kiranmai_label_addr1',
    addr2: 'kiranmai_label_addr2',
    fontSize: 'kiranmai_label_font_size',
    paperSize: 'kiranmai_label_paper_size',
  };

  const FONT_SIZES = {
    small: '12pt',
    normal: '14pt',
    large: '16pt',
  };

  const inputs = {
    1: document.getElementById('address-1'),
    2: document.getElementById('address-2'),
  };

  const outputs = {
    1: document.getElementById('output-1'),
    2: document.getElementById('output-2'),
  };

  const hints = {
    1: document.getElementById('hint-1'),
    2: document.getElementById('hint-2'),
  };

  const paperSizeSelect = document.getElementById('paper-size-select');
  const fontSizeSelect = document.getElementById('font-size-select');
  const downloadPdfBtn = document.getElementById('download-pdf-btn');
  const printBtn = document.getElementById('print-btn');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const copy1To2Btn = document.getElementById('copy-1-to-2');
  const a4Sheet = document.getElementById('a4-sheet');
  const sheetStage = document.querySelector('.sheet-stage');
  const previewBadge = document.getElementById('preview-badge');
  const printPageStyle = document.getElementById('print-page-style');
  const labelHalves = {
    1: document.querySelector('.label-half[data-label="1"]'),
    2: document.querySelector('.label-half[data-label="2"]'),
  };

  let currentPaperSize = 'a4';

  /**
   * Normalize pasted address text:
   * - Normalize CRLF to LF
   * - Trim leading/trailing blank lines
   * - Trim trailing whitespace on each line
   */
  function normalizeAddress(raw) {
    if (!raw) return '';
    const lines = raw
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(/\s+$/g, ''));

    while (lines.length && lines[0].trim() === '') lines.shift();
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();

    return lines.join('\n');
  }

  /**
   * Keeps labels fitting cleanly inside the active paper format:
   * - A4 mode: fits both labels on a single 210mm x 297mm page.
   * - 4x6 mode: fits each active label inside its own 4in x 6in card.
   */
  function fitSheetToPage() {
    [1, 2].forEach((slot) => {
      outputs[slot].style.fontSize = '';
      outputs[slot].style.lineHeight = '';
    });

    const basePt = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--to-font-size') || '14'
    );

    if (currentPaperSize === '4x6') {
      [1, 2].forEach((slot) => {
        const outputEl = outputs[slot];
        const half = labelHalves[slot];
        if (!outputEl.textContent || half.classList.contains('is-hidden-4x6')) {
          return;
        }
        let currentPt = basePt;

        while (half.scrollHeight > half.clientHeight + 1 && currentPt > 8) {
          currentPt -= 0.5;
          outputEl.style.fontSize = `${currentPt}pt`;
          outputEl.style.lineHeight = '1.24';
        }
      });
      return;
    }

    let currentPt = basePt;
    while (a4Sheet.scrollHeight > a4Sheet.clientHeight + 2 && currentPt > 8.5) {
      currentPt -= 0.5;
      [1, 2].forEach((slot) => {
        if (outputs[slot].textContent) {
          outputs[slot].style.fontSize = `${currentPt}pt`;
          outputs[slot].style.lineHeight = '1.25';
        }
      });
    }
  }

  function defaultHintText(slot) {
    if (inputs[slot].value.trim()) {
      return `${normalizeAddress(inputs[slot].value).split('\n').length} line(s) on label`;
    }
    if (currentPaperSize === '4x6' && slot === 2) {
      return 'Optional in 4×6 mode — leave blank for 1 label';
    }
    return 'Ready for paste';
  }

  function update4x6SecondCardVisibility() {
    const hideSecond = currentPaperSize === '4x6' && !inputs[2].value.trim();
    labelHalves[2].classList.toggle('is-hidden-4x6', hideSecond);
  }

  function flashHint(slot, message) {
    const hint = hints[slot];
    if (!hint) return;
    hint.textContent = message;
    hint.classList.add('flash');
    clearTimeout(hint._timer);
    hint._timer = setTimeout(() => {
      hint.classList.remove('flash');
      hint.textContent = defaultHintText(slot);
    }, 1800);
  }

  function syncSlot(slot, save = true) {
    const raw = inputs[slot].value;
    const cleaned = normalizeAddress(raw);
    outputs[slot].textContent = cleaned;
    update4x6SecondCardVisibility();
    fitSheetToPage();

    if (save) {
      localStorage.setItem(STORAGE_KEYS[`addr${slot}`], raw);
    }

    if (!hints[slot].classList.contains('flash')) {
      hints[slot].textContent = defaultHintText(slot);
    }
  }

  function setSlotAddress(slot, text, statusMessage) {
    const cleaned = normalizeAddress(text);
    inputs[slot].value = cleaned;
    syncSlot(slot, true);
    if (statusMessage) {
      flashHint(slot, statusMessage);
    }
  }

  function applyFontSize(sizeKey) {
    const pt = FONT_SIZES[sizeKey] || FONT_SIZES.normal;
    document.documentElement.style.setProperty('--to-font-size', pt);
    fitSheetToPage();
  }

  function applyPaperSize(mode) {
    currentPaperSize = mode === '4x6' ? '4x6' : 'a4';
    const is4x6 = currentPaperSize === '4x6';

    a4Sheet.classList.toggle('mode-4x6', is4x6);
    previewBadge.textContent = is4x6
      ? 'Live 4" × 6" Package Label Preview'
      : 'Live A4 Sheet Preview';
    downloadPdfBtn.textContent = is4x6
      ? 'Download 4" × 6" PDF'
      : 'Download A4 PDF';
    printPageStyle.textContent = is4x6
      ? '@page { size: 4in 6in; margin: 0; }'
      : '@page { size: A4 portrait; margin: 0; }';

    update4x6SecondCardVisibility();
    fitSheetToPage();
    updatePreviewScale();

    [1, 2].forEach((slot) => {
      if (!hints[slot].classList.contains('flash')) {
        hints[slot].textContent = defaultHintText(slot);
      }
    });
  }

  /**
   * Scales the A4 preview proportionally on screen when the viewport
   * is narrower than 210mm + workspace padding, without affecting print.
   */
  function updatePreviewScale() {
    if (window.matchMedia('print').matches) {
      a4Sheet.style.transform = '';
      sheetStage.style.height = '';
      return;
    }

    a4Sheet.style.transform = '';
    sheetStage.style.height = '';

    const availableWidth = sheetStage.clientWidth - 8;
    const sheetWidth = a4Sheet.offsetWidth;
    const sheetHeight = a4Sheet.offsetHeight;

    if (availableWidth > 0 && sheetWidth > availableWidth) {
      const scale = availableWidth / sheetWidth;
      a4Sheet.style.transform = `scale(${scale})`;
      a4Sheet.style.transformOrigin = 'top center';
      sheetStage.style.height = `${sheetHeight * scale}px`;
    }
  }

  // Wire up textarea input & paste events
  [1, 2].forEach((slot) => {
    const textarea = inputs[slot];

    textarea.addEventListener('input', () => {
      syncSlot(slot, true);
    });

    textarea.addEventListener('paste', () => {
      // Wait for browser to insert pasted text, then normalize cleanly
      requestAnimationFrame(() => {
        const cleaned = normalizeAddress(textarea.value);
        if (cleaned !== textarea.value) {
          textarea.value = cleaned;
        }
        syncSlot(slot, true);
        flashHint(slot, 'Pasted onto sheet!');
      });
    });
  });

  // Paste buttons via Clipboard API
  document.querySelectorAll('.btn-paste').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const slot = Number(btn.dataset.target);
      try {
        if (!navigator.clipboard || !navigator.clipboard.readText) {
          throw new Error('Clipboard API unavailable');
        }
        const clipText = await navigator.clipboard.readText();
        if (!clipText.trim()) {
          flashHint(slot, 'Clipboard is empty');
          return;
        }
        setSlotAddress(slot, clipText, 'Pasted from clipboard!');
      } catch {
        inputs[slot].focus();
        flashHint(slot, 'Press Ctrl+V to paste here');
      }
    });
  });

  // Clear buttons
  document.querySelectorAll('.btn-clear').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = Number(btn.dataset.target);
      setSlotAddress(slot, '', 'Cleared');
      inputs[slot].focus();
    });
  });

  // Copy 1 -> 2
  copy1To2Btn.addEventListener('click', () => {
    setSlotAddress(2, inputs[1].value, 'Copied from Top label!');
  });

  // Clear both
  clearAllBtn.addEventListener('click', () => {
    setSlotAddress(1, '', 'Cleared');
    setSlotAddress(2, '', 'Cleared');
    inputs[1].focus();
  });

  // Click preview "To," block to jump to its textarea
  document.querySelectorAll('.to-block').forEach((block) => {
    block.addEventListener('click', () => {
      const target = Number(block.dataset.focusTarget);
      inputs[target].focus();
      inputs[target].scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  // Global paste shortcut when not focused in a form field
  document.addEventListener('paste', (event) => {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'TEXTAREA' || activeTag === 'INPUT' || activeTag === 'SELECT') {
      return;
    }
    const text = event.clipboardData?.getData('text/plain');
    if (!text || !text.trim()) return;

    event.preventDefault();
    const targetSlot = inputs[1].value.trim() === '' ? 1 : 2;
    setSlotAddress(targetSlot, text, `Auto-pasted into Label ${targetSlot}!`);
    inputs[targetSlot].focus();
  });

  // Options
  paperSizeSelect.addEventListener('change', () => {
    applyPaperSize(paperSizeSelect.value);
    localStorage.setItem(STORAGE_KEYS.paperSize, paperSizeSelect.value);
  });

  fontSizeSelect.addEventListener('change', () => {
    applyFontSize(fontSizeSelect.value);
    localStorage.setItem(STORAGE_KEYS.fontSize, fontSizeSelect.value);
  });

  /**
   * Reads the rendered logo.png into a PNG data URL for PDF embedding.
   */
  function getLogoDataUrl() {
    const img = document.querySelector('.from-logo-img');
    if (!img || !img.complete || !img.naturalWidth) return null;

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0);
    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspect: img.naturalHeight / img.naturalWidth,
    };
  }

  function getSelectedFontPt(slot) {
    const inlineSize = parseFloat(outputs[slot].style.fontSize);
    if (!Number.isNaN(inlineSize)) return inlineSize;
    return parseFloat(FONT_SIZES[fontSizeSelect.value] || FONT_SIZES.normal);
  }

  function build4x6Pdf(logoInfo) {
    const doc = new window.jspdf.jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: [4, 6],
    });

    const activeSlots = inputs[2].value.trim() ? [1, 2] : [1];
    const marginX = 0.36;
    const logoW = 82 / 25.4;
    const logoH = logoW * logoInfo.aspect;
    const bottomPad = 0.28;
    const maxLogoY = 6 - bottomPad - logoH;
    const maxFromY = maxLogoY - 0.14;

    activeSlots.forEach((slot, index) => {
      if (index > 0) {
        doc.addPage([4, 6], 'portrait');
      }

      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(14);
      doc.text('To,', marginX, 0.56);

      const text = normalizeAddress(inputs[slot].value);
      let addrEndY = 0.84;
      if (text) {
        let pt = getSelectedFontPt(slot);
        let wrapped = [];
        let lineH = 0;

        // Ensure text fits comfortably above FROM: inside the 4x6 page
        while (pt >= 8) {
          doc.setFontSize(pt);
          lineH = (pt * 1.35) / 72;
          wrapped = doc.splitTextToSize(text, 3.22);
          if (0.84 + wrapped.length * lineH <= maxFromY - 0.26 || pt <= 8) {
            break;
          }
          pt -= 0.5;
        }

        doc.text(wrapped, marginX + 0.06, 0.84, { lineHeightFactor: 1.35 });
        addrEndY = 0.84 + wrapped.length * lineH;
      }

      const fromY = Math.min(maxFromY, Math.max(1.38, addrEndY + 0.24));
      const logoY = fromY + 0.14;

      doc.setFontSize(13);
      doc.text('FROM:', marginX, fromY);
      doc.addImage(logoInfo.dataUrl, 'PNG', marginX, logoY, logoW, logoH);
    });

    doc.save('kiranmais-label-4x6.pdf');
  }

  function buildA4Pdf(logoInfo) {
    const doc = new window.jspdf.jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const marginX = 20;
    const logoW = 88;
    const logoH = logoW * logoInfo.aspect;

    function drawA4Label(slot, topY) {
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(16);
      doc.text('To,', marginX, topY + 6);

      const text = normalizeAddress(inputs[slot].value);
      let addrEndY = topY + 15;
      if (text) {
        const pt = getSelectedFontPt(slot);
        doc.setFontSize(pt);
        const lineH = pt * 0.352778 * 1.35;
        const wrapped = doc.splitTextToSize(text, 155);
        doc.text(wrapped, marginX + 2, topY + 15, { lineHeightFactor: 1.35 });
        addrEndY = topY + 15 + wrapped.length * lineH;
      }

      const toBlockBottom = Math.max(topY + 32, addrEndY + 4);
      const fromY = toBlockBottom + 5;
      const logoY = fromY + 3.5;

      doc.setFontSize(15);
      doc.text('FROM:', marginX, fromY);
      doc.addImage(logoInfo.dataUrl, 'PNG', marginX, logoY, logoW, logoH);

      return logoY + logoH;
    }

    const card1Bottom = drawA4Label(1, 14);
    const cutY = card1Bottom + 6;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    if (typeof doc.setLineDashPattern === 'function') {
      doc.setLineDashPattern([2, 2], 0);
    }
    doc.line(marginX, cutY, 190, cutY);
    if (typeof doc.setLineDashPattern === 'function') {
      doc.setLineDashPattern([], 0);
    }

    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.setFillColor(255, 255, 255);
    doc.rect(96, cutY - 2, 18, 4, 'F');
    doc.text('Cut here', 105, cutY + 1, { align: 'center' });

    drawA4Label(2, cutY + 6);
    doc.save('kiranmais-labels-a4.pdf');
  }

  function downloadPdf() {
    try {
      if (!window.jspdf || !window.jspdf.jsPDF) {
        throw new Error('jsPDF unavailable');
      }
      const logoInfo = getLogoDataUrl();
      if (!logoInfo) {
        throw new Error('Logo image not ready');
      }

      if (currentPaperSize === '4x6') {
        build4x6Pdf(logoInfo);
      } else {
        buildA4Pdf(logoInfo);
      }
    } catch {
      window.print();
    }
  }

  // Download direct PDF / Print dialog
  downloadPdfBtn.addEventListener('click', downloadPdf);

  printBtn.addEventListener('click', () => {
    window.print();
  });

  // Restore saved state on load
  function init() {
    const savedPaperSize = localStorage.getItem(STORAGE_KEYS.paperSize) || 'a4';
    paperSizeSelect.value = savedPaperSize;
    applyPaperSize(savedPaperSize);

    const savedFontSize = localStorage.getItem(STORAGE_KEYS.fontSize) || 'normal';
    fontSizeSelect.value = savedFontSize;
    applyFontSize(savedFontSize);

    inputs[1].value = localStorage.getItem(STORAGE_KEYS.addr1) || '';
    inputs[2].value = localStorage.getItem(STORAGE_KEYS.addr2) || '';
    syncSlot(1, false);
    syncSlot(2, false);

    updatePreviewScale();
    window.addEventListener('resize', updatePreviewScale);
    window.addEventListener('beforeprint', () => {
      a4Sheet.style.transform = '';
      sheetStage.style.height = '';
    });
    window.addEventListener('afterprint', updatePreviewScale);
  }

  init();
})();
