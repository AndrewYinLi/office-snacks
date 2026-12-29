async function downloadTierList({ name, ranks, items, colors }) {
  const width = 1200, margin = 44, tag = 116, columns = 5;
  const top = 156, gap = 18, cellHeight = 192;
  const rowWidth = width - margin * 2;
  const cellWidth = (rowWidth - tag - 20) / columns;
  const ink = '#302018', red = '#ed4938', cream = '#fff9eb';

  // Snapshot the board before loading any assets.
  const rows = [...'SABCDFN'].map(tier => {
    const snacks = items.filter(item => ranks[item.id] === tier);
    const lines = Math.ceil(snacks.length / columns);
    return { tier, snacks, height: lines ? lines * cellHeight + 12 : 100 };
  });
  const sorted = rows.flatMap(row => row.snacks);
  const loadImage = src => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });
  const [logo, photos] = await Promise.all([
    loadImage('assets/snack.svg'),
    Promise.all(sorted.map(item => loadImage(`assets/products/${item.id}.webp`))),
    document.fonts.load('400 54px Lilita'),
    document.fonts.load('400 18px "DM Sans"'),
    document.fonts.load('700 20px "DM Sans"')
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = top + rows.reduce((sum, row) => sum + row.height + gap, 0) - gap + margin;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = cream;
  ctx.fillRect(0, 0, width, canvas.height);

  ctx.drawImage(logo, margin - 4, 32, 94, 94);
  ctx.font = '400 54px Lilita';
  const brandX = 148;
  const snacksX = brandX + ctx.measureText('Rank Office ').width;
  const titleWidth = width - margin - (snacksX + ctx.measureText('Snacks').width) - 48;
  ctx.fillStyle = ink;
  ctx.fillText('Rank Office', brandX, 85);
  ctx.fillStyle = red;
  ctx.fillText('Snacks', snacksX, 85);
  ctx.fillStyle = '#785c48';
  ctx.font = '400 18px "DM Sans"';
  ctx.fillText('disclaimer: created with personal codex plan', brandX + 2, 119);

  ctx.textAlign = 'right';
  ctx.fillStyle = ink;
  const title = name || 'My Tier List';
  ctx.font = '400 52px Lilita, "DM Sans", sans-serif';
  const titleSize = Math.max(28, Math.min(52, 52 * titleWidth / ctx.measureText(title).width));
  ctx.font = `400 ${titleSize}px Lilita, "DM Sans", sans-serif`;
  const titleLines = titleSize === 28 ? wrap(title, titleWidth) : [title];
  titleLines.forEach((line, i) => {
    ctx.fillText(line, width - margin, 85 - (titleLines.length - 1 - i) * 31, titleWidth);
  });
  ctx.font = '700 21px "DM Sans"';
  const count = `${sorted.length} of ${items.length}`;
  const subtitle = name ? `Office snack tier list  ·  ${count} sorted` : `${count} office snacks sorted`;
  ctx.fillText(subtitle, width - margin, 119);

  // Split long names at the most balanced word boundary.
  function wrap(text, maxWidth) {
    const measure = line => ctx.measureText(line).width;
    if (measure(text) <= maxWidth) return [text];
    let lines = [text], best = Infinity;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== ' ') continue;
      const left = text.slice(0, i), right = text.slice(i + 1);
      const longest = Math.max(measure(left), measure(right));
      if (longest < best) {
        best = longest;
        lines = [left, right];
      }
    }
    return lines;
  }

  function drawSnack(item, image, x, y) {
    const rotate = item.row === 'top' && !/^(solely|chomps)-/.test(item.id);
    const w = image.naturalWidth, h = image.naturalHeight;
    const scale = Math.min(155 / (rotate ? h : w), 98 / (rotate ? w : h));
    ctx.save();
    ctx.translate(x, y + 60);
    if (rotate) ctx.rotate(-Math.PI / 2);
    ctx.shadowColor = 'rgba(58, 34, 10, 0.20)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(image, -w * scale / 2, -h * scale / 2, w * scale, h * scale);
    ctx.restore();

    const maxWidth = cellWidth - 12;
    ctx.fillStyle = ink;
    ctx.font = '700 20px "DM Sans"';
    ctx.fillText(item.brand, x, y + 136, maxWidth);
    ctx.fillStyle = '#694d3d';
    ctx.font = '400 18px "DM Sans"';
    wrap(item.flavor, maxWidth).forEach((line, i) => {
      ctx.fillText(line, x, y + 159 + i * 21, maxWidth);
    });
  }

  ctx.textAlign = 'center';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  let y = top, photo = 0;
  for (const { tier, snacks, height } of rows) {
    ctx.beginPath();
    ctx.roundRect(margin, y, rowWidth, height, 22);
    ctx.save();
    ctx.shadowColor = ink;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#fffefa';
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = colors[tier] ?? '#e3ded5';
    ctx.fillRect(margin, y, tag, height);
    ctx.fillStyle = ink;
    ctx.fillRect(margin + tag - 2, y, 4, height);
    ctx.restore();
    ctx.stroke();

    ctx.fillStyle = ink;
    const labelX = margin + tag / 2, labelY = y + height / 2;
    if (tier === 'N') {
      ctx.font = '400 28px Lilita';
      ctx.fillText('Haven’t', labelX, labelY - 3, tag - 16);
      ctx.fillText('tried', labelX, labelY + 25, tag - 16);
    } else {
      ctx.font = '400 76px Lilita';
      ctx.fillText(tier, labelX, labelY + 26);
    }
    if (!snacks.length) {
      ctx.fillStyle = '#decebe';
      ctx.fillRect(width / 2 + tag / 2 - 15, y + height / 2 - 2, 30, 4);
    }
    snacks.forEach((item, index) => {
      const x = margin + tag + 10 + (index % columns + 0.5) * cellWidth;
      drawSnack(item, photos[photo++], x, y + 6 + Math.floor(index / columns) * cellHeight);
    });
    y += height + gap;
  }

  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  canvas.width = canvas.height = 1;
  if (!png) throw new Error('Could not create the tier list image.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(png);
  link.download = 'Rank-Office-Snacks.png';
  document.body.append(link);
  link.click();
  link.remove();
  // Give mobile browsers time to open the file before releasing its URL.
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
