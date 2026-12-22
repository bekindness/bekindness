async function makeFaceLevels() {
  try {
    const photoPath = config.photo || 'profile/avatar.jpg';
    const source = photoPath.startsWith('http')
      ? Buffer.from(await (await fetch(photoPath)).arrayBuffer())
      : await readFile(resolve(root, photoPath));

    // Cắt vùng trung tâm trước để loại bớt khung cửa/hành lang 2 bên, rồi mới dựng lưới 40x40
    const meta = await sharp(source).metadata();
    const w = meta.width ?? 400;
    const h = meta.height ?? 400;
    const cropSize = Math.round(Math.min(w, h) * 0.72);
    const left = Math.max(0, Math.round((w - cropSize) / 2));
    const top = Math.max(0, Math.round(h * 0.08));

    const { data: pixels } = await sharp(source)
      .extract({
        left,
        top,
        width: Math.min(cropSize, w - left),
        height: Math.min(cropSize, h - top)
      })
      .resize(40, 40, { fit: 'cover', position: 'top' })
      .grayscale()
      .normalize()
      .linear(1.15, -8)
      .raw()
      .toBuffer({ resolveWithObject: true });

    return [...pixels].map((pixel) => {
      const level = Math.round((255 - pixel) / 56);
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
  const roleLines = wrapText(config.role, 68).slice(0, 2);
  const roleSvg = roleLines
    .map((line, idx) => text(line, 430, 276 + idx * 20, 14, 'muted'))
    .join('');
  const locationY = 276 + roleLines.length * 20 + 12;

  // Mẫu ô vuông nhịp nhàng, không dùng modulo theo độ dài tên để tránh tạo vệt dọc đậm ở giữa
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
