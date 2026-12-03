const { getBrowser } = require('./lensScanner');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function generateStudyPdf(docData, includeAnswers = false) {
  const browser = await getBrowser();
  const page = await browser.newPage();

  const mcqs = docData.mcqs || [];
  const paragraphs = docData.paragraphs || [];
  const title = docData.title || 'StudyBloom Sheet';

  const mcqMarkup = mcqs
    .map((q, idx) => {
      const labels = q.optionLabels || ['ক', 'খ', 'গ', 'ঘ'];
      const optsHtml = (q.options || [])
        .map((opt, oi) => {
          const isAns = includeAnswers && oi === q.correctIndex;
          return `<div class="opt ${isAns ? 'correct' : ''}">
            <span class="lbl">(${escapeHtml(labels[oi] || String.fromCharCode(65 + oi))})</span>
            <span>${escapeHtml(opt)}</span>
          </div>`;
        })
        .join('');
      const ansBadge = includeAnswers && q.answerText ? `<div class="ans-line">উত্তর: ${escapeHtml(q.answerText)}</div>` : '';
      return `<div class="q-card">
        <div class="q-title"><span class="q-num">${escapeHtml(q.number || idx + 1)}.</span><span>${escapeHtml(q.question)}</span></div>
        <div class="opt-grid">${optsHtml}</div>${ansBadge}
      </div>`;
    })
    .join('');

  const readingMarkup = mcqs.length === 0
    ? `<div class="reading-body">${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}</div>`
    : '';

  const html = `<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8" />
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: 'Hind Siliguri', 'Plus Jakarta Sans', sans-serif; color: #1e1b4b; margin: 0; line-height: 1.55; font-size: 13px; }
  .header { border-bottom: 2px solid #6d28d9; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
  .brand { font-size: 18px; font-weight: 700; color: #6d28d9; }
  .doc-title { font-size: 15px; font-weight: 600; margin-top: 2px; }
  .meta { font-size: 11px; color: #6b7280; text-align: right; }
  .q-list { column-count: ${mcqs.length > 6 ? 2 : 1}; column-gap: 20px; }
  .q-card { break-inside: avoid; margin-bottom: 12px; padding: 8px 10px; border: 1px solid #e5e7eb; border-radius: 8px; background: #fafafa; }
  .q-title { font-weight: 600; margin-bottom: 6px; }
  .q-num { color: #6d28d9; margin-right: 4px; }
  .opt-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; font-size: 12.2px; }
  .opt { padding: 2px 4px; border-radius: 4px; }
  .opt.correct { background: #dcfce7; font-weight: 600; color: #166534; }
  .ans-line { margin-top: 6px; font-size: 11.5px; font-weight: 600; color: #15803d; }
</style></head>
<body>
  <div class="header">
    <div><div class="brand">StudyBloom</div><div class="doc-title">${escapeHtml(title)}</div></div>
    <div class="meta"><div>${includeAnswers ? 'Study Sheet (With Answers)' : 'Practice Exam Sheet'}</div><div>${mcqs.length > 0 ? `${mcqs.length} Questions` : 'Reading Notes'}</div></div>
  </div>
  ${mcqs.length > 0 ? `<div class="q-list">${mcqMarkup}</div>` : readingMarkup}
</body></html>`;

  try {
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 25000 });
    return await page.pdf({ format: 'A4', printBackground: true });
  } finally {
    await page.close().catch(() => {});
  }
}

module.exports = { generateStudyPdf };
