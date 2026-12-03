(function initScanner() {
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  const pageQueueWrap = document.getElementById('pageQueueWrap');
  const pageQueue = document.getElementById('pageQueue');
  const queueCount = document.getElementById('queueCount');
  const clearQueueBtn = document.getElementById('clearQueueBtn');
  const previewStage = document.getElementById('previewStage');
  const previewCanvas = document.getElementById('previewCanvas');
  const ctx = previewCanvas.getContext('2d');

  const rotateLeftBtn = document.getElementById('rotateLeftBtn');
  const rotateRightBtn = document.getElementById('rotateRightBtn');
  const toggleCropBtn = document.getElementById('toggleCropBtn');
  const applyCropBtn = document.getElementById('applyCropBtn');
  const resetPreviewBtn = document.getElementById('resetPreviewBtn');
  const startScanBtn = document.getElementById('startScanBtn');
  const scanProgress = document.getElementById('scanProgress');
  const scanStepTitle = document.getElementById('scanStepTitle');
  const scanStepDetail = document.getElementById('scanStepDetail');
  const scanNotice = document.getElementById('scanNotice');

  const engineSelect = document.getElementById('engineSelect');
  const backendUrlInput = document.getElementById('backendUrlInput');
  const testBackendBtn = document.getElementById('testBackendBtn');
  const backendStatusBadge = document.getElementById('backendStatusBadge');

  const openCameraBtn = document.getElementById('openCameraBtn');
  const cameraModal = document.getElementById('cameraModal');
  const cameraVideo = document.getElementById('cameraVideo');
  const capturePhotoBtn = document.getElementById('capturePhotoBtn');
  const closeCameraBtn = document.getElementById('closeCameraBtn');

  let pages = [];
  let activeIdx = -1;
  let cropMode = false;
  let corners = [];
  let dragCornerIdx = -1;
  let currentImg = null;
  let cameraStream = null;

  // Initialize Puppeteer Server URL field
  backendUrlInput.value = window.StudyBloom.backendUrl || '';

  async function checkBackendHealth(silent = true) {
    const base = (backendUrlInput.value || '').trim().replace(/\/+$/, '');
    window.StudyBloom.backendUrl = base;
    if (base) localStorage.setItem('sb_backend_url', base);
    else localStorage.removeItem('sb_backend_url');

    if (!base) {
      window.StudyBloom.backendConnected = false;
      backendStatusBadge.textContent = 'Browser Mode (GitHub Pages)';
      backendStatusBadge.className = 'status-pill status-browser';
      return false;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2800);
      const res = await fetch(`${base}/api/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        window.StudyBloom.backendConnected = true;
        backendStatusBadge.textContent = 'Puppeteer Server Connected';
        backendStatusBadge.className = 'status-pill status-online';
        if (!silent) window.StudyBloom.showToast('Puppeteer Scanner Server connected!');
        return true;
      }
    } catch (_) {}

    window.StudyBloom.backendConnected = false;
    backendStatusBadge.textContent = 'Server Offline (Using Browser OCR)';
    backendStatusBadge.className = 'status-pill status-browser';
    if (!silent) window.StudyBloom.showToast('Puppeteer server unreachable — Browser OCR will run automatically.');
    return false;
  }

  testBackendBtn.addEventListener('click', () => checkBackendHealth(false));
  checkBackendHealth(true).then((online) => {
    if (!online && window.location.hostname.includes('github.io')) {
      engineSelect.value = 'browser';
    }
  });

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (incoming.length === 0) return;

    for (const file of incoming) {
      pages.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        file,
        workingBlob: file,
        rotation: 0
      });
    }

    if (activeIdx === -1) activeIdx = 0;
    renderQueue();
    loadActivePreview();
  }

  function renderQueue() {
    startScanBtn.disabled = pages.length === 0;
    if (pages.length === 0) {
      pageQueueWrap.classList.add('hidden');
      previewStage.classList.add('hidden');
      return;
    }

    pageQueueWrap.classList.remove('hidden');
    previewStage.classList.remove('hidden');
    queueCount.textContent = `${pages.length} Page${pages.length > 1 ? 's' : ''} Selected`;

    pageQueue.innerHTML = pages
      .map(
        (p, idx) => `
      <div class="queue-thumb ${idx === activeIdx ? 'active' : ''}" data-idx="${idx}">
        <img src="${URL.createObjectURL(p.workingBlob)}" alt="Page ${idx + 1}" />
        <button class="queue-remove" data-rm="${idx}" title="Remove">×</button>
      </div>`
      )
      .join('');

    pageQueue.querySelectorAll('.queue-thumb').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.dataset.rm !== undefined) return;
        activeIdx = Number(el.dataset.idx);
        cropMode = false;
        applyCropBtn.classList.add('hidden');
        renderQueue();
        loadActivePreview();
      });
    });

    pageQueue.querySelectorAll('.queue-remove').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const rmIdx = Number(btn.dataset.rm);
        pages.splice(rmIdx, 1);
        activeIdx = pages.length > 0 ? Math.min(activeIdx, pages.length - 1) : -1;
        renderQueue();
        if (activeIdx >= 0) loadActivePreview();
      });
    });
  }

  function loadActivePreview() {
    const item = pages[activeIdx];
    if (!item) return;
    const img = new Image();
    img.onload = () => {
      currentImg = img;
      drawCanvas();
    };
    img.src = URL.createObjectURL(item.workingBlob);
  }

  function drawCanvas() {
    if (!currentImg) return;
    const item = pages[activeIdx];
    const angle = (item.rotation || 0) * (Math.PI / 180);
    const swap = item.rotation % 180 !== 0;

    const maxW = 760;
    const rawW = swap ? currentImg.height : currentImg.width;
    const rawH = swap ? currentImg.width : currentImg.height;
    const scale = Math.min(1, maxW / rawW);

    previewCanvas.width = Math.round(rawW * scale);
    previewCanvas.height = Math.round(rawH * scale);

    ctx.save();
    ctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    ctx.translate(previewCanvas.width / 2, previewCanvas.height / 2);
    ctx.rotate(angle);
    ctx.drawImage(
      currentImg,
      (-currentImg.width * scale) / 2,
      (-currentImg.height * scale) / 2,
      currentImg.width * scale,
      currentImg.height * scale
    );
    ctx.restore();

    if (cropMode) {
      if (corners.length !== 4) {
        const pad = 28;
        corners = [
          { x: pad, y: pad },
          { x: previewCanvas.width - pad, y: pad },
          { x: previewCanvas.width - pad, y: previewCanvas.height - pad },
          { x: pad, y: previewCanvas.height - pad }
        ];
      }

      ctx.save();
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.stroke();

      corners.forEach((pt) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6d28d9';
        ctx.lineWidth = 3;
        ctx.stroke();
      });
      ctx.restore();
    }
  }

  function solveHomography(src, dst) {
    const A = [];
    const b = [];
    for (let i = 0; i < 4; i++) {
      const { x, y } = src[i];
      const { x: u, y: v } = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
      b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
      b.push(v);
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      }
      [A[i], A[maxRow]] = [A[maxRow], A[i]];
      [b[i], b[maxRow]] = [b[maxRow], b[i]];
      const pivot = A[i][i] || 1e-12;
      for (let j = i; j < n; j++) A[i][j] /= pivot;
      b[i] /= pivot;
      for (let k = 0; k < n; k++) {
        if (k === i) continue;
        const factor = A[k][i];
        for (let j = i; j < n; j++) A[k][j] -= factor * A[i][j];
        b[k] -= factor * b[i];
      }
    }
    return [...b, 1];
  }

  async function applyPerspectiveFlatten() {
    if (!currentImg || corners.length !== 4) return;
    const item = pages[activeIdx];
    const swap = item.rotation % 180 !== 0;
    const fullW = swap ? currentImg.height : currentImg.width;
    const fullH = swap ? currentImg.width : currentImg.height;

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = fullW;
    srcCanvas.height = fullH;
    const sctx = srcCanvas.getContext('2d');
    sctx.translate(fullW / 2, fullH / 2);
    sctx.rotate((item.rotation * Math.PI) / 180);
    sctx.drawImage(currentImg, -currentImg.width / 2, -currentImg.height / 2);

    const scaleX = fullW / previewCanvas.width;
    const scaleY = fullH / previewCanvas.height;
    const srcPts = corners.map((c) => ({ x: c.x * scaleX, y: c.y * scaleY }));

    const topW = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
    const botW = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
    const leftH = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
    const rightH = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);

    const outW = Math.min(2000, Math.max(400, Math.round(Math.max(topW, botW))));
    const outH = Math.min(2600, Math.max(400, Math.round(Math.max(leftH, rightH))));

    const dstPts = [
      { x: 0, y: 0 },
      { x: outW, y: 0 },
      { x: outW, y: outH },
      { x: 0, y: outH }
    ];

    const H = solveHomography(dstPts, srcPts);
    const srcData = sctx.getImageData(0, 0, fullW, fullH);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext('2d');
    const outImg = octx.createImageData(outW, outH);

    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const denom = H[6] * x + H[7] * y + H[8];
        const sx = Math.round((H[0] * x + H[1] * y + H[2]) / denom);
        const sy = Math.round((H[3] * x + H[4] * y + H[5]) / denom);
        if (sx >= 0 && sx < fullW && sy >= 0 && sy < fullH) {
          const si = (sy * fullW + sx) * 4;
          const di = (y * outW + x) * 4;
          outImg.data[di] = srcData.data[si];
          outImg.data[di + 1] = srcData.data[si + 1];
          outImg.data[di + 2] = srcData.data[si + 2];
          outImg.data[di + 3] = 255;
        }
      }
    }
    octx.putImageData(outImg, 0, 0);

    const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, 'image/jpeg', 0.94));
    item.workingBlob = blob;
    item.rotation = 0;
    cropMode = false;
    corners = [];
    applyCropBtn.classList.add('hidden');
    renderQueue();
    loadActivePreview();
    window.StudyBloom.showToast('Page perspective flattened!');
  }

  function getCanvasPointer(e) {
    const rect = previewCanvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * previewCanvas.width,
      y: ((clientY - rect.top) / rect.height) * previewCanvas.height
    };
  }

  previewCanvas.addEventListener('mousedown', (e) => {
    if (!cropMode) return;
    const pt = getCanvasPointer(e);
    dragCornerIdx = corners.findIndex((c) => Math.hypot(c.x - pt.x, c.y - pt.y) < 22);
  });

  window.addEventListener('mousemove', (e) => {
    if (dragCornerIdx === -1) return;
    const pt = getCanvasPointer(e);
    corners[dragCornerIdx] = {
      x: Math.max(0, Math.min(previewCanvas.width, pt.x)),
      y: Math.max(0, Math.min(previewCanvas.height, pt.y))
    };
    drawCanvas();
  });

  window.addEventListener('mouseup', () => {
    dragCornerIdx = -1;
  });

  // Upload handlers
  dropZone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    addFiles(e.target.files);
    fileInput.value = '';
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    addFiles(e.dataTransfer.files);
  });

  clearQueueBtn.addEventListener('click', () => {
    pages = [];
    activeIdx = -1;
    cropMode = false;
    renderQueue();
  });

  rotateLeftBtn.addEventListener('click', () => {
    if (activeIdx < 0) return;
    pages[activeIdx].rotation = (pages[activeIdx].rotation + 270) % 360;
    corners = [];
    drawCanvas();
  });

  rotateRightBtn.addEventListener('click', () => {
    if (activeIdx < 0) return;
    pages[activeIdx].rotation = (pages[activeIdx].rotation + 90) % 360;
    corners = [];
    drawCanvas();
  });

  toggleCropBtn.addEventListener('click', () => {
    cropMode = !cropMode;
    corners = [];
    applyCropBtn.classList.toggle('hidden', !cropMode);
    drawCanvas();
  });

  applyCropBtn.addEventListener('click', applyPerspectiveFlatten);

  resetPreviewBtn.addEventListener('click', () => {
    if (activeIdx < 0) return;
    pages[activeIdx].workingBlob = pages[activeIdx].file;
    pages[activeIdx].rotation = 0;
    cropMode = false;
    corners = [];
    applyCropBtn.classList.add('hidden');
    renderQueue();
    loadActivePreview();
  });

  // Live Camera Modal
  openCameraBtn.addEventListener('click', async () => {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 } }
      });
      cameraVideo.srcObject = cameraStream;
      cameraModal.classList.remove('hidden');
    } catch (_) {
      window.StudyBloom.showToast('Camera permission unavailable on this device.');
    }
  });

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    cameraModal.classList.add('hidden');
  }

  closeCameraBtn.addEventListener('click', stopCamera);

  capturePhotoBtn.addEventListener('click', async () => {
    const capCanvas = document.createElement('canvas');
    capCanvas.width = cameraVideo.videoWidth;
    capCanvas.height = cameraVideo.videoHeight;
    capCanvas.getContext('2d').drawImage(cameraVideo, 0, 0);
    const blob = await new Promise((resolve) => capCanvas.toBlob(resolve, 'image/jpeg', 0.94));
    const file = new File([blob], `camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
    addFiles([file]);
    stopCamera();
  });

  // Helpers for compact cloud reference thumbnail & browser-side 2-column OCR
  function loadBlobAsImage(blob) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(blob);
    });
  }

  async function buildCompactThumbnail(blob, rotation = 0) {
    const img = await loadBlobAsImage(blob);
    const swap = rotation % 180 !== 0;
    const rawW = swap ? img.height : img.width;
    const rawH = swap ? img.width : img.height;
    const scale = Math.min(1, 640 / rawW);

    const c = document.createElement('canvas');
    c.width = Math.round(rawW * scale);
    c.height = Math.round(rawH * scale);
    const cctx = c.getContext('2d');
    cctx.translate(c.width / 2, c.height / 2);
    cctx.rotate((rotation * Math.PI) / 180);
    cctx.drawImage(img, (-img.width * scale) / 2, (-img.height * scale) / 2, img.width * scale, img.height * scale);
    return c.toDataURL('image/jpeg', 0.65);
  }

  function enhanceCanvasForOcr(canvas) {
    const cctx = canvas.getContext('2d');
    const imgData = cctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;

    // Grayscale + contrast stretch to clear phone-photo shadows
    let minL = 255;
    let maxL = 0;
    const luma = new Uint8Array(canvas.width * canvas.height);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      luma[p] = l;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }

    const range = Math.max(20, maxL - minL);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      let norm = ((luma[p] - minL) / range) * 255;
      // Gentle S-curve contrast boost while keeping Bengali conjunct strokes smooth
      norm = norm < 135 ? norm * 0.78 : Math.min(255, norm * 1.15);
      const val = Math.max(0, Math.min(255, Math.round(norm)));
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
    }
    cctx.putImageData(imgData, 0, 0);
  }

  async function scanInBrowser(columns, language, enhance) {
    if (typeof Tesseract === 'undefined') {
      throw new Error('Optical reader library failed to load. Check your internet connection.');
    }

    const langMap = {
      'ben+eng': 'ben+eng',
      ben: 'ben',
      eng: 'eng',
      hin: 'hin+eng',
      ara: 'ara+eng'
    };
    const tessLang = langMap[language] || 'ben+eng';
    const allTexts = [];

    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const item = pages[pIdx];
      const img = await loadBlobAsImage(item.workingBlob);
      const swap = (item.rotation || 0) % 180 !== 0;
      const rawW = swap ? img.height : img.width;
      const rawH = swap ? img.width : img.height;

      // Upscale smaller images so dense Bengali characters remain crisp
      const targetW = rawW < 1800 ? 2000 : Math.min(rawW, 2600);
      const scale = targetW / rawW;

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = Math.round(rawW * scale);
      fullCanvas.height = Math.round(rawH * scale);
      const fctx = fullCanvas.getContext('2d');
      fctx.translate(fullCanvas.width / 2, fullCanvas.height / 2);
      fctx.rotate(((item.rotation || 0) * Math.PI) / 180);
      fctx.drawImage(img, (-img.width * scale) / 2, (-img.height * scale) / 2, img.width * scale, img.height * scale);

      if (enhance) {
        enhanceCanvasForOcr(fullCanvas);
      }

      const segments = [];
      if (Number(columns) === 2) {
        const leftW = Math.round(fullCanvas.width * 0.52);
        const rightStart = Math.round(fullCanvas.width * 0.48);
        const rightW = fullCanvas.width - rightStart;

        const leftC = document.createElement('canvas');
        leftC.width = leftW;
        leftC.height = fullCanvas.height;
        leftC.getContext('2d').drawImage(fullCanvas, 0, 0, leftW, fullCanvas.height, 0, 0, leftW, fullCanvas.height);

        const rightC = document.createElement('canvas');
        rightC.width = rightW;
        rightC.height = fullCanvas.height;
        rightC.getContext('2d').drawImage(fullCanvas, rightStart, 0, rightW, fullCanvas.height, 0, 0, rightW, fullCanvas.height);

        segments.push({ label: `Page ${pIdx + 1} — Left Column`, canvas: leftC });
        segments.push({ label: `Page ${pIdx + 1} — Right Column`, canvas: rightC });
      } else {
        segments.push({ label: `Page ${pIdx + 1}`, canvas: fullCanvas });
      }

      for (const seg of segments) {
        scanStepTitle.textContent = `Scanning ${seg.label}...`;
        const { data } = await Tesseract.recognize(seg.canvas, tessLang, {
          logger: (m) => {
            if (m.status === 'recognizing text') {
              scanStepDetail.textContent = `Reading characters: ${Math.round((m.progress || 0) * 100)}%`;
            } else if (m.status) {
              scanStepDetail.textContent = m.status;
            }
          }
        });
        if (data && data.text) {
          allTexts.push(data.text.trim());
        }
      }
    }

    const parsed = window.StudyBloomParser.parseDocumentText(allTexts.join('\n\n'));
    return {
      ...parsed,
      engineUsed: 'browser-ocr'
    };
  }

  async function scanWithPuppeteerServer(columns, language, enhance) {
    const base = window.StudyBloom.backendUrl;
    if (!base) throw new Error('Puppeteer Server URL is not configured.');

    const formData = new FormData();
    pages.forEach((p, idx) => {
      formData.append('pages', p.workingBlob, `page_${idx + 1}.jpg`);
    });
    formData.append('engine', 'lens');
    formData.append('columns', columns);
    formData.append('language', language);
    formData.append('enhance', String(enhance));
    formData.append('rotate', String(pages[0].rotation || 0));

    const res = await fetch(`${base}/api/scan`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server scan failed.');
    return data.document;
  }

  startScanBtn.addEventListener('click', async () => {
    if (pages.length === 0) return;

    startScanBtn.disabled = true;
    scanProgress.classList.remove('hidden');
    scanNotice.classList.add('hidden');

    const selectedEngine = engineSelect.value;
    const columns = document.getElementById('layoutSelect').value;
    const language = document.getElementById('languageSelect').value;
    const enhance = document.getElementById('enhanceToggle').checked;

    try {
      let resultDoc = null;
      let fallbackNote = '';

      if (selectedEngine === 'lens') {
        const online = await checkBackendHealth(true);
        if (online) {
          scanStepTitle.textContent = 'Running Puppeteer Google Lens Scanner...';
          scanStepDetail.textContent = 'Enhancing photo, splitting columns, and extracting text';
          resultDoc = await scanWithPuppeteerServer(columns, language, enhance);
        } else {
          fallbackNote = 'Puppeteer server was offline, so StudyBloom scanned directly in your browser.';
          resultDoc = await scanInBrowser(columns, language, enhance);
        }
      } else {
        resultDoc = await scanInBrowser(columns, language, enhance);
      }

      const thumbDataUrl = await buildCompactThumbnail(pages[0].workingBlob, pages[0].rotation || 0);
      const fullRecord = {
        id: window.StudyBloom.generateId(),
        createdAt: new Date().toISOString(),
        pageCount: pages.length,
        imageUrl: thumbDataUrl,
        bestScore: null,
        ...resultDoc
      };

      const saved = await window.StudyBloom.saveDocumentToCloud(fullRecord);

      if (fallbackNote || (resultDoc.notes && resultDoc.notes.length > 0)) {
        scanNotice.textContent = fallbackNote || resultDoc.notes[0];
        scanNotice.classList.remove('hidden');
      }

      window.StudyBloom.openDocument(saved, 'reader');
      window.StudyBloom.showToast(`Scanned ${saved.mcqs ? saved.mcqs.length : 0} MCQs successfully!`);
    } catch (err) {
      scanNotice.textContent = err.message;
      scanNotice.classList.remove('hidden');
      window.StudyBloom.showToast(err.message);
    } finally {
      startScanBtn.disabled = false;
      scanProgress.classList.add('hidden');
    }
  });
})();
