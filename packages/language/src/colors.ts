/**
 * The colours written in a DOT text, each with its range and its red, green, blue and opacity, for the
 * swatches an editor draws; and the text a colour picker writes back.
 */
import { colorForm, colorItems, type ColorForm, type ColorItem } from './color-forms.js';
import type { AttributeSite, DotModel } from './model.js';
import { attribute, table, type Rgba } from './table.js';

export interface ColorEntry {
  /** The range of the colour alone: without quotes, its weight, or the other colours of a list. */
  readonly start: number;
  readonly end: number;
  readonly rgba: Rgba;
}

type ColorTable = Readonly<Record<string, Rgba>>;

const COLOR_TYPES: ReadonlySet<string | null> = new Set(['color', 'colorList']);
const COLORSCHEME_ATTRIBUTE = 'colorscheme';
const QUOTE = '"';
const OPAQUE = 255;
const HEX_RADIX = 16;
const SHORT_HEX_DIGITS = 3;
const CHANNELS = 4;
const HUE_SECTORS = 6;
const NUMBER_SEPARATOR = /[ \t\r\n,]+/;
/** The lists a colour can name in front: `/svg/red`, `/x11/red`. Any other scheme is not resolved. */
const SCHEMES: readonly (readonly [prefix: string, colors: ColorTable])[] = [
  ['/svg/', table.colors.svg],
  ['/x11/', table.colors.x11],
];

function named(colors: ColorTable, name: string): Rgba | null {
  return Object.hasOwn(colors, name) ? (colors[name] as Rgba) : null;
}

function schemeColor(text: string): Rgba | null {
  const lower = text.toLowerCase();
  const scheme = SCHEMES.find(([prefix]) => lower.startsWith(prefix));
  return scheme === undefined ? null : named(scheme[1], lower.slice(scheme[0].length));
}

/** `#rgb`, `#rrggbb` or `#rrggbbaa`; each digit of the short form counts twice. */
function hexColor(text: string): Rgba {
  const written = text.slice(1);
  const digits = written.length === SHORT_HEX_DIGITS ? [...written].map((digit) => digit + digit).join('') : written;
  const channels = Array.from({ length: CHANNELS }, (_, index) => {
    const pair = digits.slice(index * 2, index * 2 + 2);
    return pair === '' ? OPAQUE : Number.parseInt(pair, HEX_RADIX);
  });
  return channels as unknown as Rgba;
}

const clamp = (value: number): number => Math.min(Math.max(value, 0), 1);
/** Graphviz stores a channel as a byte by cutting off the fraction, not by rounding. */
const toByte = (value: number): number => Math.trunc(value * OPAQUE);

/** For each sixth of the colour wheel, which of `[v, p, q, t]` is red, green and blue. */
const SECTOR_CHANNELS: readonly (readonly [number, number, number])[] = [
  [0, 3, 1],
  [2, 0, 1],
  [1, 0, 3],
  [1, 2, 0],
  [3, 1, 0],
  [0, 1, 2],
];

/** Hue, saturation and brightness, each 0 to 1, as red, green and blue, each 0 to 1. */
function hsvToRgb(hue: number, saturation: number, value: number): readonly number[] {
  if (saturation <= 0) return [value, value, value];
  const scaled = (hue >= 1 ? 0 : hue) * HUE_SECTORS;
  const sector = Math.trunc(scaled);
  const fraction = scaled - sector;
  const levels = [
    value,
    value * (1 - saturation),
    value * (1 - saturation * fraction),
    value * (1 - saturation * (1 - fraction)),
  ];
  return (SECTOR_CHANNELS[sector] as readonly number[]).map((level) => levels[level] as number);
}

/** Three numbers, or four with an opacity; a number outside 0 to 1 counts as the nearer end. */
function hsvColor(text: string): Rgba {
  const [hue, saturation, value, alpha = 1] = text.split(NUMBER_SEPARATOR).map((part) => clamp(Number(part)));
  const rgb = hsvToRgb(hue as number, saturation as number, value as number);
  return [...rgb, alpha].map(toByte) as unknown as Rgba;
}

const READERS: Readonly<Record<ColorForm, (text: string) => Rgba | null>> = {
  hex: hexColor,
  hsv: hsvColor,
  scheme: schemeColor,
  name: (text) => named(table.colors.x11, text.toLowerCase()),
};

/**
 * The colour that `text` stands for, or null: for what is no colour, and for a colour of a scheme the
 * table does not hold (`/accent3/1`). `text` is one colour, as `colorItems` gives it.
 */
export function colorOf(text: string): Rgba | null {
  const form = colorForm(text);
  return form === null ? null : READERS[form](text);
}

/**
 * How far the text of a value is from the start of its source: 0 without quotes, 1 inside one pair of
 * quotes. Null when the two do not run in step, as with an escape or strings joined by `+`: such a value
 * gets no swatches.
 */
function shiftOf({ text }: DotModel, site: AttributeSite, value: string): number | null {
  const start = site.valueStart as number;
  const shift = text.charAt(start) === QUOTE ? 1 : 0;
  const length = (site.valueEnd as number) - start;
  const inStep = text.startsWith(value, start + shift) && length - value.length <= shift * 2;
  return inStep ? shift : null;
}

class ColorFinder {
  /** With a `colorscheme` anywhere, a bare name may belong to that scheme, so it is not resolved. */
  private readonly bareNames: boolean;

  constructor(private readonly model: DotModel) {
    this.bareNames = !model.sites.some(({ name }) => name === COLORSCHEME_ATTRIBUTE);
  }

  of(site: AttributeSite): ColorEntry[] {
    const { value } = site;
    if (value === null || !COLOR_TYPES.has(attribute(site.name)?.type ?? null)) return [];
    const shift = shiftOf(this.model, site, value);
    if (shift === null) return [];
    const offset = (site.valueStart as number) + shift;
    return colorItems(value).flatMap((item) => this.entry(item, offset));
  }

  private entry({ text, start, end }: ColorItem, offset: number): ColorEntry[] {
    if (!this.bareNames && colorForm(text) === 'name') return [];
    const rgba = colorOf(text);
    return rgba === null ? [] : [{ start: offset + start, end: offset + end, rgba }];
  }
}

/** Every colour of the attributes of type `color` and `colorList`, in the order of the text. */
export function colorsIn(model: DotModel): ColorEntry[] {
  const finder = new ColorFinder(model);
  return model.sites.flatMap((site) => finder.of(site));
}

/** A colour as DOT text: `#rrggbb`, or `#rrggbbaa` when it is not fully opaque, in lower case. */
export function colorText(rgba: Rgba): string {
  const channels = rgba[CHANNELS - 1] === OPAQUE ? rgba.slice(0, CHANNELS - 1) : rgba;
  return `#${channels.map((channel) => channel.toString(HEX_RADIX).padStart(2, '0')).join('')}`;
}
