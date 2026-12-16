import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildAvatarGrid,
  buildSubsetFontCss,
  escapeXml,
  getIconPath,
  renderCardHeader,
  renderPixelWord,
  wrapSvg,
  wrapText
} from './svg-utils.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'profile-data.json');
const AVATAR_PATH = path.join(__dirname, 'data', 'avatar.png');
const CARDS_DIR = path.join(__dirname, 'cards');

export function projectSlug(repoName) {
  return repoName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function renderHeaderCard(config, data, palette, fontFaceCss) {
  const width = 1280;
  const height = 420;
  const avatarGrid = await buildAvatarGrid(AVATAR_PATH, palette, 56, 50, 7, 1);
  const pixelName = renderPixelWord(config.profile.name, 436, 86, 13, 3, palette.text, palette.accent);

  // Subtle decorative pixel corner bars
  const cornerSquares = [];
  for (let i = 0; i < 12; i += 1) {
    const x = 436 + i * 18;
    const fill = palette.levels[i % 5];
    const delay = (0.2 + i * 0.06).toFixed(2);
    cornerSquares.push(`<rect class="sq" x="${x}" y="330" width="12" height="12" rx="2" fill="${fill}" style="animation-delay:${delay}s" />`);
  }

  const body = `
    <rect x="44" y="38" width="343" height="343" rx="12" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1.5" />
    ${avatarGrid}
    ${pixelName}
    <text class="sans fade-in" x="436" y="244" font-size="22" font-weight="700" fill="${palette.text}" style="animation-delay:0.45s">${escapeXml(config.profile.role)}</text>
    <rect class="sq" x="436" y="268" width="12" height="12" rx="2" fill="${palette.accent}" style="animation-delay:0.55s" />
    <text class="mono fade-in" x="458" y="279" font-size="16" fill="${palette.muted}" style="animation-delay:0.55s">${escapeXml(config.profile.location)}  |  @${escapeXml(config.profile.username)}</text>
    ${cornerSquares.join('\n    ')}
    <text class="mono fade-in" x="1228" y="341" text-anchor="end" font-size="13" fill="${palette.muted}" style="animation-delay:0.8s">PIXEL PROFILE // CONTRIBUTION EDITION</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `${config.profile.name} - ${config.profile.role}`,
    palette,
    fontFaceCss,
    body
  });
}

function renderAboutCard(config, palette, fontFaceCss) {
  const width = 1280;
  const height = 310;
  const header = renderCardHeader('ABOUT // GIT LOG', 'BRANCH: MAIN', width, palette);
  const items = config.about;
  const lineStartY = 92;
  const stepY = 52;

  const rows = items.map((item, idx) => {
    const y = lineStartY + idx * stepY;
    const delay = (0.2 + idx * 0.22).toFixed(2);
    const nodeColor = idx === 0 ? palette.accent : palette.levels[3 - (idx % 2)];
    return `
      <rect class="sq" x="56" y="${y - 8}" width="16" height="16" rx="3" fill="${nodeColor}" style="animation-delay:${delay}s" />
      <rect class="fade-in" x="92" y="${y - 12}" width="84" height="24" rx="5" fill="${palette.surfaceAlt}" style="animation-delay:${delay}s" />
      <text class="mono fade-in" x="134" y="${y + 4}" text-anchor="middle" font-size="13" font-weight="700" fill="${palette.accent}" style="animation-delay:${delay}s">${escapeXml(item.hash)}</text>
      <rect class="fade-in" x="190" y="${y - 12}" width="96" height="24" rx="5" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1" style="animation-delay:${delay}s" />
      <text class="mono fade-in" x="238" y="${y + 4}" text-anchor="middle" font-size="12" fill="${palette.muted}" style="animation-delay:${delay}s">${escapeXml(item.branch)}</text>
      <text class="sans fade-in" x="304" y="${y + 5}" font-size="16" fill="${palette.text}" style="animation-delay:${delay}s">${escapeXml(item.message)}</text>
    `;
  });

  const body = `
    ${header}
    <line class="branch-line" x1="64" y1="${lineStartY}" x2="64" y2="${lineStartY + (items.length - 1) * stepY}" stroke="${palette.accent}" stroke-width="3" stroke-linecap="round" />
    ${rows.join('\n    ')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'About SAJIT - Git Log Timeline',
    palette,
    fontFaceCss,
    body
  });
}

function renderTechStackCard(config, palette, fontFaceCss) {
  const width = 1280;
  const cols = 8;
  const tileW = 140;
  const tileH = 92;
  const gapX = 14;
  const gapY = 16;
  const startX = 30;
  const startY = 76;
  const rowsCount = Math.ceil(config.techStack.length / cols);
  const height = startY + rowsCount * tileH + (rowsCount - 1) * gapY + 32;
  const header = renderCardHeader('TECH STACK // MODULES', `${config.techStack.length} TECHNOLOGIES`, width, palette);

  const tiles = config.techStack.map((tech, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const x = startX + col * (tileW + gapX);
    const y = startY + row * (tileH + gapY);
    const delay = (0.08 + idx * 0.06).toFixed(2);
    const iconPath = getIconPath(tech.slug);
    const iconColor = idx % 3 === 0 ? palette.accent : palette.text;

    return `
      <g class="sq" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1.2" />
        <rect x="${x + 10}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${palette.levels[(idx % 4) + 1]}" />
        <g transform="translate(${x + tileW / 2 - 14}, ${y + 18}) scale(1.16)">
          <path d="${iconPath}" fill="${iconColor}" />
        </g>
        <text class="mono" x="${x + tileW / 2}" y="${y + 74}" text-anchor="middle" font-size="13" font-weight="700" fill="${palette.text}">${escapeXml(tech.name)}</text>
      </g>
    `;
  });

  const body = `
    ${header}
    ${tiles.join('\n    ')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Tech Stack - 8 Tiles Per Row',
    palette,
    fontFaceCss,
    body
  });
}

function renderStatsCard(data, palette, fontFaceCss) {
  const width = 620;
  const height = 320;
  const badge = data.isSampleData ? data.sampleNotice : 'LIVE GRAPHQL';
  const header = renderCardHeader('GITHUB STATS', badge, width, palette);

  const metrics = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.pullRequests },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repositories }
  ];

  const maxVal = Math.max(1, ...metrics.map((m) => m.value));
  const maxSquares = 8;
  const colW = 104;
  const startX = 48;
  const baseY = 252;

  const towers = metrics.map((metric, idx) => {
    const cx = startX + idx * colW + colW / 2;
    const activeCount = Math.max(1, Math.round((metric.value / maxVal) * maxSquares));
    const squares = [];
    for (let s = 0; s < maxSquares; s += 1) {
      const sy = baseY - (s + 1) * 18;
      const isActive = s < activeCount;
      const levelIdx = isActive ? Math.min(4, Math.floor((s / maxSquares) * 4) + 1) : 0;
      const delay = (0.12 + idx * 0.1 + s * 0.05).toFixed(2);
      squares.push(
        `<rect class="sq" x="${cx - 16}" y="${sy}" width="32" height="14" rx="3" fill="${palette.levels[levelIdx]}" style="animation-delay:${delay}s" />`
      );
    }

    return `
      ${squares.join('\n      ')}
      <text class="mono fade-in" x="${cx}" y="94" text-anchor="middle" font-size="18" font-weight="700" fill="${palette.accent}" style="animation-delay:${(0.2 + idx * 0.1).toFixed(2)}s">${escapeXml(metric.value)}</text>
      <text class="mono fade-in" x="${cx}" y="278" text-anchor="middle" font-size="13" fill="${palette.text}" style="animation-delay:${(0.2 + idx * 0.1).toFixed(2)}s">${escapeXml(metric.label)}</text>
    `;
  });

  const body = `
    ${header}
    ${towers.join('\n    ')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'GitHub Stats - Contribution Towers',
    palette,
    fontFaceCss,
    body
  });
}

function renderLanguagesCard(data, palette, fontFaceCss) {
  const width = 620;
  const height = 320;
  const badge = data.dataSource === 'github-graphql' ? 'BYTE RATIO' : 'REPO RATIO';
  const header = renderCardHeader('LANGUAGES // 10x10', badge, width, palette);

  const topLangs = data.languages.slice(0, 4);
  const otherPct = Math.max(
    0,
    Number((100 - topLangs.reduce((sum, l) => sum + l.percentage, 0)).toFixed(1))
  );
  const displayLangs = [...topLangs];
  if (otherPct > 0.2) {
    displayLangs.push({ name: 'Other', percentage: otherPct });
  }

  // Allocate 100 cells proportionally
  const cellColors = [];
  const langPalette = [palette.accent, palette.levels[3], palette.levels[2], palette.levels[1], palette.surfaceAlt];
  displayLangs.forEach((lang, idx) => {
    const count = Math.round(lang.percentage);
    for (let i = 0; i < count && cellColors.length < 100; i += 1) {
      cellColors.push(langPalette[idx % langPalette.length]);
    }
  });
  while (cellColors.length < 100) {
    cellColors.push(palette.levels[0]);
  }

  const gridSquares = [];
  const startX = 36;
  const startY = 76;
  const cellSize = 18;
  const gap = 4;
  for (let r = 0; r < 10; r += 1) {
    for (let c = 0; c < 10; c += 1) {
      const idx = r * 10 + c;
      const x = startX + c * (cellSize + gap);
      const y = startY + r * (cellSize + gap);
      const delay = (0.05 + (r + c) * 0.03).toFixed(2);
      gridSquares.push(
        `<rect class="sq" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3" fill="${cellColors[idx]}" style="animation-delay:${delay}s" />`
      );
    }
  }

  const legend = displayLangs.map((lang, idx) => {
    const y = 92 + idx * 40;
    const delay = (0.2 + idx * 0.1).toFixed(2);
    const color = langPalette[idx % langPalette.length];
    return `
      <rect class="sq" x="292" y="${y}" width="16" height="16" rx="3" fill="${color}" style="animation-delay:${delay}s" />
      <text class="sans fade-in" x="320" y="${y + 13}" font-size="15" font-weight="700" fill="${palette.text}" style="animation-delay:${delay}s">${escapeXml(lang.name)}</text>
      <text class="mono fade-in" x="584" y="${y + 13}" text-anchor="end" font-size="14" fill="${palette.muted}" style="animation-delay:${delay}s">${escapeXml(lang.percentage)}%</text>
    `;
  });

  const body = `
    ${header}
    ${gridSquares.join('\n    ')}
    ${legend.join('\n    ')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Languages - 10x10 Contribution Grid',
    palette,
    fontFaceCss,
    body
  });
}

function renderContributionsCard(data, palette, fontFaceCss) {
  const width = 1280;
  const height = 300;
  const badge = data.isSampleData ? data.sampleNotice : `${data.contributions.totalContributions} TOTAL`;
  const header = renderCardHeader('CONTRIBUTION GRAPH // 52 WEEKS', badge, width, palette);

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4
  };

  const weeks = data.contributions.weeks.slice(-53);
  const cellSize = 15;
  const gap = 4;
  const startX = 136;
  const startY = 80;

  const squares = [];
  weeks.forEach((week, wIdx) => {
    week.contributionDays.slice(0, 7).forEach((day, dIdx) => {
      const level = levelMap[day.contributionLevel] ?? 0;
      const x = startX + wIdx * (cellSize + gap);
      const y = startY + dIdx * (cellSize + gap);
      const delay = (0.04 + wIdx * 0.015 + dIdx * 0.02).toFixed(2);
      squares.push(
        `<rect class="sq" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3" fill="${palette.levels[level]}" style="animation-delay:${delay}s" />`
      );
    });
  });

  const dayLabels = [
    { label: 'Mon', row: 1 },
    { label: 'Wed', row: 3 },
    { label: 'Fri', row: 5 }
  ].map(
    (d) => `<text class="mono" x="92" y="${startY + d.row * (cellSize + gap) + 12}" font-size="12" fill="${palette.muted}">${d.label}</text>`
  );

  const footerY = 262;
  const body = `
    ${header}
    ${dayLabels.join('\n    ')}
    ${squares.join('\n    ')}
    <text class="mono fade-in" x="136" y="${footerY}" font-size="14" font-weight="700" fill="${palette.text}" style="animation-delay:0.4s">Total: <tspan fill="${palette.accent}">${escapeXml(data.contributions.totalContributions)}</tspan></text>
    <text class="mono fade-in" x="420" y="${footerY}" font-size="14" font-weight="700" fill="${palette.text}" style="animation-delay:0.5s">Current Streak: <tspan fill="${palette.accent}">${escapeXml(data.contributions.currentStreak)} days</tspan></text>
    <text class="mono fade-in" x="740" y="${footerY}" font-size="14" font-weight="700" fill="${palette.text}" style="animation-delay:0.6s">Longest Streak: <tspan fill="${palette.accent}">${escapeXml(data.contributions.longestStreak)} days</tspan></text>
    <text class="mono fade-in" x="1142" y="${footerY}" text-anchor="end" font-size="12" fill="${palette.muted}" style="animation-delay:0.7s">${data.isSampleData ? 'Sample placeholder' : 'Live GitHub data'}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: 'Full-Year Contribution Graph',
    palette,
    fontFaceCss,
    body
  });
}

function renderProjectCard(project, liveRepo, idx, palette, fontFaceCss) {
  const width = 620;
  const height = 250;
  const lang = liveRepo?.language || project.language || 'Code';
  const desc = liveRepo?.description || project.description;
  const stars = liveRepo?.stars ?? 0;
  const forks = liveRepo?.forks ?? 0;
  const topics = (liveRepo?.languages?.length ? liveRepo.languages : [lang]).slice(0, 3);

  const header = renderCardHeader(`PROJECT // 0${idx + 1}`, lang.toUpperCase(), width, palette);
  const lines = wrapText(desc, 56, 3);

  const descMarkup = lines.map(
    (line, lIdx) => `<text class="sans fade-in" x="32" y="${124 + lIdx * 24}" font-size="15" fill="${palette.muted}" style="animation-delay:${(0.2 + lIdx * 0.08).toFixed(2)}s">${escapeXml(line)}</text>`
  );

  const techBadges = topics.map((t, tIdx) => {
    const bx = 32 + tIdx * 116;
    return `
      <rect class="sq" x="${bx}" y="200" width="106" height="24" rx="5" fill="${palette.surfaceAlt}" style="animation-delay:${(0.3 + tIdx * 0.08).toFixed(2)}s" />
      <text class="mono fade-in" x="${bx + 53}" y="216" text-anchor="middle" font-size="12" fill="${palette.text}" style="animation-delay:${(0.3 + tIdx * 0.08).toFixed(2)}s">${escapeXml(t)}</text>
    `;
  });

  const body = `
    ${header}
    <rect class="sq" x="32" y="74" width="14" height="14" rx="3" fill="${palette.accent}" style="animation-delay:0.1s" />
    <text class="mono fade-in" x="56" y="88" font-size="22" font-weight="700" fill="${palette.text}" style="animation-delay:0.15s">${escapeXml(project.repo)}</text>
    ${descMarkup.join('\n    ')}
    ${techBadges.join('\n    ')}
    <text class="mono fade-in" x="588" y="216" text-anchor="end" font-size="13" fill="${palette.muted}" style="animation-delay:0.45s">★ ${stars}  ⑂ ${forks}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `Project ${project.repo}`,
    palette,
    fontFaceCss,
    body
  });
}

function renderSocialCard(config, palette, fontFaceCss) {
  const width = 1280;
  const height = 190;
  const header = renderCardHeader('SOCIAL LINKS // CONNECT', 'CONFIGURABLE', width, palette);
  const cardW = 290;
  const gap = 20;
  const startX = 30;

  const items = config.socials.map((s, idx) => {
    const x = startX + idx * (cardW + gap);
    const delay = (0.15 + idx * 0.1).toFixed(2);
    const iconPath = getIconPath(s.slug);
    const configured = Boolean(s.url);
    const accent = configured ? palette.accent : palette.muted;

    return `
      <g class="sq" style="animation-delay:${delay}s">
        <rect x="${x}" y="74" width="${cardW}" height="86" rx="10" fill="${palette.surface}" stroke="${configured ? palette.accent : palette.border}" stroke-width="1.4" />
        <g transform="translate(${x + 20}, 103) scale(1.15)">
          <path d="${iconPath}" fill="${accent}" />
        </g>
        <text class="sans" x="${x + 62}" y="110" font-size="16" font-weight="700" fill="${palette.text}">${escapeXml(s.platform)}</text>
        <text class="mono" x="${x + 62}" y="134" font-size="12" fill="${configured ? palette.accent : palette.muted}">${escapeXml(s.label)}</text>
      </g>
    `;
  });

  const body = `
    ${header}
    ${items.join('\n    ')}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Social Links',
    palette,
    fontFaceCss,
    body
  });
}

function renderFooterCard(config, palette, fontFaceCss) {
  const width = 1280;
  const height = 185;
  const progressSquares = [];
  for (let i = 0; i < 20; i += 1) {
    const x = 44 + i * 20;
    const delay = (0.4 + i * 0.08).toFixed(2);
    const fill = i === 19 ? palette.accent : palette.levels[(i % 4) + 1];
    progressSquares.push(`<rect class="sq" x="${x}" y="108" width="14" height="14" rx="3" fill="${fill}" style="animation-delay:${delay}s" />`);
  }

  const body = `
    <rect x="28" y="20" width="1224" height="145" rx="10" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1.2" />
    <rect x="44" y="34" width="10" height="10" rx="2" fill="${palette.accent}" />
    <rect x="60" y="34" width="10" height="10" rx="2" fill="${palette.levels[2]}" />
    <rect x="76" y="34" width="10" height="10" rx="2" fill="${palette.levels[1]}" />
    <text class="mono" x="102" y="43" font-size="12" fill="${palette.muted}">terminal — ${escapeXml(config.profile.username)}/profile</text>
    <line x1="28" y1="56" x2="1252" y2="56" stroke="${palette.border}" stroke-width="1" />
    <text class="mono fade-in" x="44" y="88" font-size="16" font-weight="700" fill="${palette.text}" style="animation-delay:0.15s"><tspan fill="${palette.accent}">$</tspan> git push origin main</text>
    ${progressSquares.join('\n    ')}
    <text class="mono fade-in" x="44" y="148" font-size="15" font-weight="700" fill="${palette.accent}" style="animation-delay:2.1s">Everything up-to-date</text>
    <text class="mono fade-in" x="1228" y="148" text-anchor="end" font-size="12" fill="${palette.muted}" style="animation-delay:2.2s">SAJIT // ${escapeXml(config.profile.location)}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: 'Terminal Footer - git push origin main',
    palette,
    fontFaceCss,
    body
  });
}

async function main() {
  await fs.mkdir(CARDS_DIR, { recursive: true });
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));

  // Collect all text used across cards so subset-font produces a minimal WOFF2
  const allText = [
    config.profile.name,
    config.profile.username,
    config.profile.location,
    config.profile.role,
    ...config.about.map((a) => `${a.hash} ${a.branch} ${a.message}`),
    ...config.techStack.map((t) => t.name),
    ...config.projects.map((p) => `${p.repo} ${p.description} ${p.language}`),
    ...config.socials.map((s) => `${s.platform} ${s.label}`),
    'Everything up-to-date git push origin main SAMPLE DATA (no GITHUB_TOKEN)'
  ].join(' ');

  const fontFaceCss = await buildSubsetFontCss(allText);
  const repoMap = new Map(data.repositories.map((r) => [r.name.toLowerCase(), r]));
  const writtenFiles = [];

  for (const mode of ['light', 'dark']) {
    const palette = config.theme[mode];

    const outputs = [
      [`header-${mode}.svg`, await renderHeaderCard(config, data, palette, fontFaceCss)],
      [`about-${mode}.svg`, renderAboutCard(config, palette, fontFaceCss)],
      [`tech-stack-${mode}.svg`, renderTechStackCard(config, palette, fontFaceCss)],
      [`stats-${mode}.svg`, renderStatsCard(data, palette, fontFaceCss)],
      [`languages-${mode}.svg`, renderLanguagesCard(data, palette, fontFaceCss)],
      [`contributions-${mode}.svg`, renderContributionsCard(data, palette, fontFaceCss)],
      [`social-${mode}.svg`, renderSocialCard(config, palette, fontFaceCss)],
      [`footer-${mode}.svg`, renderFooterCard(config, palette, fontFaceCss)]
    ];

    for (let i = 0; i < config.projects.length; i += 1) {
      const proj = config.projects[i];
      const liveRepo = repoMap.get(proj.repo.toLowerCase());
      outputs.push([
        `project-${projectSlug(proj.repo)}-${mode}.svg`,
        renderProjectCard(proj, liveRepo, i, palette, fontFaceCss)
      ]);
    }

    for (const [filename, svg] of outputs) {
      const target = path.join(CARDS_DIR, filename);
      await fs.writeFile(target, svg, 'utf8');
      writtenFiles.push(filename);
    }
  }

  console.log(`Generated ${writtenFiles.length} SVG cards in ${path.relative(ROOT_DIR, CARDS_DIR)}`);
}

main().catch((err) => {
  console.error('render.mjs failed:', err.message);
  process.exitCode = 1;
});
