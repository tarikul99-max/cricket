(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StudyBloomParser = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const BN_DIGITS = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9'
  };

  const OPTION_INDEX_MAP = {
    'ক': 0, 'খ': 1, 'গ': 2, 'ঘ': 3,
    'a': 0, 'b': 1, 'c': 2, 'd': 3,
    'A': 0, 'B': 1, 'C': 2, 'D': 3
  };

  const OPTION_LABELS_BN = ['ক', 'খ', 'গ', 'ঘ'];
  const OPTION_LABELS_EN = ['A', 'B', 'C', 'D'];

  function toWesternNumber(str) {
    return String(str || '').replace(/[০-৯]/g, (d) => BN_DIGITS[d] || d);
  }

  function normalizeRawText(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/[|¦]/g, '।')
      .replace(/\u200c|\u200d/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function splitInlineOptions(line) {
    const markerRegex = /(?=(?:^|\s)(?:\([কখগঘa-dA-D]\)|[কখগঘa-dA-D][\.\)]))/g;
    const parts = line
      .split(markerRegex)
      .map((p) => p.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : [line.trim()];
  }

  function extractOptionEntry(segment) {
    const m = segment.match(/^(?:\(([কখগঘa-dA-D])\)|([কখগঘa-dA-D])[\.\)])\s*(.+)$/);
    if (!m) return null;
    const key = m[1] || m[2];
    const idx = OPTION_INDEX_MAP[key];
    if (idx === undefined) return null;
    return {
      key,
      index: idx,
      text: m[3].trim()
    };
  }

  function parseAnswerLine(line) {
    const ansMatch = line.match(/^(?:উত্তর|উঃ|উ:|Ans(?:wer)?)\s*[:ঃ\-]?\s*(.+)$/i);
    if (!ansMatch) return null;

    const rest = ansMatch[1].trim();
    const letterMatch = rest.match(/^(?:\(([কখগঘa-dA-D])\)|([কখগঘa-dA-D])(?:[\.\)\s]|$))\s*(.*)$/);
    if (letterMatch) {
      const key = letterMatch[1] || letterMatch[2];
      const idx = OPTION_INDEX_MAP[key];
      return {
        correctIndex: idx !== undefined ? idx : -1,
        answerKey: key,
        answerText: (letterMatch[3] || '').replace(/[।.]$/, '').trim()
      };
    }

    return {
      correctIndex: -1,
      answerKey: '',
      answerText: rest.replace(/[।.]$/, '').trim()
    };
  }

  function detectLanguage(text) {
    const bnChars = (text.match(/[\u0980-\u09FF]/g) || []).length;
    const enChars = (text.match(/[a-zA-Z]/g) || []).length;
    return bnChars > enChars * 0.4 ? 'bn' : 'en';
  }

  function parseDocumentText(rawText) {
    const cleaned = normalizeRawText(rawText);
    const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
    const lang = detectLanguage(cleaned);

    const sections = [];
    const mcqs = [];
    const plainParagraphs = [];

    let currentSection = '';
    let currentQ = null;

    const flushQuestion = () => {
      if (!currentQ) return;
      const filledOptions = currentQ.options.filter(Boolean);
      if (filledOptions.length >= 2) {
        const normalizedOpts = [];
        for (let i = 0; i < Math.max(4, currentQ.options.length); i++) {
          if (currentQ.options[i]) {
            normalizedOpts.push(currentQ.options[i]);
          }
        }

        if (currentQ.correctIndex === -1 && currentQ.answerText) {
          const lowerAns = currentQ.answerText.toLowerCase();
          const foundIdx = normalizedOpts.findIndex(
            (o) => o.toLowerCase().includes(lowerAns) || lowerAns.includes(o.toLowerCase())
          );
          if (foundIdx !== -1) currentQ.correctIndex = foundIdx;
        }

        const labels = lang === 'bn' ? OPTION_LABELS_BN : OPTION_LABELS_EN;
        const resolvedAnswer =
          currentQ.correctIndex >= 0 && normalizedOpts[currentQ.correctIndex]
            ? `(${labels[currentQ.correctIndex]}) ${normalizedOpts[currentQ.correctIndex]}`
            : currentQ.answerText || '';

        mcqs.push({
          number: currentQ.number,
          numericOrder: Number(toWesternNumber(currentQ.number)) || mcqs.length + 1,
          section: currentQ.section || currentSection,
          question: currentQ.question.trim(),
          options: normalizedOpts,
          optionLabels: labels.slice(0, normalizedOpts.length),
          correctIndex: currentQ.correctIndex,
          correctLabel: currentQ.correctIndex >= 0 ? labels[currentQ.correctIndex] : '',
          answerText: resolvedAnswer
        });
      } else if (currentQ.question) {
        plainParagraphs.push(`${currentQ.number}. ${currentQ.question}`);
      }
      currentQ = null;
    };

    for (const line of lines) {
      if (
        /^(?:[▶►•]?\s*)?(?:পাঠ[\s\-–]*[০-৯0-9]+|অধ্যায়[\s\-–]*[০-৯0-9]+|Chapter\s+[0-9]+|Lesson\s+[0-9]+|Unit\s+[0-9]+)/i.test(
          line
        )
      ) {
        flushQuestion();
        currentSection = line.replace(/^[▶►•\s]+/, '').trim();
        sections.push(currentSection);
        continue;
      }

      const parsedAns = parseAnswerLine(line);
      if (parsedAns && currentQ) {
        currentQ.correctIndex = parsedAns.correctIndex;
        currentQ.answerText = parsedAns.answerText;
        continue;
      }

      const qMatch = line.match(/^([০-৯0-9]{1,4})[\.\)\-।]\s*(.+)$/);
      if (qMatch && qMatch[2].length > 3) {
        flushQuestion();
        currentQ = {
          number: qMatch[1],
          section: currentSection,
          question: qMatch[2].trim(),
          options: [],
          correctIndex: -1,
          answerText: ''
        };
        continue;
      }

      if (currentQ) {
        let workLine = line;
        const embeddedAnsIdx = workLine.search(/(?:উত্তর|উঃ|Ans(?:wer)?)\s*[:ঃ\-]/i);
        if (embeddedAnsIdx > 0) {
          const ansPart = workLine.slice(embeddedAnsIdx).trim();
          const ansObj = parseAnswerLine(ansPart);
          if (ansObj) {
            currentQ.correctIndex = ansObj.correctIndex;
            currentQ.answerText = ansObj.answerText;
          }
          workLine = workLine.slice(0, embeddedAnsIdx).trim();
        }

        const chunks = splitInlineOptions(workLine);
        let matchedAnyOption = false;
        for (const chunk of chunks) {
          const opt = extractOptionEntry(chunk);
          if (opt) {
            currentQ.options[opt.index] = opt.text;
            matchedAnyOption = true;
          }
        }

        if (!matchedAnyOption && workLine && currentQ.options.length === 0) {
          currentQ.question += ' ' + workLine;
        }
        continue;
      }

      plainParagraphs.push(line);
    }

    flushQuestion();

    const seen = new Set();
    const uniqueMcqs = [];
    for (const item of mcqs) {
      const key = `${toWesternNumber(item.number)}::${item.question.slice(0, 28)}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueMcqs.push(item);
      }
    }

    uniqueMcqs.sort((a, b) => a.numericOrder - b.numericOrder);

    const detectedTitle =
      sections[0] ||
      (plainParagraphs[0] && plainParagraphs[0].slice(0, 65)) ||
      (uniqueMcqs.length > 0
        ? lang === 'bn'
          ? `বহুনির্বাচনি প্রশ্নপত্র (${uniqueMcqs.length} টি প্রশ্ন)`
          : `Practice MCQ Set (${uniqueMcqs.length} Questions)`
        : 'Scanned Study Page');

    return {
      title: detectedTitle,
      language: lang,
      documentType: uniqueMcqs.length > 0 ? 'mcq' : 'reading',
      sections,
      mcqs: uniqueMcqs,
      paragraphs: plainParagraphs,
      rawText: cleaned
    };
  }

  return {
    parseDocumentText,
    toWesternNumber
  };
});
