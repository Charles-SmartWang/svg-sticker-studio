// Pure deterministic SVG generator for chat-bubble & badge stickers.
// Produces self-contained SVG strings with embedded Data URI avatar & crisp vector shapes.

(function () {
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  let svgUid = 0;

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function getFontCss(state) {
    const stacks = (window.MEME_PRESETS && window.MEME_PRESETS.fontStacks) || {};
    return stacks[state.fontFamily] || stacks.system || '"Microsoft YaHei", sans-serif';
  }

  function measureTextWidth(text, fontStr) {
    measureCtx.font = fontStr;
    return measureCtx.measureText(text).width;
  }

  // Wrap text by explicit newlines and optional maxLineWidth
  function wrapLines(rawText, fontStr, maxWidth) {
    const text = (rawText || '').replace(/\r\n/g, '\n');
    const paragraphs = text.length > 0 ? text.split('\n') : [' '];
    const lines = [];

    for (const para of paragraphs) {
      if (para === '') {
        lines.push('');
        continue;
      }
      if (!maxWidth || measureTextWidth(para, fontStr) <= maxWidth) {
        lines.push(para);
        continue;
      }
      let current = '';
      for (const ch of Array.from(para)) {
        const next = current + ch;
        if (current && measureTextWidth(next, fontStr) > maxWidth) {
          lines.push(current);
          current = ch;
        } else {
          current = next;
        }
      }
      if (current) lines.push(current);
    }

    const widths = lines.map((line) => measureTextWidth(line || ' ', fontStr));
    return {
      lines,
      maxLineWidth: Math.max(24, ...widths),
    };
  }

  // Compute exact cover-cropped image placement inside avatar square (x, y, size)
  function computeAvatarImageRect(boxX, boxY, boxSize, imgRatio, zoom, offsetXPercent, offsetYPercent) {
    const z = Math.max(1, Number(zoom) || 1);
    const ratio = imgRatio && Number.isFinite(imgRatio) ? imgRatio : 1;
    let drawW, drawH;
    if (ratio >= 1) {
      drawH = boxSize * z;
      drawW = drawH * ratio;
    } else {
      drawW = boxSize * z;
      drawH = drawW / ratio;
    }
    const cx = boxX + boxSize / 2 + (Number(offsetXPercent || 0) / 100) * boxSize * 0.5;
    const cy = boxY + boxSize / 2 + (Number(offsetYPercent || 0) / 100) * boxSize * 0.5;
    return {
      x: cx - drawW / 2,
      y: cy - drawH / 2,
      width: drawW,
      height: drawH,
    };
  }

  function renderAvatarElements(opts) {
    const {
      x,
      y,
      size,
      shape,
      border,
      avatarDataUri,
      imgRatio,
      zoom,
      offsetX,
      offsetY,
      clipId,
      gradId,
    } = opts;

    const r = shape === 'circle' ? size / 2 : shape === 'squircle' ? Math.round(size * 0.24) : Math.round(size * 0.1);
    const imgRect = computeAvatarImageRect(x, y, size, imgRatio, zoom, offsetX, offsetY);

    const defs = [];
    if (shape === 'circle') {
      defs.push(
        `<clipPath id="${clipId}">`,
        `  <circle cx="${(x + size / 2).toFixed(1)}" cy="${(y + size / 2).toFixed(1)}" r="${(size / 2).toFixed(1)}" />`,
        `</clipPath>`
      );
    } else {
      defs.push(
        `<clipPath id="${clipId}">`,
        `  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="${r}" ry="${r}" />`,
        `</clipPath>`
      );
    }

    if (border === 'lavender') {
      defs.push(
        `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">`,
        `  <stop offset="0%" stop-color="#C084FC" />`,
        `  <stop offset="50%" stop-color="#F472B6" />`,
        `  <stop offset="100%" stop-color="#60A5FA" />`,
        `</linearGradient>`
      );
    }

    const body = [
      `<g clip-path="url(#${clipId})">`,
      `  <image href="${avatarDataUri}" x="${imgRect.x.toFixed(1)}" y="${imgRect.y.toFixed(1)}" width="${imgRect.width.toFixed(1)}" height="${imgRect.height.toFixed(1)}" preserveAspectRatio="none" />`,
      `</g>`,
    ];

    if (border && border !== 'none') {
      const strokeColor =
        border === 'white'
          ? '#FFFFFF'
          : border === 'dark'
          ? 'rgba(0,0,0,0.18)'
          : `url(#${gradId})`;
      const strokeW = border === 'lavender' ? 3.5 : 3;
      if (shape === 'circle') {
        body.push(
          `<circle cx="${(x + size / 2).toFixed(1)}" cy="${(y + size / 2).toFixed(1)}" r="${(size / 2 - strokeW / 2).toFixed(1)}" fill="none" stroke="${strokeColor}" stroke-width="${strokeW}" />`
        );
      } else {
        body.push(
          `<rect x="${(x + strokeW / 2).toFixed(1)}" y="${(y + strokeW / 2).toFixed(1)}" width="${(size - strokeW).toFixed(1)}" height="${(size - strokeW).toFixed(1)}" rx="${Math.max(2, r - strokeW / 2)}" ry="${Math.max(2, r - strokeW / 2)}" fill="none" stroke="${strokeColor}" stroke-width="${strokeW}" />`
        );
      }
    }

    return { defs, body };
  }

  function renderBubbleShape(opts) {
    const { x, y, w, h, radius, fill, tail, tailSide, filterAttr } = opts;
    const rx = Math.min(radius, w / 2, h / 2);

    const parts = [];
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${rx.toFixed(1)}" fill="${fill}"${filterAttr} />`
    );

    if (tail) {
      const tipY = y + Math.min(h * 0.48, 42);
      if (tailSide === 'left') {
        const bx = x + 1;
        parts.push(
          `<path d="M ${bx.toFixed(1)} ${(tipY - 8).toFixed(1)} L ${(x - 9).toFixed(1)} ${tipY.toFixed(1)} L ${bx.toFixed(1)} ${(tipY + 8).toFixed(1)} Z" fill="${fill}" />`
        );
      } else if (tailSide === 'right') {
        const bx = x + w - 1;
        parts.push(
          `<path d="M ${bx.toFixed(1)} ${(tipY - 8).toFixed(1)} L ${(x + w + 9).toFixed(1)} ${tipY.toFixed(1)} L ${bx.toFixed(1)} ${(tipY + 8).toFixed(1)} Z" fill="${fill}" />`
        );
      }
    }

    return parts;
  }

  function measureLineMetrics(text, fontStr, fontSize) {
    measureCtx.font = fontStr;
    const m = measureCtx.measureText(text || ' ');
    const ascent =
      typeof m.actualBoundingBoxAscent === 'number' && m.actualBoundingBoxAscent > 0
        ? m.actualBoundingBoxAscent
        : fontSize * 0.78;
    const descent =
      typeof m.actualBoundingBoxDescent === 'number' && m.actualBoundingBoxDescent >= 0
        ? m.actualBoundingBoxDescent
        : fontSize * 0.14;
    return {
      width: m.width,
      ascent,
      descent,
      inkHeight: ascent + descent,
    };
  }

  function renderTextLines(opts) {
    const { lines, centerX, boxY, boxH, fontSize, lineHeight, fontWeight, fontCss, color, scaleX = 1 } = opts;
    const fontStr = `${fontWeight} ${fontSize}px ${fontCss}`;
    const totalH = lines.length * lineHeight;
    const firstCenterY = boxY + (boxH - totalH) / 2 + lineHeight / 2;

    const tspans = lines.map((line, idx) => {
      const cy = firstCenterY + idx * lineHeight;
      const metrics = measureLineMetrics(line, fontStr, fontSize);
      // Alphabetic baseline placed so actual inked glyphs sit dead-center at cy
      const baselineY = cy + (metrics.ascent - metrics.descent) / 2;
      if (Math.abs(scaleX - 1) > 0.001) {
        return `  <text x="0" y="0" transform="translate(${centerX.toFixed(1)}, ${baselineY.toFixed(1)}) scale(${scaleX.toFixed(3)}, 1)" text-anchor="middle" font-family="${escapeXml(fontCss)}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${color}">${escapeXml(line)}</text>`;
      }
      return `  <text x="${centerX.toFixed(1)}" y="${baselineY.toFixed(1)}" text-anchor="middle" font-family="${escapeXml(fontCss)}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${color}">${escapeXml(line)}</text>`;
    });
    return tspans;
  }

  // Vector ornament stickers (100% vector SVG, identical across all OS/browsers)
  function renderOrnament(type, anchorX, anchorY) {
    if (!type || type === 'none') return [];
    const x = anchorX.toFixed(1);
    const y = anchorY.toFixed(1);

    switch (type) {
      case 'moon':
        return [
          `<g transform="translate(${x}, ${y})">`,
          `  <circle cx="0" cy="0" r="14" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1.5" />`,
          `  <path d="M 3.5 -7.5 A 8 8 0 1 0 7.5 4 A 6.5 6.5 0 1 1 3.5 -7.5 Z" fill="#F59E0B" />`,
          `  <circle cx="6.5" cy="-5" r="1.4" fill="#F59E0B" />`,
          `</g>`,
        ];
      case 'zzz':
        return [
          `<g transform="translate(${x}, ${y})">`,
          `  <rect x="-15" y="-12" width="30" height="24" rx="10" fill="#E0E7FF" stroke="#6366F1" stroke-width="1.5" />`,
          `  <path d="M -8 -3 H -2 L -8 5 H -2 M 0 -6 H 7 L 0 3 H 7" fill="none" stroke="#4F46E5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`,
          `</g>`,
        ];
      case 'sparkle':
        return [
          `<g transform="translate(${x}, ${y})">`,
          `  <path d="M 0 -13 Q 1.5 -1.5 13 0 Q 1.5 1.5 0 13 Q -1.5 1.5 -13 0 Q -1.5 -1.5 0 -13 Z" fill="#FBBF24" stroke="#F59E0B" stroke-width="1.2" stroke-linejoin="round" />`,
          `  <circle cx="10" cy="-9" r="2.2" fill="#F472B6" />`,
          `</g>`,
        ];
      case 'heart':
        return [
          `<g transform="translate(${x}, ${y})">`,
          `  <path d="M 0 10 C -11 2 -14 -7 -7.5 -11 C -3.5 -13.5 0 -9.5 0 -7 C 0 -9.5 3.5 -13.5 7.5 -11 C 14 -7 11 2 0 10 Z" fill="#FB7185" stroke="#E11D48" stroke-width="1.4" />`,
          `</g>`,
        ];
      case 'question':
        return [
          `<g transform="translate(${x}, ${y})">`,
          `  <circle cx="0" cy="0" r="13.5" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.6" />`,
          `  <path d="M -3.5 -4 C -3.5 -7.5 3.5 -7.5 3.5 -3.5 C 3.5 -0.8 0 0 0 3" fill="none" stroke="#6D28D9" stroke-width="2.3" stroke-linecap="round" />`,
          `  <circle cx="0" cy="6.8" r="1.5" fill="#6D28D9" />`,
          `</g>`,
        ];
      case 'bang':
        return [
          `<g transform="translate(${x}, ${y})">`,
          `  <circle cx="0" cy="0" r="13.5" fill="#FEE2E2" stroke="#EF4444" stroke-width="1.6" />`,
          `  <line x1="0" y1="-6.5" x2="0" y2="2" stroke="#DC2626" stroke-width="2.6" stroke-linecap="round" />`,
          `  <circle cx="0" cy="6.5" r="1.5" fill="#DC2626" />`,
          `</g>`,
        ];
      case 'anger':
        return [
          `<g transform="translate(${x}, ${y})">`,
          `  <path d="M -9 -3 Q -3 -3 -3 -9 M 3 -9 Q 3 -3 9 -3 M 9 3 Q 3 3 3 9 M -3 9 Q -3 3 -9 3" fill="none" stroke="#EF4444" stroke-width="2.6" stroke-linecap="round" />`,
          `</g>`,
        ];
      default:
        return [];
    }
  }

  function buildStickerSvg(state, avatarDataUri, imgRatio) {
    const presets = window.MEME_PRESETS || {};
    const bgMap = presets.bgColors || {};
    const bgFill = state.bgMode === 'custom' ? state.bgColor : bgMap[state.bgMode] || '#F0F0F2';
    const fontCss = getFontCss(state);
    const fontSize = Math.max(16, Math.min(64, Number(state.fontSize) || 38));
    const fontWeight = state.fontWeight || '400';
    const fontStr = `${fontWeight} ${fontSize}px ${fontCss}`;
    const lineHeight = Math.round(fontSize * 1.32);

    const avatarSize = Math.max(56, Math.min(180, Number(state.avatarSize) || 98));
    const padX = Number(state.paddingX ?? 28);
    const padY = Number(state.paddingY ?? 28);
    const gap = Number(state.gap ?? 19);
    const radius = Number(state.bubbleRadius ?? 25);

    const bubblePadX = Math.max(18, Number(state.bubblePadX ?? Math.round(fontSize * 0.74)));
    const bubblePadY = Math.max(14, Math.round(fontSize * 0.42));
    const scaleX = Math.max(0.7, Math.min(1.2, (Number(state.bubbleScaleX ?? 95) || 95) / 100));
    const maxWrapWidth = (Number(state.maxLineWidth) || 340) / scaleX;

    const uid = ++svgUid;
    const clipId = `sticker-clip-${uid}`;
    const gradId = `sticker-ring-${uid}`;
    const shadowId = `sticker-shadow-${uid}`;

    const defs = [];
    const shapes = [];

    if (state.bubbleShadow) {
      defs.push(
        `<filter id="${shadowId}" x="-12%" y="-15%" width="124%" height="140%">`,
        `  <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0F172A" flood-opacity="0.10" />`,
        `</filter>`
      );
    }
    const filterAttr = state.bubbleShadow ? ` filter="url(#${shadowId})"` : '';

    let contentW = 0;
    let contentH = 0;

    if (state.layout === 'bubble-left' || state.layout === 'bubble-right') {
      const wrapped = wrapLines(state.text, fontStr, maxWrapWidth);
      const bubbleW = Math.max(avatarSize * 1.0, Math.ceil((wrapped.maxLineWidth + bubblePadX * 2) * scaleX));
      const singleGlyphH = measureLineMetrics(wrapped.lines[0], fontStr, fontSize).inkHeight;
      const textBlockH =
        wrapped.lines.length === 1
          ? Math.ceil(singleGlyphH + 28)
          : wrapped.lines.length * lineHeight + bubblePadY * 2;
      const bubbleH = Math.max(avatarSize, textBlockH);

      contentW = avatarSize + gap + bubbleW;
      contentH = Math.max(avatarSize, bubbleH);

      const isLeft = state.layout === 'bubble-left';
      const avatarX = isLeft ? padX : padX + bubbleW + gap;
      const avatarY = padY + (contentH - avatarSize) / 2;
      const bubbleX = isLeft ? padX + avatarSize + gap : padX;
      const bubbleY = padY + (contentH - bubbleH) / 2;

      const av = renderAvatarElements({
        x: avatarX,
        y: avatarY,
        size: avatarSize,
        shape: state.avatarShape,
        border: state.avatarBorder,
        avatarDataUri,
        imgRatio,
        zoom: state.avatarZoom,
        offsetX: state.avatarOffsetX,
        offsetY: state.avatarOffsetY,
        clipId,
        gradId,
      });
      defs.push(...av.defs);
      shapes.push(...av.body);

      shapes.push(
        ...renderBubbleShape({
          x: bubbleX,
          y: bubbleY,
          w: bubbleW,
          h: bubbleH,
          radius,
          fill: state.bubbleColor,
          tail: state.bubbleTail,
          tailSide: isLeft ? 'left' : 'right',
          filterAttr,
        })
      );

      shapes.push(
        ...renderTextLines({
          lines: wrapped.lines,
          centerX: bubbleX + bubbleW / 2,
          boxY: bubbleY,
          boxH: bubbleH,
          fontSize,
          lineHeight,
          fontWeight,
          fontCss,
          color: state.textColor,
          scaleX,
        })
      );

      if (state.ornament && state.ornament !== 'none') {
        const ornX = isLeft ? bubbleX + bubbleW - 6 : bubbleX + 6;
        const ornY = bubbleY + 4;
        shapes.push(...renderOrnament(state.ornament, ornX, ornY));
      }
    } else if (state.layout === 'dual-chat') {
      const wrapped1 = wrapLines(state.text || '又这么晚', fontStr, maxWrapWidth);
      const wrapped2 = wrapLines(state.subText || '马上去睡了', fontStr, maxWrapWidth);

      const b1W = Math.max(96, Math.ceil((wrapped1.maxLineWidth + bubblePadX * 2) * scaleX));
      const b1H = Math.max(Math.round(avatarSize * 0.72), wrapped1.lines.length * lineHeight + bubblePadY * 1.6);

      const b2W = Math.max(96, Math.ceil((wrapped2.maxLineWidth + bubblePadX * 2) * scaleX));
      const b2H = Math.max(Math.round(avatarSize * 0.72), wrapped2.lines.length * lineHeight + bubblePadY * 1.6);

      const maxBubbleW = Math.max(b1W, b2W);
      const stackGap = 12;
      const totalBubblesH = b1H + stackGap + b2H;

      contentW = avatarSize + gap + maxBubbleW;
      contentH = Math.max(avatarSize, totalBubblesH);

      const avatarX = padX;
      const avatarY = padY + (contentH - avatarSize) / 2;
      const bubbleX = padX + avatarSize + gap;
      const b1Y = padY + (contentH - totalBubblesH) / 2;
      const b2Y = b1Y + b1H + stackGap;

      const av = renderAvatarElements({
        x: avatarX,
        y: avatarY,
        size: avatarSize,
        shape: state.avatarShape,
        border: state.avatarBorder,
        avatarDataUri,
        imgRatio,
        zoom: state.avatarZoom,
        offsetX: state.avatarOffsetX,
        offsetY: state.avatarOffsetY,
        clipId,
        gradId,
      });
      defs.push(...av.defs);
      shapes.push(...av.body);

      shapes.push(
        ...renderBubbleShape({
          x: bubbleX,
          y: b1Y,
          w: b1W,
          h: b1H,
          radius,
          fill: state.bubbleColor,
          tail: state.bubbleTail,
          tailSide: 'left',
          filterAttr,
        })
      );
      shapes.push(
        ...renderTextLines({
          lines: wrapped1.lines,
          centerX: bubbleX + b1W / 2,
          boxY: b1Y,
          boxH: b1H,
          fontSize,
          lineHeight,
          fontWeight,
          fontCss,
          color: state.textColor,
          scaleX,
        })
      );

      shapes.push(
        ...renderBubbleShape({
          x: bubbleX,
          y: b2Y,
          w: b2W,
          h: b2H,
          radius,
          fill: state.bubbleColor,
          tail: false,
          tailSide: 'left',
          filterAttr,
        })
      );
      shapes.push(
        ...renderTextLines({
          lines: wrapped2.lines,
          centerX: bubbleX + b2W / 2,
          boxY: b2Y,
          boxH: b2H,
          fontSize,
          lineHeight,
          fontWeight,
          fontCss,
          color: state.textColor,
          scaleX,
        })
      );

      if (state.ornament && state.ornament !== 'none') {
        shapes.push(...renderOrnament(state.ornament, bubbleX + b1W - 6, b1Y + 4));
      }
    } else if (state.layout === 'badge-card') {
      const badgeSize = Math.round(avatarSize * 1.25);
      const pillFontSize = Math.max(16, Math.round(fontSize * 0.82));
      const pillLineH = Math.round(pillFontSize * 1.3);
      const pillFontStr = `${fontWeight} ${pillFontSize}px ${fontCss}`;
      const wrapped = wrapLines(state.text, pillFontStr, maxWrapWidth);

      const pillW = Math.max(badgeSize + 24, Math.ceil((wrapped.maxLineWidth + 44) * scaleX));
      const pillH = Math.max(46, wrapped.lines.length * pillLineH + 22);
      const overlap = 18;

      contentW = Math.max(badgeSize + 16, pillW);
      contentH = badgeSize + pillH - overlap;

      const avatarX = padX + (contentW - badgeSize) / 2;
      const avatarY = padY;
      const pillX = padX + (contentW - pillW) / 2;
      const pillY = padY + badgeSize - overlap;

      const av = renderAvatarElements({
        x: avatarX,
        y: avatarY,
        size: badgeSize,
        shape: state.avatarShape,
        border: state.avatarBorder === 'none' ? 'white' : state.avatarBorder,
        avatarDataUri,
        imgRatio,
        zoom: state.avatarZoom,
        offsetX: state.avatarOffsetX,
        offsetY: state.avatarOffsetY,
        clipId,
        gradId,
      });
      defs.push(...av.defs);
      shapes.push(...av.body);

      shapes.push(
        ...renderBubbleShape({
          x: pillX,
          y: pillY,
          w: pillW,
          h: pillH,
          radius: Math.max(radius, pillH / 2),
          fill: state.bubbleColor,
          tail: false,
          tailSide: 'none',
          filterAttr,
        })
      );
      shapes.push(
        ...renderTextLines({
          lines: wrapped.lines,
          centerX: pillX + pillW / 2,
          boxY: pillY,
          boxH: pillH,
          fontSize: pillFontSize,
          lineHeight: pillLineH,
          fontWeight,
          fontCss,
          color: state.textColor,
          scaleX,
        })
      );

      if (state.ornament && state.ornament !== 'none') {
        shapes.push(...renderOrnament(state.ornament, avatarX + badgeSize - 10, avatarY + 12));
      }
    }

    const rawW = Math.ceil(contentW + padX * 2);
    const rawH = Math.ceil(contentH + padY * 2);

    let viewW = rawW;
    let viewH = rawH;
    let shiftX = 0;
    let shiftY = 0;

    if (state.canvasMode === 'square') {
      const side = Math.max(rawW, rawH);
      viewW = side;
      viewH = side;
      shiftX = (side - rawW) / 2;
      shiftY = (side - rawH) / 2;
    }

    const bgRect =
      bgFill === 'transparent'
        ? ''
        : `  <rect x="0" y="0" width="${viewW}" height="${viewH}" fill="${bgFill}" />`;

    const contentBlock =
      shiftX === 0 && shiftY === 0
        ? shapes.map((l) => `  ${l}`).join('\n')
        : `  <g transform="translate(${shiftX.toFixed(1)}, ${shiftY.toFixed(1)})">\n${shapes
            .map((l) => `    ${l}`)
            .join('\n')}\n  </g>`;

    const defsBlock = defs.length ? `  <defs>\n${defs.map((d) => `    ${d}`).join('\n')}\n  </defs>\n` : '';

    const svgLines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${viewW}" height="${viewH}" viewBox="0 0 ${viewW} ${viewH}">`,
      defsBlock + (bgRect ? bgRect + '\n' : '') + contentBlock,
      `</svg>`,
    ];

    return {
      svg: svgLines.join('\n'),
      width: viewW,
      height: viewH,
    };
  }

  window.SvgMemeBuilder = {
    buildStickerSvg,
  };
})();
