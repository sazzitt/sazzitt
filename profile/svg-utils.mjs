import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function wrapText(text, maxChars = 54, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Append ellipsis if truncated
  const joinedCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
  if (joinedCount < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length > maxChars - 3 ? `${last.slice(0, maxChars - 3)}...` : `${last}...`;
  }

  return lines;
}

const FONT_CANDIDATES = [
  'C:\\Windows\\Fonts\\consola.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf',
  '/System/Library/Fonts/Menlo.ttc'
];

let cachedFontBuffer = undefined;

async function findSystemFontBuffer() {
  if (cachedFontBuffer !== undefined) return cachedFontBuffer;
  for (const candidate of FONT_CANDIDATES) {
    try {
      const buf = await fs.readFile(candidate);
      cachedFontBuffer = buf;
      return buf;
    } catch {
      // Try next candidate
    }
  }
  cachedFontBuffer = null;
  return null;
}

export async function buildSubsetFontCss(text) {
  const fontBuffer = await findSystemFontBuffer();
  if (!fontBuffer) return '';
  try {
    const uniqueChars = [...new Set(`ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:-_|/()[]@#₹+!?'&${text}`)].join('');
    const subset = await subsetFont(fontBuffer, uniqueChars, { targetFormat: 'woff2' });
    const base64 = Buffer.from(subset).toString('base64');
    return `@font-face { font-family: 'PixelMono'; src: url('data:font/woff2;base64,${base64}') format('woff2'); font-weight: 400 700; font-style: normal; }`;
  } catch {
    return '';
  }
}

export function getIconPath(slug) {
  if (slug === 'linkedin') {
    return 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z';
  }
  const exportName = `si${slug.charAt(0).toUpperCase()}${slug.slice(1)}`;
  const icon = simpleIcons[exportName];
  if (icon?.path) return icon.path;
  // Fallback square icon
  return 'M4 4h16v16H4V4zm3 3v10h10V7H7z';
}

// 5x7 pixel-font bitmap glyphs for SAJIT and common characters
const PIXEL_GLYPHS = {
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100']
};

export function renderPixelWord(word, startX, startY, cellSize, gap, fill, accentFill) {
  const rects = [];
  const step = cellSize + gap;
  let cursorX = startX;

  for (let idx = 0; idx < word.length; idx += 1) {
    const ch = word[idx].toUpperCase();
    const glyph = PIXEL_GLYPHS[ch];
    if (!glyph) {
      cursorX += step * 4;
      continue;
    }

    for (let r = 0; r < glyph.length; r += 1) {
      for (let c = 0; c < glyph[r].length; c += 1) {
        if (glyph[r][c] === '1') {
          const x = cursorX + c * step;
          const y = startY + r * step;
          const delay = (0.15 + idx * 0.18 + (c + r) * 0.035).toFixed(2);
          const color = r === 0 || r === 6 ? accentFill : fill;
          rects.push(
            `<rect class="sq" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2" fill="${color}" style="animation-delay:${delay}s" />`
          );
        }
      }
    }
    cursorX += step * 6;
  }

  return rects.join('\n    ');
}

function buildFallbackPortraitMatrix(palette) {
  const size = 40;
  const matrix = [];
  const colors = [
    '#140A0B', // 0: dark outer bg
    '#FBF3EC', // 1: circular white/cream ring
    '#1E0B0C', // 2: hair / hoodie black
    '#5C3628', // 3: dark brown shadow
    '#B07150', // 4: mid skin
    '#D49872', // 5: lit skin
    palette.accent // 6: red highlight
  ];

  for (let y = 0; y < size; y += 1) {
    const row = [];
    for (let x = 0; x < size; x += 1) {
      const dist = Math.hypot(x - 19.5, y - 19.5);
      if (dist > 19.2) {
        row.push(colors[0]);
      } else if (dist >= 17.8) {
        row.push(colors[1]);
      } else {
        const dx = (x - 19.5) / 10;
        const dy = (y - 16.5) / 11;
        const headDist = dx * dx + dy * dy;
        const shoulderDist = ((x - 19.5) / 15) ** 2 + ((y - 33) / 9) ** 2;
        if (headDist < 0.85) {
          if (y < 14) row.push(colors[2]);
          else if (y >= 16 && y <= 18 && (Math.abs(x - 15) <= 1.2 || Math.abs(x - 24) <= 1.2)) row.push(colors[2]);
          else if (y >= 22 && y <= 23 && x >= 17 && x <= 22) row.push(colors[6]);
          else row.push(x > 20 ? colors[4] : colors[5]);
        } else if (shoulderDist < 0.95) {
          row.push(colors[2]);
        } else {
          row.push(colors[3]);
        }
      }
    }
    matrix.push(row);
  }
  return matrix;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function nearestPortraitColor(r, g, b, swatches) {
  let bestHex = swatches[0].hex;
  let bestDist = Infinity;
  for (const sw of swatches) {
    const dr = r - sw.rgb[0];
    const dg = g - sw.rgb[1];
    const db = b - sw.rgb[2];
    const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestHex = sw.hex;
    }
  }
  return bestHex;
}

export async function buildAvatarGrid(avatarPath, palette, startX, startY, cellSize = 7, gap = 1) {
  let matrix = null;

  const portraitSwatches = [
    '#140A0B', // deep black
    '#1E0B0C', // charcoal black
    '#3A211B', // deep umber
    '#5C3628', // dark brown
    '#7D322D', // warm dark red-brown highlight
    '#844E38', // warm brown
    '#B07150', // medium skin
    '#D49872', // warm skin
    '#E9BA94', // light skin
    '#F5DFCA', // warm cream
    '#FBF3EC', // cream white
    palette.accent // theme red highlight
  ].map((hex) => ({ hex, rgb: hexToRgb(hex) }));

  try {
    const exists = await fs.stat(avatarPath).then(() => true).catch(() => false);
    if (exists) {
      const meta = await sharp(avatarPath).metadata();
      const srcW = meta.width || 460;
      const srcH = meta.height || 460;

      // Tightly frame the person's head, hair, face, and upper hoodie in the 460x460 portrait
      const cropSize = Math.round(Math.min(srcW, srcH) * 0.42);
      const cropLeft = Math.max(0, Math.min(srcW - cropSize, Math.round(srcW * 0.36)));
      const cropTop = Math.max(0, Math.min(srcH - cropSize, Math.round(srcH * 0.14)));

      const { data, info } = await sharp(avatarPath)
        .extract({ left: cropLeft, top: cropTop, width: cropSize, height: cropSize })
        .sharpen({ sigma: 0.8 })
        .resize(40, 40, { kernel: sharp.kernel.lanczos3 })
        .modulate({ brightness: 1.42, saturation: 1.15 })
        .linear(1.28, -8)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      matrix = [];
      for (let y = 0; y < info.height; y += 1) {
        const row = [];
        for (let x = 0; x < info.width; x += 1) {
          const dist = Math.hypot(x - 19.5, y - 19.5);
          if (dist > 18.8) {
            // Keep dark outer background
            row.push('#140A0B');
            continue;
          }
          if (dist >= 17.5) {
            // Keep crisp circular white/cream border
            row.push('#FBF3EC');
            continue;
          }

          const i = (y * info.width + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          if (a < 40) {
            row.push('#140A0B');
          } else {
            row.push(nearestPortraitColor(r, g, b, portraitSwatches));
          }
        }
        matrix.push(row);
      }
    }
  } catch {
    matrix = null;
  }

  if (!matrix) {
    matrix = buildFallbackPortraitMatrix(palette);
  }

  const rects = [];
  const step = cellSize + gap;
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      const fill = matrix[y][x];
      const delay = (0.04 + (x + y) * 0.018).toFixed(2);
      rects.push(
        `<rect class="sq" x="${startX + x * step}" y="${startY + y * step}" width="${cellSize}" height="${cellSize}" rx="1.5" fill="${fill}" style="animation-delay:${delay}s" />`
      );
    }
  }

  return rects.join('\n    ');
}

export function baseSvgStyles(fontFaceCss) {
  return `
    ${fontFaceCss}
    .mono { font-family: 'PixelMono', 'Consolas', 'Courier New', monospace; }
    .sans { font-family: 'PixelMono', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: sqCycle 12s ease-in-out infinite;
      animation-fill-mode: both;
    }
    .fade-in {
      animation: fadeCycle 12s ease-in-out infinite;
      animation-fill-mode: both;
    }
    .branch-line {
      stroke-dasharray: 420;
      stroke-dashoffset: 420;
      animation: lineCycle 12s ease-in-out infinite;
    }
    @keyframes sqCycle {
      0% { opacity: 0; transform: scale(0.45); }
      8% { opacity: 1; transform: scale(1); }
      86% { opacity: 1; transform: scale(1); }
      95% { opacity: 0.15; transform: scale(0.75); }
      100% { opacity: 0; transform: scale(0.45); }
    }
    @keyframes fadeCycle {
      0% { opacity: 0; transform: translateY(4px); }
      10% { opacity: 1; transform: translateY(0); }
      86% { opacity: 1; transform: translateY(0); }
      95% { opacity: 0.2; transform: translateY(2px); }
      100% { opacity: 0; transform: translateY(4px); }
    }
    @keyframes lineCycle {
      0% { stroke-dashoffset: 420; opacity: 0.2; }
      16% { stroke-dashoffset: 0; opacity: 1; }
      86% { stroke-dashoffset: 0; opacity: 1; }
      96% { stroke-dashoffset: 420; opacity: 0.2; }
      100% { stroke-dashoffset: 420; opacity: 0.2; }
    }
    @media (prefers-reduced-motion: reduce) {
      .sq, .fade-in, .branch-line {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
        stroke-dashoffset: 0 !important;
      }
    }
  `;
}

export function wrapSvg({ width, height, title, palette, fontFaceCss, body }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>${baseSvgStyles(fontFaceCss)}</style>
  <rect x="0" y="0" width="${width}" height="${height}" rx="16" fill="${palette.background}" />
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="15" fill="none" stroke="${palette.border}" stroke-width="2" />
  ${body}
</svg>
`;
}

export function renderCardHeader(label, badge, width, palette) {
  const badgeMarkup = badge
    ? `<rect x="${width - 210}" y="22" width="182" height="24" rx="6" fill="${palette.surfaceAlt}" stroke="${palette.accent}" stroke-width="1" />
       <text class="mono" x="${width - 119}" y="38" text-anchor="middle" font-size="11" font-weight="700" fill="${palette.accent}">${escapeXml(badge)}</text>`
    : '';

  return `
    <rect x="28" y="26" width="12" height="12" rx="2" fill="${palette.accent}" />
    <rect x="44" y="26" width="12" height="12" rx="2" fill="${palette.levels[2]}" />
    <text class="mono" x="68" y="37" font-size="14" font-weight="700" letter-spacing="1.4" fill="${palette.muted}">${escapeXml(label)}</text>
    ${badgeMarkup}
    <line x1="28" y1="54" x2="${width - 28}" y2="54" stroke="${palette.border}" stroke-width="1" />
  `;
}
