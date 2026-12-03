(function initReader() {
  const readerDocTitle = document.getElementById('readerDocTitle');
  const readerDocMeta = document.getElementById('readerDocMeta');
  const readerContent = document.getElementById('readerContent');
  const readerEmptyState = document.getElementById('readerEmptyState');
  const readingSurface = document.getElementById('readingSurface');
  const readerWorkspace = document.getElementById('readerWorkspace');
  const refPhotoPane = document.getElementById('refPhotoPane');
  const refPhotoImg = document.getElementById('refPhotoImg');

  const typeSpeedSelect = document.getElementById('typeSpeedSelect');
  const themeSelect = document.getElementById('themeSelect');
  const fontMinusBtn = document.getElementById('fontMinusBtn');
  const fontPlusBtn = document.getElementById('fontPlusBtn');
  const toggleAllAnswersBtn = document.getElementById('toggleAllAnswersBtn');
  const readAloudBtn = document.getElementById('readAloudBtn');
  const splitRefBtn = document.getElementById('splitRefBtn');
  const editRawBtn = document.getElementById('editRawBtn');
  const downloadNotesPdfBtn = document.getElementById('downloadNotesPdfBtn');
  const goToExamBtn = document.getElementById('goToExamBtn');

  const rawEditorModal = document.getElementById('rawEditorModal');
  const rawTextInput = document.getElementById('rawTextInput');
  const cancelRawEditBtn = document.getElementById('cancelRawEditBtn');
  const saveRawEditBtn = document.getElementById('saveRawEditBtn');

  let fontSizePx = 17;
  let showAllAnswers = false;
  let typeTimer = null;
  let isSpeaking = false;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderMcqList(doc) {
    const cards = doc.mcqs.map((q, idx) => {
      const labels = q.optionLabels || ['ক', 'খ', 'গ', 'ঘ'];
      const opts = (q.options || [])
        .map(
          (opt, oi) =>
            `<div class="read-opt"><strong>(${escapeHtml(labels[oi] || String.fromCharCode(65 + oi))})</strong> ${escapeHtml(opt)}</div>`
        )
        .join('');

      const ansBlock = q.answerText
        ? `<div class="read-answer-row">
            <button class="peek-btn" data-peek="${idx}">উত্তর দেখুন</button>
            <span class="answer-reveal ${showAllAnswers ? '' : 'hidden'}" id="ansReveal_${idx}">
              উত্তর: ${escapeHtml(q.answerText)}
            </span>
          </div>`
        : '';

      return `
        <article class="read-mcq-card" style="opacity:0;transform:translateY(8px);transition:all 0.25s ease;">
          <div class="read-q-title">${escapeHtml(q.number || idx + 1)}. ${escapeHtml(q.question)}</div>
          <div class="read-opts">${opts}</div>
          ${ansBlock}
        </article>`;
    });

    readerContent.innerHTML = cards.join('');

    readerContent.querySelectorAll('[data-peek]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(`ansReveal_${btn.dataset.peek}`);
        if (target) target.classList.toggle('hidden');
      });
    });

    const speed = typeSpeedSelect.value;
    const delay = speed === 'instant' ? 0 : speed === 'fast' ? 55 : 130;
    const cardEls = Array.from(readerContent.querySelectorAll('.read-mcq-card'));

    clearInterval(typeTimer);
    if (delay === 0) {
      cardEls.forEach((c) => {
        c.style.opacity = '1';
        c.style.transform = 'none';
      });
      return;
    }

    let i = 0;
    typeTimer = setInterval(() => {
      if (i >= cardEls.length) {
        clearInterval(typeTimer);
        return;
      }
      cardEls[i].style.opacity = '1';
      cardEls[i].style.transform = 'none';
      i++;
    }, delay);
  }

  function renderPlainText(doc) {
    const fullText = (doc.paragraphs && doc.paragraphs.length > 0
      ? doc.paragraphs.join('\n\n')
      : doc.rawText || ''
    ).trim();

    clearInterval(typeTimer);
    const speed = typeSpeedSelect.value;
    if (speed === 'instant') {
      readerContent.innerHTML = `<div style="white-space:pre-wrap;">${escapeHtml(fullText)}</div>`;
      return;
    }

    readerContent.innerHTML = `<div id="typeOut" style="white-space:pre-wrap;"></div>`;
    const out = document.getElementById('typeOut');
    let idx = 0;
    const chunk = speed === 'fast' ? 14 : 5;
    typeTimer = setInterval(() => {
      idx += chunk;
      out.textContent = fullText.slice(0, idx);
      if (idx >= fullText.length) clearInterval(typeTimer);
    }, 24);
  }

  window.StudyBloom.renderReader = function renderReader(doc) {
    if (!doc) return;
    readerEmptyState.classList.add('hidden');
    readerDocTitle.textContent = doc.title || 'Scanned Study Page';
    readerDocMeta.textContent =
      doc.mcqs && doc.mcqs.length > 0
        ? `${doc.mcqs.length} MCQs • ${doc.engineUsed || 'Optical'}`
        : `Reading Notes • ${doc.engineUsed || 'Optical'}`;

    if (doc.imageUrl) {
      refPhotoImg.src = doc.imageUrl;
    }

    showAllAnswers = false;
    toggleAllAnswersBtn.textContent = 'Show All Answers';
    readingSurface.style.fontSize = `${fontSizePx}px`;

    if (doc.mcqs && doc.mcqs.length > 0) {
      renderMcqList(doc);
    } else {
      renderPlainText(doc);
    }
  };

  window.StudyBloom.openDocument = function openDocument(doc, targetTab = 'reader') {
    window.StudyBloom.activeDoc = doc;
    window.StudyBloom.renderReader(doc);
    window.StudyBloom.loadExam(doc);
    window.StudyBloom.switchTab(targetTab);
  };

  themeSelect.addEventListener('change', () => {
    readingSurface.classList.remove('theme-light', 'theme-sepia', 'theme-dark');
    readingSurface.classList.add(`theme-${themeSelect.value}`);
  });

  fontMinusBtn.addEventListener('click', () => {
    fontSizePx = Math.max(13, fontSizePx - 1);
    readingSurface.style.fontSize = `${fontSizePx}px`;
  });

  fontPlusBtn.addEventListener('click', () => {
    fontSizePx = Math.min(26, fontSizePx + 1);
    readingSurface.style.fontSize = `${fontSizePx}px`;
  });

  toggleAllAnswersBtn.addEventListener('click', () => {
    showAllAnswers = !showAllAnswers;
    toggleAllAnswersBtn.textContent = showAllAnswers ? 'Hide All Answers' : 'Show All Answers';
    readerContent.querySelectorAll('.answer-reveal').forEach((el) => {
      el.classList.toggle('hidden', !showAllAnswers);
    });
  });

  splitRefBtn.addEventListener('click', () => {
    const willShow = refPhotoPane.classList.contains('hidden');
    refPhotoPane.classList.toggle('hidden', !willShow);
    readerWorkspace.classList.toggle('split', willShow);
  });

  readAloudBtn.addEventListener('click', () => {
    const doc = window.StudyBloom.activeDoc;
    if (!doc || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      isSpeaking = false;
      readAloudBtn.textContent = '🔊 Read Aloud';
      return;
    }

    const speakText =
      doc.mcqs && doc.mcqs.length > 0
        ? doc.mcqs.map((q) => `${q.number}. ${q.question}`).join('। ')
        : doc.rawText || '';

    const utter = new SpeechSynthesisUtterance(speakText);
    utter.lang = doc.language === 'bn' ? 'bn-BD' : 'en-US';
    utter.onend = () => {
      isSpeaking = false;
      readAloudBtn.textContent = '🔊 Read Aloud';
    };
    isSpeaking = true;
    readAloudBtn.textContent = '⏹ Stop Audio';
    window.speechSynthesis.speak(utter);
  });

  editRawBtn.addEventListener('click', () => {
    const doc = window.StudyBloom.activeDoc;
    if (!doc) return;
    rawTextInput.value = doc.rawText || '';
    rawEditorModal.classList.remove('hidden');
  });

  cancelRawEditBtn.addEventListener('click', () => rawEditorModal.classList.add('hidden'));

  saveRawEditBtn.addEventListener('click', async () => {
    const doc = window.StudyBloom.activeDoc;
    if (!doc) return;
    const reparsed = window.StudyBloomParser.parseDocumentText(rawTextInput.value);
    const updated = { ...doc, ...reparsed };
    await window.StudyBloom.saveDocumentToCloud(updated);
    rawEditorModal.classList.add('hidden');
    window.StudyBloom.openDocument(updated, 'reader');
    window.StudyBloom.showToast('Text updated & synced to cloud!');
  });

  downloadNotesPdfBtn.addEventListener('click', () => {
    window.StudyBloom.exportPdf(true);
  });

  goToExamBtn.addEventListener('click', () => {
    window.StudyBloom.switchTab('exam');
  });

  // Uses Puppeteer PDF export when backend is connected, or clean browser A4 Print Sheet on GitHub Pages
  window.StudyBloom.exportPdf = async function exportPdf(includeAnswers) {
    const doc = window.StudyBloom.activeDoc;
    if (!doc) return window.StudyBloom.showToast('Scan a document first.');

    if (window.StudyBloom.backendConnected && window.StudyBloom.backendUrl) {
      window.StudyBloom.showToast('Generating printable A4 PDF...');
      try {
        const res = await fetch(`${window.StudyBloom.backendUrl}/api/export-pdf`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ document: doc, includeAnswers })
        });
        if (!res.ok) throw new Error('Server PDF export failed');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = includeAnswers ? 'studybloom-study-sheet.pdf' : 'studybloom-exam-sheet.pdf';
        a.click();
        URL.revokeObjectURL(url);
        return;
      } catch (_) {}
    }

    // Browser print-to-PDF sheet (works directly on GitHub Pages)
    const printWin = window.open('', '_blank', 'width=900,height=700');
    if (!printWin) {
      return window.StudyBloom.showToast('Allow popups to print or save as PDF.');
    }

    const mcqs = doc.mcqs || [];
    const itemsHtml = mcqs.length > 0
      ? `<div style="column-count:${mcqs.length > 6 ? 2 : 1};column-gap:22px;">` +
        mcqs
          .map((q, idx) => {
            const labels = q.optionLabels || ['ক', 'খ', 'গ', 'ঘ'];
            const opts = (q.options || [])
              .map(
                (o, oi) =>
                  `<div style="padding:2px 4px;${includeAnswers && oi === q.correctIndex ? 'background:#dcfce7;font-weight:700;' : ''}">(${escapeHtml(labels[oi] || '')}) ${escapeHtml(o)}</div>`
              )
              .join('');
            const ans = includeAnswers && q.answerText ? `<div style="color:#15803d;font-weight:700;margin-top:4px;">উত্তর: ${escapeHtml(q.answerText)}</div>` : '';
            return `<div style="break-inside:avoid;margin-bottom:12px;padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;">
              <div style="font-weight:700;margin-bottom:5px;">${escapeHtml(q.number || idx + 1)}. ${escapeHtml(q.question)}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;font-size:13px;">${opts}</div>
              ${ans}
            </div>`;
          })
          .join('') +
        '</div>'
      : `<div style="white-space:pre-wrap;line-height:1.8;">${escapeHtml(doc.rawText || '')}</div>`;

    printWin.document.write(`<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>${escapeHtml(doc.title)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
      <style>body{font-family:'Hind Siliguri',sans-serif;padding:24px;color:#1e1b4b;}</style></head>
      <body><h2 style="border-bottom:2px solid #6d28d9;padding-bottom:8px;">StudyBloom — ${escapeHtml(doc.title)}</h2>${itemsHtml}
      <script>setTimeout(()=>window.print(),450);</script></body></html>`);
    printWin.document.close();
  };
})();
