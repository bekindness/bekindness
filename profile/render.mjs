import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
const output = resolve(root, 'profile/cards');
const dataPath = resolve(root, 'profile/data/github.json');
const supplied = existsSync(dataPath) ? JSON.parse(await readFile(dataPath, 'utf8')) : null;
const data = supplied ?? sampleData();
const validateOnly = process.argv.includes('--validate');
await mkdir(output, { recursive: true });
const faceLevels = await makeFaceLevels();

const fontPath = resolve(root, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2');
let fontData = '';
if (existsSync(fontPath)) {
  const font = await subsetFont(
    await readFile(fontPath),
    [...new Set(`${config.name} ${config.role} ${config.location} ${config.building} ${config.learning} ${config.shipped} ${config.started} ${config.stack.join(' ')} ${config.projects.map((p) => `${p.name} ${p.description} ${p.tags.join(' ')}`).join(' ')} 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_.:()/#>`)].join(''),
    { targetFormat: 'woff2' }
  );
  fontData = `@font-face{font-family:JB;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');font-weight:400}`;
}

const themes = { light: config.palette.light, dark: config.palette.dark };
const cards = [
  ['header', 1280, 420, renderHeader],
  ['about', 1280, 300, renderAbout],
  ['stack', 1280, 300, renderStack],
  ['stats', 630, 360, renderStats],
  ['languages', 630, 360, renderLanguages],
  ['streak', 1280, 360, renderStreak],
  ['projects-heading', 1280, 120, renderProjectsHeading],
  ...config.projects.map((project, index) => [`project-${index + 1}`, 630, 250, (theme) => renderProject(theme, project)]),
  ['links-heading', 1280, 90, (theme) => text('LINKS', 38, 52, 22)],
  ...config.links.map((link, index) => [`link-${index + 1}`, 300, 100, (theme) => renderLink(theme, link)]),
  ['footer', 1280, 150, renderFooter]
];

if (!validateOnly) {
  for (const [name, width, height, renderer] of cards) {
    for (const [mode, theme] of Object.entries(themes)) {
      await writeFile(resolve(output, `${name}-${mode}.svg`), svg(width, height, theme, renderer(theme)));
    }
  }
  await writeFile(resolve(root, 'README.md'), readme());
  console.log(`Rendered ${cards.length * 2} SVG cards and README.md.`);
} else {
  const files = (await import('node:fs/promises')).readdir(output).then((list) => list.filter((file) => file.endsWith('.svg')));
  const list = await files;
  for (const file of list) {
    const content = await readFile(resolve(output, file), 'utf8');
    if (!content.startsWith('<svg') || !content.includes('</svg>')) throw new Error(`Invalid SVG: ${file}`);
  }
  console.log(`Validated ${list.length} SVG cards.`);
}

function svg(width, height, theme, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${fontData}.bg{fill:${theme.card}}.border{stroke:${theme.border}}.text{fill:${theme.text}}.muted{fill:${theme.muted}}.mono{font-family:JB,monospace}.sq{animation:pop 12s infinite;transform-box:fill-box;transform-origin:center}.sweep{animation:sweep 12s infinite}@keyframes pop{0%,8%{opacity:0;transform:scale(.3)}18%,88%{opacity:1;transform:scale(1)}96%,100%{opacity:0;transform:scale(.3)} }@keyframes sweep{0%,35%{transform:translateX(-150px);opacity:0}45%{opacity:.45}60%,100%{transform:translateX(900px);opacity:0}}@media(prefers-reduced-motion:reduce){.sq,.sweep{animation:none;opacity:1;transform:none}}</style><rect class="bg border" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="18" stroke-width="2"/>${body}</svg>`;
}

function text(value, x, y, size = 16, cls = 'text', weight = 400) {
  return `<text x="${x}" y="${y}" class="${cls} mono" font-size="${size}" font-weight="${weight}">${escape(value)}</text>`;
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

function wrapText(value, maxChars) {
  const words = String(value).trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function grid(x, y, cols, rows, size, gap, theme, values = [], offset = 0) {
  let out = '';
  for (let i = 0; i < cols * rows; i++) {
    const level = values[i] ?? (i % 5 === 0 ? 1 : 0);
    out += `<rect class="sq" style="animation-delay:${(offset + i) * 22}ms" x="${x + (i % cols) * (size + gap)}" y="${y + Math.floor(i / cols) * (size + gap)}" width="${size}" height="${size}" rx="${Math.min(3, size / 4)}" fill="${theme.squares[level]}"/>`;
  }
  return out;
}

function label(value, x, y, theme) {
  return text(value, x, y, 12, 'muted');
}

async function makeFaceLevels() {
  try {
    const photoPath = config.photo || 'profile/avatar.jpg';
    const source = photoPath.startsWith('http')
      ? Buffer.from(await (await fetch(photoPath)).arrayBuffer())
      : await readFile(resolve(root, photoPath));

    const { data: pixels } = await sharp(source)
      .resize(40, 40, { fit: 'cover', position: 'top' })
      .grayscale()
      .normalize()
      .gamma(1.15)
      .sharpen()
      .raw()
      .toBuffer({ resolveWithObject: true });

    return [...pixels].map((pixel) => {
      if (pixel > 220) return 0;
      if (pixel > 185) return 1;
      if (pixel > 140) return 2;
      if (pixel > 90) return 3;
      return 4;
    });
  } catch {
    return Array.from({ length: 1600 }, () => 0);
  }
}

function sampleData() {
  const days = Array.from({ length: 371 }, (_, i) => ({
    date: new Date(Date.now() - (370 - i) * 86400000).toISOString().slice(0, 10),
    contributionCount: i % 11 === 0 ? 0 : i % 5
  }));
  return {
    sample: true,
    profile: { followers: 0, repos: 0, stars: 0 },
    stats: { commits: 0, prs: 0, issues: 0, stars: 0, repos: 0 },
    languages: {},
    contributions: { total: 0, days, currentStreak: 0, longestStreak: 0, longestStart: '', longestEnd: '' }
  };
}

function sampleBadge(theme) {
  return data.sample
    ? `<rect x="1080" y="24" width="170" height="26" rx="13" fill="${theme.squares[1]}"/><text x="1095" y="42" class="text mono" font-size="11">Sample data</text>`
    : '';
}

function renderHeader(theme) {
  const name = config.name.toUpperCase();
  const roleLines = wrapText(config.role, 68).slice(0, 2);
  const roleSvg = roleLines
    .map((line, idx) => text(line, 430, 276 + idx * 20, 14, 'muted'))
    .join('');
  const locationY = 276 + roleLines.length * 20 + 12;

  const bannerValues = Array.from({ length: 245 }, (_, i) => {
    const col = i % 35;
    const row = Math.floor(i / 35);
    if (row === 0 || row === 6) return col % 4 === 0 ? 2 : 0;
    if (col % 5 === 0 && row % 2 === 1) return 3;
    if ((col + row) % 7 === 0) return 2;
    return (i * 13) % 11 === 0 ? 1 : 0;
  });

  return `${sampleBadge(theme)}${grid(40, 50, 40, 40, 7, 1, theme, faceLevels, 0)}<rect x="370" y="48" width="850" height="312" rx="14" fill="${theme.card}" opacity=".85"/>${grid(430, 72, 35, 7, 15, 4, theme, bannerValues, 25)}<rect class="sweep" x="430" y="68" width="20" height="130" fill="${theme.squares[3]}" opacity=".18"/>${text(name, 430, 236, 44, 'text', 400)}${roleSvg}${text(`⌖ ${config.location}`, 430, locationY, 14, 'muted')}`;
}

function renderAbout(theme) {
  const lines = [
    ['a91f2d', 'feat: build practical applications', '2024-06-01'],
    ['b73ca1', 'learn: explore full-stack development', '2024-08-14'],
    ['c42e90', 'ship: smart monitoring system', '2025-01-20'],
    ['d10b8e', 'docs: create my GitHub portfolio', '2025-03-10']
  ];
  return `${text('ABOUT ME  $ git log --graph --oneline', 38, 42, 18, 'text', 400)}${lines.map((line, i) => `${text('│', 52, 86 + i * 48, 18, 'muted')}<circle cx="72" cy="${80 + i * 48}" r="6" fill="${theme.squares[3]}"/>${text(line[0], 95, 86 + i * 48, 14, 'muted')}${text(`${line[1]}${i === 0 ? ' (HEAD -> main)' : ''}`, 175, 86 + i * 48, 14)}${text(line[2], 1020, 86 + i * 48, 13, 'muted')}`).join('')}`;
}

function renderStack(theme) {
  return `${text('STACK', 38, 42, 18)}${config.stack.map((item, i) => {
    const x = 38 + (i % 8) * 153;
    const y = 70 + Math.floor(i / 8) * 105;
    return `<g class="sq" style="animation-delay:${i * 100}ms"><rect x="${x}" y="${y}" width="136" height="82" rx="10" fill="${theme.squares[i % 3]}" opacity=".35"/><text x="${x + 12}" y="${y + 34}" class="text mono" font-size="15">${escape(item)}</text><text x="${x + 12}" y="${y + 60}" class="muted mono" font-size="11">${i % 2 ? 'toolkit' : 'language'}</text></g>`;
  }).join('')}`;
}

function renderStats(theme) {
  const stats = [['commits', data.stats.commits], ['PRs', data.stats.prs], ['issues', data.stats.issues], ['stars', data.stats.stars], ['repos', data.stats.repos]];
  return `${sampleBadge(theme)}${text('STATS', 30, 40, 18)}${stats.map(([name, value], i) => {
    const h = value ? Math.max(20, Math.log10(value + 1) * 90) : 20;
    const x = 36 + i * 115;
    return `${text(String(value), x, 80 + 170 - h, 18)}${Array.from({ length: Math.max(1, Math.round(h / 14)) }, (_, j) => `<rect class="sq" style="animation-delay:${j * 80 + i * 120}ms" x="${x}" y="${100 + 170 - j * 14}" width="70" height="10" rx="3" fill="${theme.squares[(j % 4) + 1]}"/>`).join('')}${label(name, x, 300, theme)}`;
  }).join('')}`;
}

function renderLanguages(theme) {
  const entries = Object.entries(data.languages ?? {});
  const total = entries.reduce((sum, [, size]) => sum + size, 0);
  const shown = entries.length ? entries.slice(0, 5).map(([name, size]) => [name, Math.round((size / total) * 100)]) : [['No fetched languages', 0]];
  const vals = Array.from({ length: 100 }, (_, i) => (i < shown.reduce((sum, [, percent]) => sum + percent, 0) ? (i < shown[0][1] ? 4 : i < shown[0][1] + (shown[1]?.[1] ?? 0) ? 3 : 2) : 0));
  return `${sampleBadge(theme)}${text('LANGUAGES', 30, 40, 18)}${grid(32, 62, 10, 10, 23, 3, theme, vals, 4)}${shown.map(([name, percent], i) => text(`${name} ${percent}%`, 335, 92 + i * 38, 13, i < 4 ? 'text' : 'muted')).join('')}`;
}

function renderStreak(theme) {
  const days = data.contributions.days.slice(-371);
  const vals = days.map((d) => (d.contributionCount ? Math.min(4, d.contributionCount) : 0));
  return `${sampleBadge(theme)}${text('STREAK', 38, 42, 18)}${grid(40, 68, 53, 7, 13, 3, theme, vals, 2)}${text(`Total contributions  ${data.contributions.total}`, 850, 105, 16)}${text(`Current streak     ${data.contributions.currentStreak} days`, 850, 150, 16)}${text(`Longest streak     ${data.contributions.longestStreak} days`, 850, 195, 16)}${label(`${data.contributions.longestStart || 'n/a'} → ${data.contributions.longestEnd || 'n/a'}`, 850, 225, theme)}`;
}

function renderProjectsHeading(theme) {
  return `${text('PROJECTS', 38, 48, 22)}${text('A few practical systems built while learning by doing.', 38, 82, 15, 'muted')}`;
}

function renderProject(theme, project) {
  return `<circle cx="40" cy="48" r="7" fill="${theme.squares[3]}"/>${text(project.name, 60, 54, 18)}${text(project.description, 38, 96, 13, 'muted')}${project.tags.map((tag, i) => `<rect x="38" y="${135 + i * 28}" width="${tag.length * 8 + 24}" height="21" rx="10" fill="${theme.squares[1]}"/><text x="50" y="${150 + i * 28}" class="text mono" font-size="11">${escape(tag)}</text>`).join('')}${label(project.language, 480, 54, theme)}`;
}

function icon(name, theme) {
  if (name === 'mail') return `<path d="M4 5h16v14H4zM4 6l8 6 8-6" fill="none" stroke="${theme.text}" stroke-width="1.5"/>`;
  const key = `si${name[0].toUpperCase()}${name.slice(1)}`;
  const iconData = icons[key];
  return iconData ? `<path d="${iconData.path}" fill="${theme.text}" transform="scale(.7) translate(5 5)"/>` : '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor"/>';
}

function renderLink(theme, link) {
  return `<rect x="18" y="18" width="264" height="64" rx="14" fill="${theme.squares[1]}"/><svg x="34" y="38" width="24" height="24" viewBox="0 0 24 24">${icon(link.icon, theme)}</svg>${text(link.label, 72, 61, 15)}`;
}

function renderFooter(theme) {
  return `${text('$ git push origin main', 38, 48, 18)}${grid(38, 72, 48, 1, 10, 4, theme, Array.from({ length: 48 }, (_, i) => (i < 38 ? 4 : 0)), 6)}${text('Everything up-to-date', 38, 125, 14, 'muted')}`;
}

function readme() {
  const picture = (name, width, alt) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${alt}"></picture>`;
  return `# ${config.name}\n\n${picture('header', '100%', `${config.name} profile header`)}\n\n${picture('about', '100%', 'About me git log card')}\n\n${picture('stack', '100%', 'Technology stack card')}\n\n<div align="center">\n${picture('stats', '49%', 'GitHub statistics card')} ${picture('languages', '49%', 'Programming languages card')}\n</div>\n\n${picture('streak', '100%', 'Contribution streak card')}\n\n${picture('projects-heading', '100%', 'Projects heading card')}\n\n<div align="center">\n${config.projects.map((p, i) => `<a href="https://github.com/${config.username}/${p.name.replaceAll(' ', '-')}">${picture(`project-${i + 1}`, '49%', `${p.name} project card`)}</a>`).join(' ')}\n</div>\n\n<div align="center">\n${config.links.map((link, i) => `<a href="${link.url}">${picture(`link-${i + 1}`, '23%', `${link.label} link`)}</a>`).join(' ')}\n</div>\n\n${picture('footer', '100%', 'Git push footer card')}\n`;
}
