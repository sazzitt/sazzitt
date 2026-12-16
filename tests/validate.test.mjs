import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CARDS_DIR = path.join(ROOT_DIR, 'profile', 'cards');

test('package.json uses ESM and pinned dependencies', async () => {
  const pkg = JSON.parse(await fs.readFile(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  assert.equal(pkg.type, 'module');
  for (const dep of ['sharp', 'simple-icons', 'subset-font']) {
    const ver = pkg.dependencies[dep];
    assert.ok(ver, `Missing dependency ${dep}`);
    assert.match(ver, /^\d+\.\d+\.\d+$/, `Dependency ${dep} must be pinned exact semver, got ${ver}`);
  }
});

test('all generated SVG cards are valid, animated, accessible, and JS-free', async () => {
  const files = (await fs.readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg'));
  assert.equal(files.length, 28, `Expected 28 SVG cards, found ${files.length}`);

  for (const file of files) {
    const svg = await fs.readFile(path.join(CARDS_DIR, file), 'utf8');
    assert.match(svg, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(svg, /<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /<\/svg>\s*$/);
    assert.match(svg, /<title>[^<]+<\/title>/);
    assert.match(svg, /@keyframes\s+sqCycle/);
    assert.match(svg, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.equal(/<script/i.test(svg), false, `${file} must not contain <script>`);
    assert.equal(/javascript:/i.test(svg), false, `${file} must not contain javascript:`);

    // Verify librsvg / sharp can parse the SVG without error
    const meta = await sharp(Buffer.from(svg)).metadata();
    assert.equal(meta.format, 'svg');
    assert.ok(meta.width > 0 && meta.height > 0);
  }

  for (const mode of ['light', 'dark']) {
    const header = await fs.readFile(path.join(CARDS_DIR, `header-${mode}.svg`), 'utf8');
    assert.match(header, /width="1280" height="420"/);
  }
});

test('README.md references existing cards, uses picture elements, and has no JS', async () => {
  const readme = await fs.readFile(path.join(ROOT_DIR, 'README.md'), 'utf8');
  assert.equal(/<script/i.test(readme), false);

  const srcMatches = [...readme.matchAll(/srcset="\.\/(profile\/cards\/[^"]+)"/g)];
  assert.ok(srcMatches.length >= 28, 'README should reference all light/dark card variants');

  for (const match of srcMatches) {
    const target = path.join(ROOT_DIR, match[1]);
    await assert.doesNotReject(() => fs.access(target), `Missing referenced card: ${match[1]}`);
  }

  const imgMatches = [...readme.matchAll(/<img\b[^>]*>/g)];
  assert.ok(imgMatches.length >= 14);
  for (const img of imgMatches) {
    assert.match(img[0], /alt="[^"]+"/);
  }
});

test('sample data without GITHUB_TOKEN is clearly labelled in data and cards', async () => {
  const data = JSON.parse(
    await fs.readFile(path.join(ROOT_DIR, 'profile', 'data', 'profile-data.json'), 'utf8')
  );
  if (data.isSampleData) {
    assert.ok(data.sampleNotice && data.sampleNotice.includes('SAMPLE DATA'));
    for (const card of ['stats-light.svg', 'stats-dark.svg', 'contributions-light.svg', 'contributions-dark.svg']) {
      const svg = await fs.readFile(path.join(CARDS_DIR, card), 'utf8');
      assert.match(svg, /SAMPLE DATA \(no GITHUB_TOKEN\)/);
    }
  }
});

test('all six project links in README match config.json and sazzitt GitHub URLs', async () => {
  const config = JSON.parse(await fs.readFile(path.join(ROOT_DIR, 'profile', 'config.json'), 'utf8'));
  const readme = await fs.readFile(path.join(ROOT_DIR, 'README.md'), 'utf8');
  assert.equal(config.projects.length, 6);
  for (const proj of config.projects) {
    assert.equal(proj.url, `https://github.com/sazzitt/${proj.repo}`);
    assert.ok(readme.includes(`href="${proj.url}"`), `README missing link for ${proj.url}`);
  }
});

test('GitHub Actions workflow uses built-in GITHUB_TOKEN with contents write permission', async () => {
  const wf = await fs.readFile(path.join(ROOT_DIR, '.github', 'workflows', 'profile-cards.yml'), 'utf8');
  assert.match(wf, /contents:\s*write/);
  assert.match(wf, /GITHUB_TOKEN:\s*\$\{\{\s*secrets\.GITHUB_TOKEN\s*\}\}/);
});
