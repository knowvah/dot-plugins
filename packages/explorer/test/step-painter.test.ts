import { describe, expect, it } from 'vitest';
import { FONT_FLAG, parseXdot } from '../src/logic/xdot.js';
import { paintSteps } from '../src/render/step-painter.js';
import { recordingContext, UNKNOWN_COLOR } from './helpers/recording-context.js';

const NO_IMAGES = () => undefined;
/** What was done, without the settings that checking a color makes. */
function paint(source: string): string[] {
  const { context, log } = recordingContext();
  paintSteps(context, parseXdot(source), NO_IMAGES);
  return log;
}
const only = (log: string[], ...names: string[]) => log.filter((entry) => names.includes(entry.split(/[ =]/)[0]!));

describe('shapes', () => {
  it('draws an oval, filled and then outlined', () => {
    const log = paint('c 7 -#ff0000 C 7 -#00ff00 E 10 20 5 4 ');
    expect(only(log, 'ellipse', 'fill', 'stroke')).toEqual([`ellipse 10 20 5 4 0 0 ${-2 * Math.PI} true`, 'fill', 'stroke']);
    expect(log.slice(-6)).toEqual(['fillStyle=#00ff00', 'fill', 'strokeStyle=#ff0000', 'lineWidth=1', 'setLineDash []', 'stroke']);
  });

  it('closes a polygon, but not a line', () => {
    const shape = ['beginPath', 'lineTo', 'closePath', 'fill', 'stroke'];
    const lines = ['beginPath', 'lineTo 0 0', 'lineTo 4 0', 'lineTo 4 4'];
    expect(only(paint('p 3 0 0 4 0 4 4 '), ...shape)).toEqual([...lines, 'closePath', 'stroke']);
    expect(only(paint('P 3 0 0 4 0 4 4 '), ...shape)).toEqual([...lines, 'closePath', 'fill', 'stroke']);
    expect(only(paint('L 3 0 0 4 0 4 4 '), ...shape)).toEqual([...lines, 'stroke']);
  });

  it('draws the pieces of a curve, and leaves out an unfinished one', () => {
    const log = paint('B 9 0 0 1 1 2 2 3 3 4 4 5 5 6 6 7 7 8 8 ');
    expect(only(log, 'moveTo', 'bezierCurveTo', 'fill', 'stroke')).toEqual([
      'moveTo 0 0', 'bezierCurveTo 1 1 2 2 3 3', 'bezierCurveTo 4 4 5 5 6 6', 'stroke',
    ]);
    expect(only(paint('b 4 0 0 1 1 2 2 3 3 '), 'fill')).toEqual(['fill']);
    expect(only(paint('B 0 '), 'moveTo', 'bezierCurveTo')).toEqual(['moveTo 0 0']);
  });
});

describe('style', () => {
  const styled = (style: string) => only(paint(`${style} e 0 0 1 1 `), 'lineWidth', 'setLineDash', 'stroke');
  it.each([
    ['dashed', 'S 6 -dashed', ['lineWidth=1', 'setLineDash [5,2]', 'stroke']],
    ['dotted', 'S 6 -dotted', ['lineWidth=1', 'setLineDash [1,5]', 'stroke']],
    ['solid again', 'S 6 -dashed S 5 -solid', ['lineWidth=1', 'setLineDash []', 'stroke']],
    ['bold', 'S 4 -bold', ['lineWidth=2', 'setLineDash []', 'stroke']],
    ['wide', 'S 17 -setlinewidth(2.5)', ['lineWidth=2.5', 'setLineDash []', 'stroke']],
    ['without a line', 'S 15 -setlinewidth(0)', []],
    ['hidden', 'S 5 -invis', []],
    ['unknown, also as a name every object has', 'S 6 -filled S 11 -constructor', ['lineWidth=1', 'setLineDash []', 'stroke']],
  ])('is %s', (_, style, expected) => {
    expect(styled(style)).toEqual(expected);
  });

  it('starts afresh with every list', () => {
    const { context, log } = recordingContext();
    paintSteps(context, parseXdot('S 6 -dashed c 7 -#ff0000 e 0 0 1 1 '), NO_IMAGES);
    log.length = 0;
    paintSteps(context, parseXdot('e 0 0 1 1 '), NO_IMAGES);
    expect(only(log, 'strokeStyle', 'setLineDash')).toEqual(['strokeStyle=#000000', 'setLineDash []']);
  });
});

describe('a color that a canvas does not know', () => {
  const [length, black] = [UNKNOWN_COLOR.length, '#000000'];

  it('is black, not the last color used', () => {
    const { context, log } = recordingContext();
    context.fillStyle = '#ff0000';
    paintSteps(context, parseXdot(`C ${length} -${UNKNOWN_COLOR} E 0 0 1 1 `), NO_IMAGES);
    expect(log[log.indexOf('fill') - 1]).toBe(`fillStyle=${black}`);
  });

  it('is black in a gradient too, after a known one', () => {
    const stops = `0 7 -#ff0000 1 ${length} -${UNKNOWN_COLOR}`;
    const gradient = `[0 0 9 9 2 ${stops}]`;
    const log = paint(`C ${gradient.length} -${gradient} E 0 0 1 1 `);
    expect(only(log, 'addColorStop')).toEqual(['addColorStop 0 #ff0000', `addColorStop 1 ${black}`]);
  });
});

describe('gradients', () => {
  it('runs between two points, with stops kept in range', () => {
    const log = paint('C 43 -[27 73 27 109 2 -1 7 -#ff0000 9 7 -#0000ff] E 27 91 27 18 ');
    expect(only(log, 'createLinearGradient', 'addColorStop')).toEqual([
      'createLinearGradient 27 73 27 109', 'addColorStop 0 #ff0000', 'addColorStop 1 #0000ff',
    ]);
    expect(log.slice(log.indexOf('fill') - 1, log.indexOf('fill') + 1)).toEqual(['fillStyle=gradient', 'fill']);
  });

  it('stretches circles to the shape they fill', () => {
    const log = paint('C 42 -(5 6 8 5 6 32 2 0 7 -#ff0000 1 7 -#0000ff) P 4 0 0 40 0 40 20 0 20 ');
    expect(only(log, 'translate', 'scale', 'createRadialGradient', 'addColorStop', 'fill', 'restore')).toEqual([
      'translate 20 10', 'scale 40 20', 'createRadialGradient 0 0 0 0 0 0.75', 'addColorStop 0 #ff0000', 'addColorStop 1 #0000ff', 'fill', 'restore',
    ]);
  });

  it('starts at the side that the inner circle is moved to', () => {
    const start = (source: string) => only(paint(source), 'createRadialGradient');
    expect(start('C 30 -(5 10 8 5 6 32 1 0 7 -#ff0000) E 5 6 27 18 ')).toEqual(['createRadialGradient 0 0.5 0 0 0 0.75']);
    // A shape without a size has no room for any.
    expect(start('C 30 -(8 10 8 5 6 32 1 0 7 -#ff0000) E 5 6 0 18 ')).toEqual([]);
  });

  it('can be used for a line as it is', () => {
    expect(only(paint('c 32 -(5 6 -1 5 6 32 1 0.5 7 -#ff0000) e 0 0 1 1 '), 'createRadialGradient', 'addColorStop')).toEqual([
      'createRadialGradient 5 6 1 5 6 32', 'addColorStop 0.5 #ff0000',
    ]);
  });
});

describe('text', () => {
  const drawn = (source: string) => only(paint(source), 'translate', 'scale', 'font', 'fillText', 'fillRect');
  it.each([[-1, 0], [0, -20], [1, -40]])('is upright, and aligned by %d', (align, left) => {
    expect(drawn(`F 20 5 -Arial c 7 -#ff0000 T 30 40 ${align} 99 4 -<b>" `)).toEqual([
      'font=20px "Arial"', 'translate 30 40', 'scale 1 -1', `fillText <b>" ${left} 0`,
    ]);
  });

  it('has the color of the line', () => {
    expect(paint('C 7 -#00ff00 c 7 -#ff0000 T 0 0 0 9 1 -a ')).toContain('fillStyle=#ff0000');
  });

  it('can be shifted, and have lines', () => {
    const withFlag = (flag: number) => drawn(`F 100 5 -Arial t ${flag} T 0 0 -1 9 2 -ab `);
    // At size 100, the fake font is 90 high above the baseline, and 30 below it.
    expect(withFlag(FONT_FLAG.subscript).slice(0, 3)).toEqual(['font=1000px "Arial"', 'font=100px "Arial"', 'translate 0 -60']);
    expect(withFlag(FONT_FLAG.superscript)[2]).toBe('translate 0 60');
    expect(withFlag(FONT_FLAG.bold)[0]).toBe('font=bold 100px "Arial"');
    expect(withFlag(FONT_FLAG.underline)[5]).toBe('fillRect 0 5 20 10');
    expect(withFlag(FONT_FLAG.strike | FONT_FLAG.overline).slice(5)).toEqual(['fillRect 0 -35 20 10', 'fillRect 0 -100 20 10']);
  });

  it('can be hidden', () => {
    expect(drawn('S 5 -invis T 0 0 0 9 1 -a ')).toEqual([]);
  });
});

it('moves a list of steps, and only that list', () => {
  const { context, log } = recordingContext();
  paintSteps(context, [{ op: 'move', dx: 3, dy: -4 }, ...parseXdot('e 1 2 5 5 ')], NO_IMAGES);
  expect(only(log, 'save', 'translate', 'ellipse', 'restore').map((entry) => entry.split(' ').slice(0, 3).join(' ')))
    .toEqual(['save', 'translate 3 -4', 'ellipse 1 2', 'restore']);
});

describe('images', () => {
  const NAME = '_image_0_';
  const drawn = (source: string, known = [NAME]) => {
    const { context, log } = recordingContext();
    paintSteps(context, parseXdot(source), (name) => (known.includes(name) ? ({} as CanvasImageSource) : undefined));
    return only(log, 'save', 'translate', 'scale', 'drawImage', 'restore', 'ellipse');
  };
  const oval = (x: number) => `ellipse ${x} 0 1 1 0 0 ${-2 * Math.PI} true`;

  it('draws one upright from its lower left corner, in its place among the steps', () => {
    expect(drawn(`e 1 0 1 1 I 10 20 30 40 9 -${NAME} e 2 0 1 1 `)).toEqual([
      oval(1), 'save', 'translate 10 60', 'scale 1 -1', 'drawImage gradient 0 0 30 40', 'restore', oval(2),
    ]);
  });

  it('skips one that is not there, not visible or without a size, and goes on', () => {
    expect(drawn('I 0 0 9 9 5 -x.png e 1 0 1 1 ')).toEqual([oval(1)]);
    expect(drawn(`I 0 0 0 9 9 -${NAME} I 0 0 9 -1 9 -${NAME} e 1 0 1 1 `)).toEqual([oval(1)]);
    expect(drawn(`S 5 -invis I 0 0 9 9 9 -${NAME}`)).toEqual([]);
  });
});
