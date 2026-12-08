// 1600×900 cover, drawn in the browser. No image model.

export const COVER_W = 1600;
export const COVER_H = 900;

const MARGIN = 96;
const NAME_START = 84;
const NAME_MIN = 40;
const TAG_START = 44;
const TAG_MIN = 28;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function breakToken(ctx, token, maxWidth) {
  if (ctx.measureText(token).width <= maxWidth) return [token];
  const parts = [];
  let current = "";
  for (const char of Array.from(token)) {
    const next = current + char;
    if (current && ctx.measureText(next).width > maxWidth) {
      parts.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function wrap(ctx, text, maxWidth) {
  const raw = String(text || "").trim();
  if (!raw) return [];
  const tokens = raw.split(/\s+/).flatMap((token) => breakToken(ctx, token, maxWidth));
  const lines = [];
  let line = "";
  for (const token of tokens) {
    const next = line ? `${line} ${token}` : token;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = token;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fit(ctx, text, maxWidth, start, min, weight) {
  let size = start;
  const apply = (px) => {
    ctx.font = `${weight} ${px}px ${FONT}`;
  };
  apply(size);
  let lines = wrap(ctx, text, maxWidth);
  while (lines.length > 2 && size > min) {
    size -= 2;
    apply(size);
    lines = wrap(ctx, text, maxWidth);
  }
  apply(size);
  const tooWide = lines.some((line) => ctx.measureText(line).width > maxWidth + 0.5);
  const tooMany = lines.length > 2;
  return {
    size,
    lines: lines.slice(0, 2),
    ask: tooMany || tooWide || (lines.length > 0 && size <= min && (tooMany || tooWide)),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBuiltin(ctx) {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, COVER_W, COVER_H);
  const gradient = ctx.createLinearGradient(0, 0, COVER_W, COVER_H);
  gradient.addColorStop(0, "#000000");
  gradient.addColorStop(1, "#071018");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, COVER_W, COVER_H);
  ctx.strokeStyle = "#1d9bf0";
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1;
  for (let x = 0; x <= COVER_W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, COVER_H);
    ctx.stroke();
  }
  for (let y = 0; y <= COVER_H; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(COVER_W, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#1d9bf0";
  ctx.fillRect(0, 0, COVER_W, 12);
}

export function drawCover(ctx, { image, name, tagline }) {
  ctx.clearRect(0, 0, COVER_W, COVER_H);
  if (image) {
    const scale = Math.max(COVER_W / image.width, COVER_H / image.height);
    const dw = image.width * scale;
    const dh = image.height * scale;
    ctx.drawImage(image, (COVER_W - dw) / 2, (COVER_H - dh) / 2, dw, dh);
  } else {
    drawBuiltin(ctx);
  }

  const maxWidth = COVER_W - MARGIN * 2;
  const nameFit = fit(ctx, name, maxWidth, NAME_START, NAME_MIN, 700);
  const tagFit = fit(ctx, tagline, maxWidth, TAG_START, TAG_MIN, 500);
  const messages = [];
  if (nameFit.ask) messages.push("Shorten the project name. It does not fit at 40px.");
  if (tagline && tagFit.ask) messages.push("Shorten the tagline. It does not fit at 28px.");

  const nameLines = nameFit.ask ? [] : nameFit.lines;
  const tagLines = tagFit.ask ? [] : tagFit.lines;
  if (!nameLines.length && !tagLines.length) {
    return { messages };
  }

  const nameSize = nameFit.size;
  const tagSize = tagFit.size;
  const blockHeight = nameLines.length * nameSize * 1.15 + (tagLines.length ? 16 + tagLines.length * tagSize * 1.25 : 0);
  const panelHeight = blockHeight + 64;
  const panelY = COVER_H - MARGIN - panelHeight;
  ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
  roundRect(ctx, MARGIN / 2, panelY, COVER_W - MARGIN, panelHeight, 24);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.rect(MARGIN, panelY, maxWidth, panelHeight);
  ctx.clip();
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";
  let y = panelY + 32;
  ctx.font = `700 ${nameSize}px ${FONT}`;
  for (const line of nameLines) {
    ctx.fillText(line, MARGIN, y);
    y += nameSize * 1.15;
  }
  if (tagLines.length) {
    y += 16;
    ctx.fillStyle = "#e7e9ea";
    ctx.font = `500 ${tagSize}px ${FONT}`;
    for (const line of tagLines) {
      ctx.fillText(line, MARGIN, y);
      y += tagSize * 1.25;
    }
  }
  ctx.restore();
  return { messages };
}
