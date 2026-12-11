// Main application controller for SVG Sticker & Meme Studio

(function () {
  const STORAGE_AVATARS_KEY = 'svg_meme_avatars_v1';

  const PRESETS = window.MEME_PRESETS;
  const Builder = window.SvgMemeBuilder;
  const Exporter = window.MemeExporter;

  let state = { ...PRESETS.defaultState };
  let activePresetId = 'classic-ref';
  let activePhraseCategory = 0;
  let currentSvgOutput = { svg: '', width: 0, height: 0 };

  // Avatar slots: slot 0 is always the built-in avatar from Downloads
  let avatarList = [
    {
      id: 'default',
      label: '默认头像',
      dataUri: window.DEFAULT_AVATAR_DATA_URI,
      ratio: 1,
      builtin: true,
    },
  ];
  let activeAvatarId = 'default';

  // DOM references
  const el = {
    modeBtns: document.querySelectorAll('.mode-btn'),
    singleWorkspace: document.getElementById('singleWorkspace'),
    batchWorkspace: document.getElementById('batchWorkspace'),
    toggleRefBtn: document.getElementById('toggleRefBtn'),
    closeRefBtn: document.getElementById('closeRefBtn'),
    refBanner: document.getElementById('refBanner'),
    refAvatarImg: document.getElementById('refAvatarImg'),

    stageBtns: document.querySelectorAll('.stage-btn'),
    previewStage: document.getElementById('previewStage'),
    svgMount: document.getElementById('svgMount'),
    svgMetrics: document.getElementById('svgMetrics'),
    svgCodePreview: document.getElementById('svgCodePreview'),

    exportScale: document.getElementById('exportScale'),
    copyPngBtn: document.getElementById('copyPngBtn'),
    downloadPngBtn: document.getElementById('downloadPngBtn'),
    downloadSvgBtn: document.getElementById('downloadSvgBtn'),
    copySvgBtn: document.getElementById('copySvgBtn'),

    presetGrid: document.getElementById('presetGrid'),
    resetBtn: document.getElementById('resetBtn'),
    mainTextInput: document.getElementById('mainTextInput'),
    subTextField: document.getElementById('subTextField'),
    subTextInput: document.getElementById('subTextInput'),
    phraseCategoryTabs: document.getElementById('phraseCategoryTabs'),
    phraseChips: document.getElementById('phraseChips'),

    avatarSlots: document.getElementById('avatarSlots'),
    avatarUploadInput: document.getElementById('avatarUploadInput'),
    avatarShape: document.getElementById('avatarShape'),
    avatarBorder: document.getElementById('avatarBorder'),
    avatarSize: document.getElementById('avatarSize'),
    avatarSizeVal: document.getElementById('avatarSizeVal'),
    avatarZoom: document.getElementById('avatarZoom'),
    avatarZoomVal: document.getElementById('avatarZoomVal'),
    avatarOffsetX: document.getElementById('avatarOffsetX'),
    avatarOffsetXVal: document.getElementById('avatarOffsetXVal'),
    avatarOffsetY: document.getElementById('avatarOffsetY'),
    avatarOffsetYVal: document.getElementById('avatarOffsetYVal'),
    resetAvatarCropBtn: document.getElementById('resetAvatarCropBtn'),

    layoutSelect: document.getElementById('layoutSelect'),
    canvasMode: document.getElementById('canvasMode'),
    bgSwatches: document.getElementById('bgSwatches'),
    customBgColor: document.getElementById('customBgColor'),
    bubbleSwatches: document.getElementById('bubbleSwatches'),
    customBubbleColor: document.getElementById('customBubbleColor'),
    customTextColor: document.getElementById('customTextColor'),
    fontFamily: document.getElementById('fontFamily'),
    fontSize: document.getElementById('fontSize'),
    fontSizeVal: document.getElementById('fontSizeVal'),
    fontWeight: document.getElementById('fontWeight'),
    bubbleRadius: document.getElementById('bubbleRadius'),
    bubbleRadiusVal: document.getElementById('bubbleRadiusVal'),
    bubblePadX: document.getElementById('bubblePadX'),
    bubblePadXVal: document.getElementById('bubblePadXVal'),
    bubbleScaleX: document.getElementById('bubbleScaleX'),
    bubbleScaleXVal: document.getElementById('bubbleScaleXVal'),
    bubbleTail: document.getElementById('bubbleTail'),
    bubbleShadow: document.getElementById('bubbleShadow'),
    ornamentRow: document.getElementById('ornamentRow'),

    batchLinesInput: document.getElementById('batchLinesInput'),
    batchGrid: document.getElementById('batchGrid'),
    batchZipSvgBtn: document.getElementById('batchZipSvgBtn'),
    batchZipPngBtn: document.getElementById('batchZipPngBtn'),

    toast: document.getElementById('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400);
  }

  function getActiveAvatar() {
    return avatarList.find((a) => a.id === activeAvatarId) || avatarList[0];
  }

  function loadSavedAvatars() {
    try {
      const raw = localStorage.getItem(STORAGE_AVATARS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.dataUri && item.id) {
            avatarList.push({ ...item, builtin: false });
          }
        }
      }
    } catch (_) {
      // ignore storage errors
    }
  }

  function persistCustomAvatars() {
    try {
      const custom = avatarList.filter((a) => !a.builtin).slice(-5);
      localStorage.setItem(STORAGE_AVATARS_KEY, JSON.stringify(custom));
    } catch (_) {
      // localStorage quota exceeded — ignore gracefully
    }
  }

  // Compress/normalize uploaded image to max 512px Data URI for fast self-contained SVGs
  function readImageFileAsAvatar(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('请选择有效的图片文件'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxEdge = 512;
          let targetW = img.naturalWidth || 512;
          let targetH = img.naturalHeight || 512;
          const ratio = targetW / targetH || 1;
          if (targetW > maxEdge || targetH > maxEdge) {
            if (targetW >= targetH) {
              targetW = maxEdge;
              targetH = Math.round(maxEdge / ratio);
            } else {
              targetH = maxEdge;
              targetW = Math.round(maxEdge * ratio);
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const dataUri = canvas.toDataURL(mime, 0.92);
          resolve({ dataUri, ratio });
        };
        img.onerror = () => reject(new Error('无法解析该图片'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.readAsDataURL(file);
    });
  }

  async function addCustomAvatarFile(file) {
    try {
      const { dataUri, ratio } = await readImageFileAsAvatar(file);
      const id = 'av_' + Date.now();
      avatarList.push({
        id,
        label: file.name || '自定义头像',
        dataUri,
        ratio,
        builtin: false,
      });
      if (avatarList.length > 7) {
        // keep builtin + latest 6
        avatarList = [avatarList[0], ...avatarList.slice(-6)];
      }
      activeAvatarId = id;
      state.avatarZoom = 1;
      state.avatarOffsetX = 0;
      state.avatarOffsetY = 0;
      persistCustomAvatars();
      syncControlsFromState();
      renderAvatarSlots();
      renderAll();
      showToast('已更换为新头像');
    } catch (err) {
      showToast(err.message || '头像导入失败');
    }
  }

  function renderAvatarSlots() {
    el.avatarSlots.innerHTML = '';
    avatarList.forEach((av) => {
      const btn = document.createElement('div');
      btn.className = 'avatar-slot' + (av.id === activeAvatarId ? ' active' : '');
      btn.title = av.label;

      const img = document.createElement('img');
      img.src = av.dataUri;
      img.alt = av.label;
      btn.appendChild(img);

      btn.addEventListener('click', () => {
        activeAvatarId = av.id;
        renderAvatarSlots();
        renderAll();
      });

      if (!av.builtin) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'avatar-remove';
        rm.textContent = '×';
        rm.title = '移除该头像';
        rm.addEventListener('click', (e) => {
          e.stopPropagation();
          avatarList = avatarList.filter((item) => item.id !== av.id);
          if (activeAvatarId === av.id) activeAvatarId = 'default';
          persistCustomAvatars();
          renderAvatarSlots();
          renderAll();
        });
        btn.appendChild(rm);
      }

      el.avatarSlots.appendChild(btn);
    });
  }

  function renderPresets() {
    el.presetGrid.innerHTML = '';
    PRESETS.stylePresets.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-card' + (p.id === activePresetId ? ' active' : '');
      btn.innerHTML = `<span class="preset-name">${p.name}</span><span class="preset-desc">${p.desc}</span>`;
      btn.addEventListener('click', () => {
        activePresetId = p.id;
        state = { ...state, ...p.patch };
        syncControlsFromState();
        renderPresets();
        renderAll();
      });
      el.presetGrid.appendChild(btn);
    });
  }

  function renderPhraseLibrary() {
    el.phraseCategoryTabs.innerHTML = '';
    PRESETS.phraseCategories.forEach((cat, idx) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'chip-tab' + (idx === activePhraseCategory ? ' active' : '');
      tab.textContent = cat.label;
      tab.addEventListener('click', () => {
        activePhraseCategory = idx;
        renderPhraseLibrary();
      });
      el.phraseCategoryTabs.appendChild(tab);
    });

    el.phraseChips.innerHTML = '';
    const items = PRESETS.phraseCategories[activePhraseCategory].items;
    items.forEach((phrase) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'phrase-chip';
      chip.textContent = phrase;
      chip.addEventListener('click', () => {
        state.text = phrase;
        el.mainTextInput.value = phrase;
        renderAll();
      });
      el.phraseChips.appendChild(chip);
    });
  }

  function syncControlsFromState() {
    el.mainTextInput.value = state.text;
    el.subTextInput.value = state.subText;
    el.subTextField.classList.toggle('hidden', state.layout !== 'dual-chat');

    el.avatarShape.value = state.avatarShape;
    el.avatarBorder.value = state.avatarBorder;
    el.avatarSize.value = state.avatarSize;
    el.avatarSizeVal.textContent = state.avatarSize;

    el.avatarZoom.value = state.avatarZoom;
    el.avatarZoomVal.textContent = Number(state.avatarZoom).toFixed(2);
    el.avatarOffsetX.value = state.avatarOffsetX;
    el.avatarOffsetXVal.textContent = state.avatarOffsetX;
    el.avatarOffsetY.value = state.avatarOffsetY;
    el.avatarOffsetYVal.textContent = state.avatarOffsetY;

    el.layoutSelect.value = state.layout;
    el.canvasMode.value = state.canvasMode;

    el.customBgColor.value = state.bgColor.startsWith('#') ? state.bgColor : '#F0F0F2';
    el.customBubbleColor.value = state.bubbleColor;
    el.customTextColor.value = state.textColor;

    el.fontFamily.value = state.fontFamily;
    el.fontSize.value = state.fontSize;
    el.fontSizeVal.textContent = state.fontSize;
    el.fontWeight.value = state.fontWeight;
    el.bubbleRadius.value = state.bubbleRadius;
    el.bubbleRadiusVal.textContent = state.bubbleRadius;
    el.bubblePadX.value = state.bubblePadX;
    el.bubblePadXVal.textContent = state.bubblePadX;
    el.bubbleScaleX.value = state.bubbleScaleX;
    el.bubbleScaleXVal.textContent = state.bubbleScaleX;
    el.bubbleTail.checked = Boolean(state.bubbleTail);
    el.bubbleShadow.checked = Boolean(state.bubbleShadow);

    el.bgSwatches.querySelectorAll('.swatch-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bg === state.bgMode);
    });
    el.bubbleSwatches.querySelectorAll('.swatch-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bubble === state.bubbleTheme);
    });
    el.ornamentRow.querySelectorAll('.ornament-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.orn === state.ornament);
    });
  }

  function renderPreview() {
    const avatar = getActiveAvatar();
    currentSvgOutput = Builder.buildStickerSvg(state, avatar.dataUri, avatar.ratio);
    el.svgMount.innerHTML = currentSvgOutput.svg;
    el.svgMetrics.textContent = `SVG ${currentSvgOutput.width} × ${currentSvgOutput.height} px`;
    // Truncate inline base64 preview inside code drawer? Actually keep real copyable SVG,
    // just display nicely so user can copy full valid SVG anytime.
    el.svgCodePreview.textContent = currentSvgOutput.svg;
  }

  function renderBatchGrid() {
    if (el.batchWorkspace.classList.contains('hidden')) return;
    const avatar = getActiveAvatar();
    const lines = el.batchLinesInput.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    el.batchGrid.innerHTML = '';
    if (!lines.length) {
      el.batchGrid.innerHTML = '<p class="hint">请在上方每行输入一句文案以生成表情包。</p>';
      return;
    }

    lines.forEach((line) => {
      const itemState = { ...state, layout: state.layout === 'dual-chat' ? 'bubble-left' : state.layout, text: line };
      const built = Builder.buildStickerSvg(itemState, avatar.dataUri, avatar.ratio);

      const card = document.createElement('div');
      card.className = 'batch-card';

      const preview = document.createElement('div');
      preview.className = 'batch-preview';
      if (state.bgMode === 'wechat-dark') preview.style.background = '#141414';
      else if (state.bgMode === 'transparent') {
        preview.style.backgroundImage =
          'linear-gradient(45deg, #eef2f6 25%, transparent 25%), linear-gradient(-45deg, #eef2f6 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef2f6 75%), linear-gradient(-45deg, transparent 75%, #eef2f6 75%)';
        preview.style.backgroundSize = '16px 16px';
        preview.style.backgroundPosition = '0 0, 0 8px, 8px -8px, -8px 0';
        preview.style.backgroundColor = '#ffffff';
      }
      preview.innerHTML = built.svg;

      const actions = document.createElement('div');
      actions.className = 'batch-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.textContent = '复制图片';
      copyBtn.addEventListener('click', async () => {
        try {
          await Exporter.copyPngToClipboard(built.svg, built.width, built.height, Number(el.exportScale.value));
          showToast(`已复制「${line}」图片，可直接去微信粘贴`);
        } catch (err) {
          showToast(err.message);
        }
      });

      const pngBtn = document.createElement('button');
      pngBtn.type = 'button';
      pngBtn.textContent = '存 PNG';
      pngBtn.addEventListener('click', async () => {
        await Exporter.downloadPng(built.svg, built.width, built.height, Number(el.exportScale.value), line);
        showToast(`已下载 PNG：${line}`);
      });

      const svgBtn = document.createElement('button');
      svgBtn.type = 'button';
      svgBtn.textContent = '存 SVG';
      svgBtn.addEventListener('click', () => {
        Exporter.downloadSvg(built.svg, line);
        showToast(`已下载 SVG：${line}`);
      });

      actions.append(copyBtn, pngBtn, svgBtn);
      card.append(preview, actions);
      el.batchGrid.appendChild(card);
    });
  }

  function renderAll() {
    renderPreview();
    renderBatchGrid();
  }

  function bindEvents() {
    // Topbar Mode Tabs
    el.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        el.modeBtns.forEach((b) => {
          const active = b.dataset.mode === mode;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        el.singleWorkspace.classList.toggle('hidden', mode !== 'single');
        el.batchWorkspace.classList.toggle('hidden', mode !== 'batch');
        renderBatchGrid();
      });
    });

    // Reference banner toggle
    el.refAvatarImg.src = window.DEFAULT_AVATAR_DATA_URI;
    el.toggleRefBtn.addEventListener('click', () => el.refBanner.classList.toggle('hidden'));
    el.closeRefBtn.addEventListener('click', () => el.refBanner.classList.add('hidden'));

    // Preview stage background tabs
    el.stageBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        el.stageBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        el.previewStage.className = `preview-stage stage-${btn.dataset.stage}`;
      });
    });

    // Export actions
    el.copyPngBtn.addEventListener('click', async () => {
      try {
        await Exporter.copyPngToClipboard(
          currentSvgOutput.svg,
          currentSvgOutput.width,
          currentSvgOutput.height,
          Number(el.exportScale.value)
        );
        showToast('已复制表情包 PNG！直接去微信 / QQ 按 Ctrl+V 粘贴即可');
      } catch (err) {
        showToast(err.message);
      }
    });

    el.downloadPngBtn.addEventListener('click', async () => {
      const scale = Number(el.exportScale.value);
      await Exporter.downloadPng(
        currentSvgOutput.svg,
        currentSvgOutput.width,
        currentSvgOutput.height,
        scale,
        state.text
      );
      showToast(`已导出 ${scale}x 高清 PNG`);
    });

    el.downloadSvgBtn.addEventListener('click', () => {
      Exporter.downloadSvg(currentSvgOutput.svg, state.text);
      showToast('已导出自包含 SVG 矢量文件');
    });

    el.copySvgBtn.addEventListener('click', async () => {
      await Exporter.copyText(currentSvgOutput.svg);
      showToast('已复制完整 SVG 源码');
    });

    // Reset button
    el.resetBtn.addEventListener('click', () => {
      activePresetId = 'classic-ref';
      state = { ...PRESETS.defaultState };
      syncControlsFromState();
      renderPresets();
      renderAll();
      showToast('已恢复为原版截图同款配置');
    });

    // Text inputs
    el.mainTextInput.addEventListener('input', () => {
      state.text = el.mainTextInput.value;
      renderAll();
    });
    el.subTextInput.addEventListener('input', () => {
      state.subText = el.subTextInput.value;
      renderAll();
    });

    // Avatar controls
    el.avatarUploadInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) addCustomAvatarFile(file);
      e.target.value = '';
    });

    el.avatarShape.addEventListener('change', () => {
      state.avatarShape = el.avatarShape.value;
      renderAll();
    });
    el.avatarBorder.addEventListener('change', () => {
      state.avatarBorder = el.avatarBorder.value;
      renderAll();
    });
    el.avatarSize.addEventListener('input', () => {
      state.avatarSize = Number(el.avatarSize.value);
      el.avatarSizeVal.textContent = state.avatarSize;
      renderAll();
    });
    el.avatarZoom.addEventListener('input', () => {
      state.avatarZoom = Number(el.avatarZoom.value);
      el.avatarZoomVal.textContent = state.avatarZoom.toFixed(2);
      renderAll();
    });
    el.avatarOffsetX.addEventListener('input', () => {
      state.avatarOffsetX = Number(el.avatarOffsetX.value);
      el.avatarOffsetXVal.textContent = state.avatarOffsetX;
      renderAll();
    });
    el.avatarOffsetY.addEventListener('input', () => {
      state.avatarOffsetY = Number(el.avatarOffsetY.value);
      el.avatarOffsetYVal.textContent = state.avatarOffsetY;
      renderAll();
    });
    el.resetAvatarCropBtn.addEventListener('click', () => {
      state.avatarZoom = 1;
      state.avatarOffsetX = 0;
      state.avatarOffsetY = 0;
      syncControlsFromState();
      renderAll();
    });

    // Layout & Style controls
    el.layoutSelect.addEventListener('change', () => {
      state.layout = el.layoutSelect.value;
      el.subTextField.classList.toggle('hidden', state.layout !== 'dual-chat');
      renderAll();
    });
    el.canvasMode.addEventListener('change', () => {
      state.canvasMode = el.canvasMode.value;
      renderAll();
    });

    el.bgSwatches.querySelectorAll('.swatch-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bgMode = btn.dataset.bg;
        state.bgColor = PRESETS.bgColors[state.bgMode] || '#F0F0F2';
        syncControlsFromState();
        renderAll();
      });
    });
    el.customBgColor.addEventListener('input', () => {
      state.bgMode = 'custom';
      state.bgColor = el.customBgColor.value;
      syncControlsFromState();
      renderAll();
    });

    el.bubbleSwatches.querySelectorAll('.swatch-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bubbleTheme = btn.dataset.bubble;
        const theme = PRESETS.bubbleThemes[state.bubbleTheme];
        if (theme) {
          state.bubbleColor = theme.bubbleColor;
          state.textColor = theme.textColor;
        }
        syncControlsFromState();
        renderAll();
      });
    });
    el.customBubbleColor.addEventListener('input', () => {
      state.bubbleTheme = 'custom';
      state.bubbleColor = el.customBubbleColor.value;
      syncControlsFromState();
      renderAll();
    });
    el.customTextColor.addEventListener('input', () => {
      state.bubbleTheme = 'custom';
      state.textColor = el.customTextColor.value;
      syncControlsFromState();
      renderAll();
    });

    el.fontFamily.addEventListener('change', () => {
      state.fontFamily = el.fontFamily.value;
      renderAll();
    });
    el.fontSize.addEventListener('input', () => {
      state.fontSize = Number(el.fontSize.value);
      el.fontSizeVal.textContent = state.fontSize;
      renderAll();
    });
    el.fontWeight.addEventListener('change', () => {
      state.fontWeight = el.fontWeight.value;
      renderAll();
    });
    el.bubbleRadius.addEventListener('input', () => {
      state.bubbleRadius = Number(el.bubbleRadius.value);
      el.bubbleRadiusVal.textContent = state.bubbleRadius;
      renderAll();
    });
    el.bubblePadX.addEventListener('input', () => {
      state.bubblePadX = Number(el.bubblePadX.value);
      el.bubblePadXVal.textContent = state.bubblePadX;
      renderAll();
    });
    el.bubbleScaleX.addEventListener('input', () => {
      state.bubbleScaleX = Number(el.bubbleScaleX.value);
      el.bubbleScaleXVal.textContent = state.bubbleScaleX;
      renderAll();
    });
    el.bubbleTail.addEventListener('change', () => {
      state.bubbleTail = el.bubbleTail.checked;
      renderAll();
    });
    el.bubbleShadow.addEventListener('change', () => {
      state.bubbleShadow = el.bubbleShadow.checked;
      renderAll();
    });

    el.ornamentRow.querySelectorAll('.ornament-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ornament = btn.dataset.orn;
        syncControlsFromState();
        renderAll();
      });
    });

    // Drag-and-drop avatar onto preview stage
    ['dragenter', 'dragover'].forEach((evt) => {
      el.previewStage.addEventListener(evt, (e) => {
        e.preventDefault();
        el.previewStage.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      el.previewStage.addEventListener(evt, (e) => {
        e.preventDefault();
        el.previewStage.classList.remove('drag-over');
      });
    });
    el.previewStage.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) addCustomAvatarFile(file);
    });

    // Paste image from clipboard anywhere on page
    window.addEventListener('paste', (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            addCustomAvatarFile(file);
            break;
          }
        }
      }
    });

    // Batch mode events
    el.batchLinesInput.addEventListener('input', renderBatchGrid);

    el.batchZipSvgBtn.addEventListener('click', () => {
      const avatar = getActiveAvatar();
      const lines = el.batchLinesInput.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (!lines.length) return showToast('请先输入至少一行文案');

      const entries = lines.map((line, i) => {
        const itemState = { ...state, layout: state.layout === 'dual-chat' ? 'bubble-left' : state.layout, text: line };
        const built = Builder.buildStickerSvg(itemState, avatar.dataUri, avatar.ratio);
        const idx = String(i + 1).padStart(2, '0');
        return {
          name: `${idx}_${Exporter.sanitizeFilename(line)}.svg`,
          data: built.svg,
        };
      });
      const zipBlob = Exporter.buildZipBlob(entries);
      Exporter.triggerDownload(zipBlob, 'svg_stickers_pack.zip');
      showToast(`已打包导出 ${entries.length} 张 SVG 表情包`);
    });

    el.batchZipPngBtn.addEventListener('click', async () => {
      const avatar = getActiveAvatar();
      const lines = el.batchLinesInput.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (!lines.length) return showToast('请先输入至少一行文案');

      const scale = Number(el.exportScale.value);
      showToast('正在批量渲染高清 PNG...');
      const entries = [];
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const itemState = { ...state, layout: state.layout === 'dual-chat' ? 'bubble-left' : state.layout, text: line };
        const built = Builder.buildStickerSvg(itemState, avatar.dataUri, avatar.ratio);
        const pngBlob = await Exporter.svgToPngBlob(built.svg, built.width, built.height, scale);
        const buf = new Uint8Array(await pngBlob.arrayBuffer());
        const idx = String(i + 1).padStart(2, '0');
        entries.push({
          name: `${idx}_${Exporter.sanitizeFilename(line)}_${scale}x.png`,
          data: buf,
        });
      }
      const zipBlob = Exporter.buildZipBlob(entries);
      Exporter.triggerDownload(zipBlob, `png_stickers_${scale}x_pack.zip`);
      showToast(`已打包导出 ${entries.length} 张 ${scale}x PNG 表情包`);
    });
  }

  function init() {
    loadSavedAvatars();
    syncControlsFromState();
    renderPresets();
    renderPhraseLibrary();
    renderAvatarSlots();
    bindEvents();
    renderAll();
  }

  init();
})();
