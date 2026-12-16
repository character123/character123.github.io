(function () {
  const imgUpload = document.getElementById("img-upload");
  const canvasStage = document.getElementById("canvas-stage");
  const emptyPlaceholder = document.getElementById("empty-placeholder");
  const canvasWrapper = document.getElementById("canvas-wrapper");
  const mainCanvas = document.getElementById("main-canvas");
  const compareCanvas = document.getElementById("compare-canvas");
  const maskCanvas = document.getElementById("mask-canvas");
  const compareBadge = document.getElementById("compare-badge");

  const mainCtx = mainCanvas.getContext("2d", { willReadFrequently: true });
  const compareCtx = compareCanvas.getContext("2d");
  const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });

  const brushSizeSlider = document.getElementById("brush-size");
  const brushSizeVal = document.getElementById("brush-size-val");
  const patchSizeSlider = document.getElementById("patch-size");
  const patchSizeVal = document.getElementById("patch-size-val");

  const btnCompareOrig = document.getElementById("btn-compare-orig");
  const btnUndoMask = document.getElementById("btn-undo-mask");
  const btnClearMask = document.getElementById("btn-clear-mask");
  const btnRunInpaint = document.getElementById("btn-run-inpaint");
  const btnDownloadImg = document.getElementById("btn-download-img");
  const processingOverlay = document.getElementById("processing-overlay");
  const progressText = document.getElementById("progress-text");

  let isDrawing = false;
  let maskHistory = [];
  let hasImage = false;
  let hasProcessed = false;

  brushSizeSlider.addEventListener("input", () => {
    brushSizeVal.textContent = brushSizeSlider.value;
  });

  patchSizeSlider.addEventListener("input", () => {
    patchSizeVal.textContent = patchSizeSlider.value;
  });

  function loadImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }

        mainCanvas.width = w;
        mainCanvas.height = h;
        compareCanvas.width = w;
        compareCanvas.height = h;
        maskCanvas.width = w;
        maskCanvas.height = h;

        mainCtx.drawImage(img, 0, 0, w, h);
        // 保存原始图像副本用于按住对比
        compareCtx.drawImage(img, 0, 0, w, h);

        maskCtx.clearRect(0, 0, w, h);
        maskHistory = [];
        hasImage = true;
        hasProcessed = false;
        hideOriginalCompare();

        emptyPlaceholder.style.display = "none";
        canvasWrapper.style.display = "inline-block";
        updateButtons();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  imgUpload.addEventListener("change", (e) => {
    if (e.target.files[0]) loadImageFile(e.target.files[0]);
  });

  canvasStage.addEventListener("dragover", (e) => {
    e.preventDefault();
  });
  canvasStage.addEventListener("drop", (e) => {
    e.preventDefault();
    if (e.dataTransfer.files[0]) loadImageFile(e.dataTransfer.files[0]);
  });

  // ==================== 原图对比预览（按住对比） ====================
  function showOriginalCompare() {
    if (!hasProcessed) return;
    compareCanvas.style.display = "block";
    compareBadge.style.display = "block";
    btnCompareOrig.classList.add("comparing");
  }

  function hideOriginalCompare() {
    compareCanvas.style.display = "none";
    compareBadge.style.display = "none";
    btnCompareOrig.classList.remove("comparing");
  }

  btnCompareOrig.addEventListener("mousedown", showOriginalCompare);
  btnCompareOrig.addEventListener("touchstart", (e) => {
    e.preventDefault();
    showOriginalCompare();
  });
  window.addEventListener("mouseup", hideOriginalCompare);
  window.addEventListener("touchend", hideOriginalCompare);
  btnCompareOrig.addEventListener("mouseleave", hideOriginalCompare);

  function getCanvasPos(e) {
    const rect = maskCanvas.getBoundingClientRect();
    const scaleX = maskCanvas.width / rect.width;
    const scaleY = maskCanvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  function startDraw(e) {
    if (!hasImage) return;
    isDrawing = true;
    maskHistory.push(maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height));
    if (maskHistory.length > 15) maskHistory.shift();

    const pos = getCanvasPos(e);
    maskCtx.lineCap = "round";
    maskCtx.lineJoin = "round";
    maskCtx.strokeStyle = "rgba(239, 68, 68, 0.65)";
    maskCtx.fillStyle = "rgba(239, 68, 68, 0.65)";
    maskCtx.lineWidth = Number(brushSizeSlider.value);

    maskCtx.beginPath();
    maskCtx.arc(pos.x, pos.y, maskCtx.lineWidth / 2, 0, Math.PI * 2);
    maskCtx.fill();

    maskCtx.beginPath();
    maskCtx.moveTo(pos.x, pos.y);
    updateButtons();
  }

  function drawMove(e) {
    if (!isDrawing) return;
    const pos = getCanvasPos(e);
    maskCtx.lineTo(pos.x, pos.y);
    maskCtx.stroke();
  }

  function endDraw() {
    isDrawing = false;
  }

  maskCanvas.addEventListener("mousedown", startDraw);
  maskCanvas.addEventListener("mousemove", drawMove);
  window.addEventListener("mouseup", endDraw);

  btnUndoMask.addEventListener("click", () => {
    if (maskHistory.length > 0) {
      const prev = maskHistory.pop();
      maskCtx.putImageData(prev, 0, 0);
      updateButtons();
    }
  });

  btnClearMask.addEventListener("click", () => {
    maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    maskHistory = [];
    updateButtons();
  });

  function updateButtons() {
    btnDownloadImg.disabled = !hasImage;
    btnClearMask.disabled = !hasImage;
    btnRunInpaint.disabled = !hasImage;
    btnUndoMask.disabled = maskHistory.length === 0;
    btnCompareOrig.disabled = !hasProcessed;
  }

  // ==================== Exemplar-based 样本块纹理合成修补 ====================
  btnRunInpaint.addEventListener("click", () => {
    if (!hasImage) return;

    const w = mainCanvas.width;
    const h = mainCanvas.height;
    const maskData = maskCtx.getImageData(0, 0, w, h).data;

    const mask = new Uint8Array(w * h);
    let minX = w, minY = h, maxX = 0, maxY = 0;
    let totalHolePixels = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (maskData[idx * 4 + 3] > 20) {
          mask[idx] = 1;
          totalHolePixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (totalHolePixels === 0) {
      alert("请先用画笔在水印区域涂抹红色遮罩！");
      return;
    }

    processingOverlay.style.display = "flex";
    progressText.textContent = "正在分析周边纹理并进行样本块匹配...";

    setTimeout(() => {
      try {
        exemplarInpaint(w, h, mask, minX, minY, maxX, maxY, Number(patchSizeSlider.value));
        maskCtx.clearRect(0, 0, w, h);
        maskHistory = [];
        hasProcessed = true;
        updateButtons();
      } finally {
        processingOverlay.style.display = "none";
      }
    }, 50);
  });

  function exemplarInpaint(w, h, mask, minX, minY, maxX, maxY, halfPatch) {
    const imgData = mainCtx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const originalValid = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      originalValid[i] = mask[i] === 0 ? 1 : 0;
    }

    const searchMargin = 45;
    const sMinX = Math.max(halfPatch, minX - searchMargin);
    const sMaxX = Math.min(w - 1 - halfPatch, maxX + searchMargin);
    const sMinY = Math.max(halfPatch, minY - searchMargin);
    const sMaxY = Math.min(h - 1 - halfPatch, maxY + searchMargin);

    const candidates = [];
    const step = 2;
    for (let sy = sMinY; sy <= sMaxY; sy += step) {
      for (let sx = sMinX; sx <= sMaxX; sx += step) {
        let validPatch = true;
        for (let dy = -halfPatch; dy <= halfPatch; dy++) {
          for (let dx = -halfPatch; dx <= halfPatch; dx++) {
            if (!originalValid[(sy + dy) * w + (sx + dx)]) {
              validPatch = false;
              break;
            }
          }
          if (!validPatch) break;
        }
        if (validPatch) {
          candidates.push({ x: sx, y: sy });
        }
      }
    }

    const dirs = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-1, -1], [1, -1], [-1, 1], [1, 1]
    ];

    let hasRemaining = true;
    let safetyIter = 0;
    const maxIter = 500;

    while (hasRemaining && safetyIter < maxIter) {
      safetyIter++;
      hasRemaining = false;
      const boundary = [];

      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = y * w + x;
          if (mask[idx] === 1) {
            hasRemaining = true;
            let knownNeighbors = 0;
            for (const [dx, dy] of dirs) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx] === 0) {
                knownNeighbors++;
              }
            }
            if (knownNeighbors > 0) {
              boundary.push({ x, y, score: knownNeighbors });
            }
          }
        }
      }

      if (boundary.length === 0) break;
      boundary.sort((a, b) => b.score - a.score);

      for (const pt of boundary) {
        const { x, y } = pt;
        if (mask[y * w + x] === 0) continue;

        if (candidates.length === 0) {
          let r = 0, g = 0, b = 0, cnt = 0;
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx] === 0) {
                const pIdx = (ny * w + nx) * 4;
                r += data[pIdx];
                g += data[pIdx + 1];
                b += data[pIdx + 2];
                cnt++;
              }
            }
          }
          if (cnt > 0) {
            const tIdx = (y * w + x) * 4;
            data[tIdx] = r / cnt;
            data[tIdx + 1] = g / cnt;
            data[tIdx + 2] = b / cnt;
            mask[y * w + x] = 0;
          }
          continue;
        }

        let bestSSD = Infinity;
        let bestCand = candidates[0];

        for (let c = 0; c < candidates.length; c++) {
          const cand = candidates[c];
          let ssd = 0;
          let count = 0;

          for (let dy = -halfPatch; dy <= halfPatch; dy++) {
            const ty = y + dy;
            if (ty < 0 || ty >= h) continue;
            const sy = cand.y + dy;

            for (let dx = -halfPatch; dx <= halfPatch; dx++) {
              const tx = x + dx;
              if (tx < 0 || tx >= w) continue;

              const tMaskIdx = ty * w + tx;
              if (mask[tMaskIdx] === 0) {
                const sx = cand.x + dx;
                const tPix = tMaskIdx * 4;
                const sPix = (sy * w + sx) * 4;

                const dr = data[tPix] - data[sPix];
                const dg = data[tPix + 1] - data[sPix + 1];
                const db = data[tPix + 2] - data[sPix + 2];
                ssd += dr * dr + dg * dg + db * db;
                count++;
              }
            }
            if (count > 0 && ssd / count >= bestSSD) break;
          }

          const avgSSD = count > 0 ? ssd / count : Infinity;
          if (avgSSD < bestSSD) {
            bestSSD = avgSSD;
            bestCand = cand;
          }
        }

        const fillRadius = Math.max(1, Math.floor(halfPatch / 2));
        for (let dy = -fillRadius; dy <= fillRadius; dy++) {
          const ty = y + dy;
          const sy = bestCand.y + dy;
          if (ty < 0 || ty >= h || sy < 0 || sy >= h) continue;

          for (let dx = -fillRadius; dx <= fillRadius; dx++) {
            const tx = x + dx;
            const sx = bestCand.x + dx;
            if (tx < 0 || tx >= w || sx < 0 || sx >= w) continue;

            const tIdx = ty * w + tx;
            if (mask[tIdx] === 1) {
              const tPix = tIdx * 4;
              const sPix = (sy * w + sx) * 4;
              data[tPix] = data[sPix];
              data[tPix + 1] = data[sPix + 1];
              data[tPix + 2] = data[sPix + 2];
              data[tPix + 3] = 255;
              mask[tIdx] = 0;
            }
          }
        }
      }
    }

    mainCtx.putImageData(imgData, 0, 0);
  }

  btnDownloadImg.addEventListener("click", () => {
    if (!hasImage) return;
    const link = document.createElement("a");
    link.download = "clean_image.png";
    link.href = mainCanvas.toDataURL("image/png");
    link.click();
  });
})();
