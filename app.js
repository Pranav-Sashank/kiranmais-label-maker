(function () {
  const STORAGE_KEYS = {
    addr1: 'kiranmai_label_addr1',
    addr2: 'kiranmai_label_addr2',
    fontSize: 'kiranmai_label_font_size',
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

  const fontSizeSelect = document.getElementById('font-size-select');
  const printBtn = document.getElementById('print-btn');
  const clearAllBtn = document.getElementById('clear-all-btn');
  const copy1To2Btn = document.getElementById('copy-1-to-2');
  const logoTemplate = document.getElementById('builtin-logo-template');
  const logoSlots = document.querySelectorAll('.from-logo-container');
  const a4Sheet = document.getElementById('a4-sheet');
  const sheetStage = document.querySelector('.sheet-stage');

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
   * Keeps both labels on a single A4 page if very long addresses are pasted,
   * without clipping or pushing the second "To," out of order.
   */
  function fitSheetToA4() {
    [1, 2].forEach((slot) => {
      outputs[slot].style.fontSize = '';
      outputs[slot].style.lineHeight = '';
    });

    const basePt = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--to-font-size') || '14'
    );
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

  function flashHint(slot, message) {
    const hint = hints[slot];
    if (!hint) return;
    hint.textContent = message;
    hint.classList.add('flash');
    clearTimeout(hint._timer);
    hint._timer = setTimeout(() => {
      hint.classList.remove('flash');
      hint.textContent = inputs[slot].value.trim()
        ? `${inputs[slot].value.split('\n').length} line(s) on sheet`
        : 'Ready for paste';
    }, 1800);
  }

  function syncSlot(slot, save = true) {
    const raw = inputs[slot].value;
    const cleaned = normalizeAddress(raw);
    outputs[slot].textContent = cleaned;
    fitSheetToA4();

    if (save) {
      localStorage.setItem(STORAGE_KEYS[`addr${slot}`], raw);
    }

    if (!hints[slot].classList.contains('flash')) {
      hints[slot].textContent = cleaned
        ? `${cleaned.split('\n').length} line(s) on sheet`
        : 'Ready for paste';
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

  function renderLogos() {
    logoSlots.forEach((slotEl, idx) => {
      slotEl.innerHTML = '';
      const clone = logoTemplate.content.cloneNode(true);
      const grad = clone.querySelector('#gownGrad');
      const dress = clone.querySelector('[fill="url(#gownGrad)"]');
      if (grad && dress) {
        const uniqueId = `gownGrad-${idx + 1}`;
        grad.id = uniqueId;
        dress.setAttribute('fill', `url(#${uniqueId})`);
      }
      slotEl.appendChild(clone);
    });
  }

  function applyFontSize(sizeKey) {
    const pt = FONT_SIZES[sizeKey] || FONT_SIZES.normal;
    document.documentElement.style.setProperty('--to-font-size', pt);
    fitSheetToA4();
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
  fontSizeSelect.addEventListener('change', () => {
    applyFontSize(fontSizeSelect.value);
    localStorage.setItem(STORAGE_KEYS.fontSize, fontSizeSelect.value);
  });

  // Print / Save PDF
  printBtn.addEventListener('click', () => {
    window.print();
  });

  // Restore saved state on load
  function init() {
    renderLogos();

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
