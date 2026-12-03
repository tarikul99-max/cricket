const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

async function prepareDocumentImages(inputPath, options = {}) {
  const {
    columns = 2,
    rotate = 0,
    enhance = true,
    outputDir = path.dirname(inputPath)
  } = options;

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const cleanedPath = path.join(outputDir, `${baseName}_clean.png`);

  let pipeline = sharp(inputPath).rotate();
  if (rotate && [90, 180, 270].includes(Number(rotate))) {
    pipeline = pipeline.rotate(Number(rotate));
  }

  const meta = await pipeline.metadata();
  const origWidth = meta.width || 1200;
  const targetWidth = origWidth < 2000 ? 2200 : Math.min(origWidth, 3200);
  pipeline = pipeline.resize({ width: targetWidth, withoutEnlargement: false });

  if (enhance) {
    pipeline = pipeline
      .normalize()
      .modulate({ brightness: 1.06, saturation: 0.9 })
      .linear(1.18, -14)
      .sharpen({ sigma: 1.25, m1: 1.2, m2: 2.5 });
  }

  await pipeline.png({ compressionLevel: 6 }).toFile(cleanedPath);

  const cleanMeta = await sharp(cleanedPath).metadata();
  const w = cleanMeta.width;
  const h = cleanMeta.height;

  if (Number(columns) !== 2) {
    return {
      cleanedPath,
      segments: [{ label: 'full', path: cleanedPath }]
    };
  }

  const leftWidth = Math.round(w * 0.52);
  const rightStart = Math.round(w * 0.48);
  const rightWidth = w - rightStart;

  const leftPath = path.join(outputDir, `${baseName}_col_left.png`);
  const rightPath = path.join(outputDir, `${baseName}_col_right.png`);

  await sharp(cleanedPath)
    .extract({ left: 0, top: 0, width: leftWidth, height: h })
    .png({ compressionLevel: 6 })
    .toFile(leftPath);

  await sharp(cleanedPath)
    .extract({ left: rightStart, top: 0, width: rightWidth, height: h })
    .png({ compressionLevel: 6 })
    .toFile(rightPath);

  return {
    cleanedPath,
    segments: [
      { label: 'left-column', path: leftPath },
      { label: 'right-column', path: rightPath }
    ]
  };
}

function cleanupTempFiles(filePaths = []) {
  for (const fp of filePaths) {
    if (fp && fs.existsSync(fp)) {
      try {
        fs.unlinkSync(fp);
      } catch (_) {}
    }
  }
}

module.exports = { prepareDocumentImages, cleanupTempFiles };
