import type { Prize } from './types';

const GOLDEN_STEP = 137.508;
const HUE_STEP = 3;
const SATURATION = 70;
const LIGHTNESS_LEVELS = [50, 38, 62, 30, 70, 22, 78];

type RGB = [number, number, number];

function hslToRgb(h: number, s: number, l: number): RGB {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** Parses `#rrggbb` or `hsl(h, s%, l%)` into 0..255 RGB. Returns null if unparseable. */
function parseColor(c: string): RGB | null {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.trim());
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16)];
  const hsl = /^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i.exec(c.trim());
  if (hsl) return hslToRgb(Number(hsl[1]) % 360, Number(hsl[2]), Number(hsl[3]));
  return null;
}

/** Hue in degrees [0, 360), or null for greys (no defined hue). */
function hueOf([r, g, b]: RGB): number | null {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return null;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

function hsl(h: number, l: number): string {
  return `hsl(${Number(h.toFixed(3))}, ${SATURATION}%, ${l}%)`;
}

/**
 * Resolves a colour for every Prize. User colours are returned as given.
 * Prizes without a colour get a golden-angle hue based on their index, moved
 * in 3 degree steps if it is within 3 degrees of a user colour hue or already
 * used by another generated colour. Only order and colours influence the result,
 * so editing a name or multiplier never changes a generated colour.
 */
export function resolveColors(prizes: Prize[]): Map<string, string> {
  const result = new Map<string, string>();
  const userHues: number[] = [];
  const userColors = new Set<string>();
  for (const p of prizes) {
    if (p.color) {
      userColors.add(p.color.toLowerCase());
      const rgb = parseColor(p.color);
      const h = rgb ? hueOf(rgb) : null;
      if (h !== null) userHues.push(h);
    }
  }

  const usedGenerated = new Set<string>();
  const usedHues: number[] = [];

  prizes.forEach((p, i) => {
    if (p.color) {
      result.set(p.id, p.color);
      return;
    }
    const base = (i * GOLDEN_STEP) % 360;
    const steps = Math.ceil(360 / HUE_STEP);
    let chosen: string | null = null;

    // Preferred: default lightness, hue clear of user hues and other generated hues.
    for (let s = 0; s < steps && chosen === null; s++) {
      const h = (base + s * HUE_STEP) % 360;
      if (userHues.some((u) => hueDistance(u, h) <= HUE_STEP)) continue;
      if (usedHues.some((u) => hueDistance(u, h) < 1)) continue;
      chosen = hsl(h, LIGHTNESS_LEVELS[0]);
      usedHues.push(h);
    }
    // Fallback for crowded palettes: vary lightness, require only a unique string.
    for (let li = 1; li < LIGHTNESS_LEVELS.length && chosen === null; li++) {
      for (let s = 0; s < steps && chosen === null; s++) {
        const cand = hsl((base + s * HUE_STEP) % 360, LIGHTNESS_LEVELS[li]);
        if (!usedGenerated.has(cand) && !userColors.has(cand.toLowerCase())) chosen = cand;
      }
    }
    if (chosen === null) chosen = hsl(base, LIGHTNESS_LEVELS[0]);
    usedGenerated.add(chosen);
    result.set(p.id, chosen);
  });

  return result;
}

function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Returns black or white, whichever has the higher WCAG contrast against `bg`. */
export function contrastText(bg: string): '#000000' | '#ffffff' {
  const rgb = parseColor(bg);
  if (!rgb) return '#000000';
  const L = luminance(rgb);
  const contrastWhite = 1.05 / (L + 0.05);
  const contrastBlack = (L + 0.05) / 0.05;
  return contrastWhite > contrastBlack ? '#ffffff' : '#000000';
}
