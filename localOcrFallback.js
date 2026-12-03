const path = require('path');
const Tesseract = require('tesseract.js');

const workerPool = {};

function mapLanguageCode(lang) {
  switch (lang) {
    case 'ben': return 'ben';
    case 'eng': return 'eng';
    case 'hin': return 'hin+eng';
    case 'ara': return 'ara+eng';
    default: return 'ben+eng';
  }
}

async function getWorker(langCode) {
  if (!workerPool[langCode]) {
    const cacheDir = path.join(__dirname, '..', 'data', 'tessdata');
    const worker = await Tesseract.createWorker(langCode, 1, { cachePath: cacheDir, logger: () => {} });
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    workerPool[langCode] = worker;
  }
  return workerPool[langCode];
}

async function extractTextLocally(imagePath, language = 'ben+eng') {
  const worker = await getWorker(mapLanguageCode(language));
  const { data } = await worker.recognize(imagePath);
  return {
    text: (data.text || '').trim(),
    confidence: Math.round(data.confidence || 0),
    engine: 'server-ocr'
  };
}

module.exports = { extractTextLocally };
