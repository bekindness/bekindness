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

async function makeFaceLevels() {
  try {
    const photoPath = config.photo || 'profile/avatar.jpg';
    const source = photoPath.startsWith('http')
      ? Buffer.from(await (await fetch(photoPath)).arrayBuffer())
      : await readFile(resolve(root, photoPath));

    const { data: pixels } = await sharp(source)
      .resize(40, 40, { fit: 'cover', position: 'attention' })
      .grayscale()
      .normalize()
      .linear(1.25, -12)
      .raw()
      .toBuffer({ resolveWithObject: true });

    return [...pixels].map((pixel) => {
      const level = Math.round((255 - pixel) / 52);
      return Math.max(0, Math.min(4, level));
    });
  } catch {
    return Array.from({ length: 1600 }, (_, i) =>
      i % 40 > 9 && i % 40 < 31 && Math.floor(i / 40) > 5 && Math.floor(i / 40) < 35
        ? (i + Math.floor(i / 40)) % 5
        : 0
    );
  }
}

function renderHeader(theme) {
  const name = config.name.toUpperCase();
  const pixels = Array.from({ length: 35 }, (_, i) => (name.charCodeAt(i % name.length) % 3 === 0 ? 4 : i % 7 === 0 ? 2 : 0));
  const roleLines = wrapText(config.role, 68).slice(0, 2);
  const roleSvg = roleLines
    .map((line, idx) => text(line, 430, 276 + idx * 20, 14, 'muted'))
    .join('');
  const locationY = 276 + roleLines.length * 20 + 12;

  return `${sampleBadge(theme)}${grid(40, 50, 40, 40, 7, 1, theme, faceLevels, 0)}<rect x="370" y="48" width="850" height="312" rx="14" fill="${theme.card}" opacity=".85"/>${grid(430, 72, 35, 7, 15, 4, theme, Array.from({ length: 245 }, (_, i) => (pixels[i % 35] ? 4 : i % 11 === 0 ? 1 : 0)), 25)}<rect class="sweep" x="430" y="68" width="24" height="130" fill="${theme.squares[4]}" opacity=".35"/>${text(name, 430, 236, 44, 'text', 400)}${roleSvg}${text(`⌖ ${config.location}`, 430, locationY, 14, 'muted')}`;
}
