/**
 * Compact cover generation. The backend rejects `coverUrl` values longer than
 * 2048 characters, so the SVG is deliberately small and encoded with only the
 * characters a data URL actually requires escaped.
 */

export const COVER_URL_MAX_LENGTH = 2048;
export const COVER_TITLE_MAX_LENGTH = 40;

export interface CoverVariant {
  hue: number;
  hue2: number;
  shape: "hex" | "orbit" | "shard" | "spark";
  tagline: string;
}

function hsl(h: number, s: number, l: number, hueShift = 0): string {
  const hue = (((h + hueShift) % 360) + 360) % 360;
  const sat = s / 100;
  const light = l / 100;
  const a = sat * Math.min(light, 1 - light);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(
      255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))),
    );
  };
  return `rgb(${channel(0)},${channel(8)},${channel(4)})`;
}

function escapeXml(value: string): string {
  return value.replace(
    /[<>&'"]/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[c] as string,
  );
}

function markFor(v: CoverVariant): string {
  const a = hsl(v.hue, 90, 75);
  const b = hsl(v.hue2, 90, 80);
  switch (v.shape) {
    case "hex":
      return `<path d='M0-90 78-45V45L0 90-78 45V-45Z' fill='none' stroke='${a}' stroke-width='4'/><circle r='20' fill='${b}'/>`;
    case "orbit":
      return `<ellipse rx='95' ry='35' fill='none' stroke='${a}' stroke-width='3'/><ellipse rx='95' ry='35' fill='none' stroke='${b}' stroke-width='3' transform='rotate(60)'/><circle r='28' fill='${a}'/>`;
    case "shard":
      return `<path d='M0-90 60 0 0 90-60 0Z' fill='${a}'/><path d='M0-50 28 0 0 50-28 0Z' fill='${b}'/>`;
    default:
      return `<path d='M0-90V90M-90 0H90M-60-60 60 60M-60 60 60-60' stroke='${a}' stroke-width='6' stroke-linecap='round'/><circle r='22' fill='${b}'/>`;
  }
}

export function buildCoverSvg(name: string, v: CoverVariant): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const split = Math.ceil(words.length / 2);
  const line1 = escapeXml(words.slice(0, split).join(" "));
  const line2 = escapeXml(words.slice(split).join(" "));
  const tagline = escapeXml(v.tagline.toUpperCase());
  const top = hsl(v.hue, 70, 22);
  const bottom = hsl(v.hue2, 60, 10);
  const glow = hsl(v.hue, 90, 55);
  const text = "font-family='system-ui,sans-serif' text-anchor='middle'";
  const title = (y: number, content: string) =>
    `<text x='600' y='${y}' ${text} font-weight='800' font-size='80' fill='rgb(250,250,250)'>${content}</text>`;

  return (
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 675'>` +
    `<defs><linearGradient id='b' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${top}'/><stop offset='1' stop-color='${bottom}'/></linearGradient>` +
    `<radialGradient id='g' cx='.5' cy='.4' r='.6'><stop offset='0' stop-color='${glow}' stop-opacity='.5'/><stop offset='1' stop-color='${glow}' stop-opacity='0'/></radialGradient></defs>` +
    `<rect width='1200' height='675' fill='url(#b)'/><rect width='1200' height='675' fill='url(#g)'/>` +
    `<g transform='translate(600 220)'>${markFor(v)}</g>` +
    title(line2 ? 410 : 450, line1) +
    (line2 ? title(500, line2) : "") +
    `<text x='600' y='${line2 ? 570 : 520}' ${text} font-size='24' letter-spacing='4' fill='${hsl(v.hue, 40, 80)}'>${tagline}</text>` +
    `</svg>`
  );
}

/** Escapes only what a `data:` URL requires; far shorter than encodeURIComponent. */
export function toCoverDataUrl(svg: string): string {
  const encoded = svg
    .replace(/%/g, "%25")
    .replace(/#/g, "%23")
    .replace(/</g, "%3C")
    .replace(/>/g, "%3E");
  return `data:image/svg+xml;utf8,${encoded}`;
}
