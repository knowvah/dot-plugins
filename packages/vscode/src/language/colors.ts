// SPDX-License-Identifier: MIT
/** Colours in VS Code: a swatch beside each colour of a DOT text, and the picked colour written back. */
import { colorsIn, colorText, type AttributeSite, type DotModel, type Rgba } from '@knowvah/dot-language';
import * as vscode from 'vscode';
import type { DocumentModels, Guard } from './documents.js';

const FEATURE = 'colours';
const BYTE_MAX = 255;
const QUOTE = '"';

/** Red, green, blue and alpha, each from 0 to 1, as `vscode.Color` has them. */
export type UnitColor = readonly [red: number, green: number, blue: number, alpha: number];

export const toUnitColor = (rgba: Rgba): UnitColor => rgba.map((channel) => channel / BYTE_MAX) as unknown as UnitColor;

/** The bytes of a picked colour, each channel rounded to the nearest. */
export const toRgba = (color: UnitColor): Rgba => color.map((channel) => Math.round(channel * BYTE_MAX)) as unknown as Rgba;

/** True when the colour that starts at `start` is inside a value written in quotes. */
export function isInQuotes({ sites, text }: DotModel, start: number): boolean {
  const holds = ({ valueStart, valueEnd }: AttributeSite) =>
    valueStart !== null && valueStart <= start && start < (valueEnd as number);
  const site = sites.find(holds);
  return site !== undefined && text[site.valueStart as number] === QUOTE;
}

/**
 * What to write over a colour: `#rrggbb`, or `#rrggbbaa` when it is not opaque. `#` needs quotes in DOT, so a
 * value written without them gets them.
 */
export function pickedText(color: UnitColor, inQuotes: boolean): string {
  const text = colorText(toRgba(color));
  return inQuotes ? text : `${QUOTE}${text}${QUOTE}`;
}

/** Where the picker is open: the document and the range of the colour in it. */
type ColorContext = { readonly document: vscode.TextDocument; readonly range: vscode.Range };

export class DotColorProvider implements vscode.DocumentColorProvider {
  constructor(
    private readonly models: DocumentModels,
    private readonly guard: Guard,
  ) {}

  provideDocumentColors(document: vscode.TextDocument): vscode.ColorInformation[] {
    return this.guard.run(FEATURE, [], () => {
      const model = this.models.of(document);
      return (model === null ? [] : colorsIn(model)).map(({ start, end, rgba }) => {
        const range = new vscode.Range(document.positionAt(start), document.positionAt(end));
        return new vscode.ColorInformation(range, new vscode.Color(...toUnitColor(rgba)));
      });
    });
  }

  provideColorPresentations(picked: vscode.Color, context: ColorContext): vscode.ColorPresentation[] {
    return this.guard.run(FEATURE, [], () => {
      const { document, range } = context;
      const model = this.models.of(document);
      if (model === null) return [];
      const color: UnitColor = [picked.red, picked.green, picked.blue, picked.alpha];
      const presentation = new vscode.ColorPresentation(colorText(toRgba(color)));
      const inQuotes = isInQuotes(model, document.offsetAt(range.start));
      presentation.textEdit = new vscode.TextEdit(range, pickedText(color, inQuotes));
      return [presentation];
    });
  }
}
