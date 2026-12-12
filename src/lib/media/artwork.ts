import type { Kind, PresetId, StyleId } from "../creative";

function hash(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: string) {
  let a = hash(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: () => number, values: T[]) {
  return values[Math.floor(rand() * values.length) % values.length];
}

function grain(seed: number, opacity: number) {
  return `
    <filter id="grain" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${seed}"/>
      <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0"/>
    </filter>
    <rect width="100%" height="100%" filter="url(#grain)" opacity="${opacity}"/>
  `;
}

function streaks(w: number, h: number, color: string) {
  return `
    <g fill="none" stroke="${color}" stroke-linecap="round" opacity="0.45">
      <line x1="${w * 0.12}" y1="${h * 0.22}" x2="${w * 0.58}" y2="${h * 0.58}" stroke-width="${Math.max(6, w * 0.012)}"/>
      <line x1="${w * 0.28}" y1="${h * 0.16}" x2="${w * 0.74}" y2="${h * 0.5}" stroke-width="${Math.max(3, w * 0.006)}" opacity="0.7"/>
      <line x1="${w * 0.46}" y1="${h * 0.28}" x2="${w * 0.88}" y2="${h * 0.62}" stroke-width="${Math.max(2, w * 0.004)}" opacity="0.5"/>
    </g>
  `;
}

function scene(
  style: StyleId,
  w: number,
  h: number,
  rand: () => number,
  preset: PresetId,
) {
  const warm = pick(rand, ["#c9845a", "#e7b089", "#8d5a44", "#d8c2a4"]);
  if (style === "cinematic") {
    const glow = pick(rand, ["#e7a15a", "#f2c14e", "#d97848"]);
    return `
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10161a"/>
          <stop offset="55%" stop-color="#1c282e"/>
          <stop offset="100%" stop-color="#0b0e10"/>
        </linearGradient>
        <radialGradient id="sun" cx="68%" cy="42%" r="28%">
          <stop offset="0%" stop-color="${glow}" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="${glow}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#sky)"/>
      <rect width="${w}" height="${h}" fill="url(#sun)"/>
      <rect y="${h * 0.62}" width="${w}" height="${h * 0.38}" fill="#0c1012"/>
      <rect x="${w * 0.18}" y="${h * 0.48}" width="${w * 0.015}" height="${h * 0.14}" fill="#d7c4a6" opacity="0.8"/>
      <rect x="${w * 0.18}" y="${h * 0.47}" width="${w * 0.09}" height="${h * 0.012}" fill="#d7c4a6" opacity="0.8"/>
      <rect y="0" width="${w}" height="${h * 0.07}" fill="#050607"/>
      <rect y="${h * 0.93}" width="${w}" height="${h * 0.07}" fill="#050607"/>
      ${preset === "portrait" ? `<circle cx="${w * 0.42}" cy="${h * 0.48}" r="${Math.min(w, h) * 0.11}" fill="#e6d2c0" opacity="0.9"/>` : ""}
    `;
  }
  if (style === "editorial") {
    return `
      <rect width="${w}" height="${h}" fill="#f3efe6"/>
      <circle cx="${w * (0.32 + rand() * 0.08)}" cy="${h * 0.46}" r="${Math.min(w, h) * 0.22}" fill="#161616"/>
      <rect x="${w * 0.62}" y="${h * 0.22}" width="${w * 0.012}" height="${h * 0.56}" fill="#161616"/>
      <rect x="${w * 0.68}" y="${h * 0.62}" width="${w * 0.14}" height="${h * 0.05}" fill="${warm}"/>
      ${preset === "portrait" ? `<circle cx="${w * 0.7}" cy="${h * 0.38}" r="${Math.min(w, h) * 0.07}" fill="#161616"/>` : ""}
    `;
  }
  if (style === "product") {
    const body = pick(rand, ["#c4a484", "#222226", "#8a9a78", "#efeae2", "#9c4a32"]);
    const bw = w * 0.3;
    const bh = h * 0.36;
    const cx = w * 0.5;
    const cy = h * 0.54;
    return `
      <defs>
        <radialGradient id="studio" cx="50%" cy="38%" r="75%">
          <stop offset="0%" stop-color="#f8f7f3"/>
          <stop offset="100%" stop-color="#ddd8ce"/>
        </radialGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#studio)"/>
      <ellipse cx="${cx}" cy="${cy + bh * 0.55}" rx="${bw * 0.9}" ry="${Math.max(12, bh * 0.07)}" fill="rgba(0,0,0,0.14)"/>
      <rect x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="${bw * 0.16}" fill="${body}"/>
      <rect x="${cx - bw / 2 + bw * 0.1}" y="${cy - bh / 2 + bh * 0.08}" width="${bw * 0.1}" height="${bh * 0.62}" rx="${bw * 0.05}" fill="rgba(255,255,255,0.28)"/>
      <ellipse cx="${cx}" cy="${cy - bh / 2}" rx="${bw / 2}" ry="${bw * 0.07}" fill="rgba(255,255,255,0.35)"/>
    `;
  }
  if (style === "neon") {
    const a = pick(rand, ["#ff2bd6", "#ff4d6d", "#b517ff"]);
    const b = pick(rand, ["#3dfff2", "#7aa2ff", "#c8ff3d"]);
    return `
      <rect width="${w}" height="${h}" fill="#09090b"/>
      <defs>
        <filter id="blur" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="${Math.min(w, h) * 0.04}"/>
        </filter>
      </defs>
      <circle cx="${w * 0.32}" cy="${h * 0.4}" r="${Math.min(w, h) * 0.22}" fill="${a}" filter="url(#blur)" opacity="0.9"/>
      <circle cx="${w * 0.68}" cy="${h * 0.58}" r="${Math.min(w, h) * 0.2}" fill="${b}" filter="url(#blur)" opacity="0.75"/>
      <g stroke="rgba(255,255,255,0.16)" stroke-width="1">
        ${Array.from({ length: 6 }, (_, i) => `<line x1="${(w / 6) * i}" y1="0" x2="${(w / 6) * i}" y2="${h}"/>`).join("")}
      </g>
      <rect x="${w * 0.2}" y="${h * 0.46}" width="${w * 0.5}" height="${Math.max(8, h * 0.012)}" transform="rotate(-18 ${w / 2} ${h / 2})" fill="#f4f4f5"/>
    `;
  }
  if (style === "natural") {
    return `
      <defs>
        <linearGradient id="day" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f6ead6"/>
          <stop offset="48%" stop-color="#d5e0c8"/>
          <stop offset="100%" stop-color="#8eae86"/>
        </linearGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#day)"/>
      <circle cx="${w * (0.68 + rand() * 0.08)}" cy="${h * 0.28}" r="${Math.min(w, h) * 0.1}" fill="#f4d48a"/>
      <ellipse cx="${w * 0.28}" cy="${h * 0.78}" rx="${w * 0.42}" ry="${h * 0.22}" fill="#6e8f68"/>
      <ellipse cx="${w * 0.72}" cy="${h * 0.84}" rx="${w * 0.48}" ry="${h * 0.24}" fill="#567454"/>
      ${preset === "portrait" ? `<circle cx="${w * 0.48}" cy="${h * 0.58}" r="${Math.min(w, h) * 0.09}" fill="#e7d3bf"/>` : ""}
    `;
  }
  const block = rand() > 0.5 ? "#111111" : "#f7f7f5";
  const other = block === "#111111" ? "#f7f7f5" : "#111111";
  return `
    <rect width="${w}" height="${h}" fill="#f4f4f4"/>
    <circle cx="${w * 0.4}" cy="${h * 0.48}" r="${Math.min(w, h) * 0.28}" fill="${block}"/>
    <circle cx="${w * 0.58}" cy="${h * 0.48}" r="${Math.min(w, h) * 0.16}" fill="${other}"/>
    <rect x="${w * 0.18}" y="${h * 0.72}" width="${w * 0.28}" height="${Math.max(10, h * 0.02)}" fill="#111"/>
  `;
}

export function renderArtwork(options: {
  seed: string;
  style: StyleId;
  preset: PresetId;
  kind: Kind;
  width: number;
  height: number;
}) {
  const rand = rng(options.seed);
  const noise = hash(options.seed) % 1000;
  const body = scene(options.style, options.width, options.height, rand, options.preset);
  const motion =
    options.kind === "video" || options.preset === "motion"
      ? streaks(
          options.width,
          options.height,
          options.style === "editorial" || options.style === "natural" || options.style === "product" || options.style === "mono"
            ? "rgba(0,0,0,0.35)"
            : "rgba(255,255,255,0.8)",
        )
      : "";
  const grainOpacity = options.style === "neon" || options.style === "cinematic" ? 0.16 : 0.1;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${options.width}" height="${options.height}" viewBox="0 0 ${options.width} ${options.height}">
  ${body}
  ${motion}
  ${grain(noise, grainOpacity)}
</svg>`;
}
