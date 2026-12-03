require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

const { prepareDocumentImages, cleanupTempFiles } = require('./services/imageProcessor');
const { extractTextWithLens, closeBrowser } = require('./services/lensScanner');
const { extractTextLocally } = require('./services/localOcrFallback');
const { parseDocumentText } = require('./services/mcqParser');
const { generateStudyPdf } = require('./services/pdfExporter');

const app = express();
const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DATA_DIR = path.join(__dirname, 'data');

for (const dir of [UPLOAD_DIR, DATA_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Allow GitHub Pages frontend and localhost origins to call this Puppeteer backend
app.use(cors({ origin: true }));
app.use(express.json({ limit: '25mb' }));

// Also serve the root GitHub Pages frontend locally at http://localhost:3000
app.use(express.static(path.join(__dirname, '..')));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `scan_${Date.now()}_${uuidv4().slice(0, 6)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'studybloom-puppeteer' });
});

app.post('/api/scan', upload.array('pages', 10), async (req, res) => {
  const files = req.files || [];
  if (files.length === 0) {
    return res.status(400).json({ error: 'No page image uploaded.' });
  }

  const {
    engine = 'lens',
    columns = '2',
    language = 'ben+eng',
    enhance = 'true',
    rotate = '0'
  } = req.body || {};

  const tempToCleanup = [];
  const allSegmentTexts = [];
  const engineNotes = [];
  let usedEngine = engine;

  try {
    for (const file of files) {
      tempToCleanup.push(file.path);
      const prepared = await prepareDocumentImages(file.path, {
        columns: Number(columns),
        rotate: Number(rotate),
        enhance: enhance !== 'false'
      });

      tempToCleanup.push(prepared.cleanedPath);
      for (const seg of prepared.segments) {
        if (seg.path !== prepared.cleanedPath) tempToCleanup.push(seg.path);

        let result = null;
        if (engine === 'lens') {
          try {
            result = await extractTextWithLens(seg.path);
            usedEngine = 'puppeteer-lens';
          } catch (lensErr) {
            engineNotes.push(`${seg.label}: Lens unavailable (${lensErr.message}), switched to local optical reader.`);
            result = await extractTextLocally(seg.path, language);
            usedEngine = 'server-ocr';
          }
        } else {
          result = await extractTextLocally(seg.path, language);
          usedEngine = 'server-ocr';
        }

        if (result && result.text) allSegmentTexts.push(result.text);
      }
    }

    const parsed = parseDocumentText(allSegmentTexts.join('\n\n'));
    res.json({
      ok: true,
      document: {
        engineUsed: usedEngine,
        notes: engineNotes,
        ...parsed
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Scan failed.' });
  } finally {
    cleanupTempFiles(tempToCleanup);
  }
});

app.post('/api/export-pdf', async (req, res) => {
  try {
    const { document: docData, includeAnswers = false } = req.body || {};
    if (!docData) return res.status(400).json({ error: 'Missing document payload.' });

    const pdfBuffer = await generateStudyPdf(docData, Boolean(includeAnswers));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${includeAnswers ? 'studybloom-notes.pdf' : 'studybloom-exam.pdf'}"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).json({ error: 'Could not generate PDF: ' + err.message });
  }
});

process.on('SIGINT', async () => {
  await closeBrowser();
  process.exit(0);
});

app.listen(PORT, () => {
  console.log(`StudyBloom Puppeteer Server running at http://localhost:${PORT}`);
});
