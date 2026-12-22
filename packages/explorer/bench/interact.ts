// Runs inside the page, so nothing here may use anything declared outside the function that uses it.

/** Milliseconds, the slowest of each. */
export interface Answers {
  searchMs: number;
  pickMs: number;
}

/**
 * Types each text into the search box, and times it until the frame that shows the answer. Then clicks
 * a grid of points and times each until the next frame. Leaves the last text searched and nothing selected.
 */
export async function searchAndPick({ texts, clicks }: { texts: string[]; clicks: number }): Promise<Answers> {
  const stage = document.querySelector<HTMLElement>('#stage [tabindex="0"]')!;
  const input = document.querySelector<HTMLInputElement>('#stage input')!;
  const status = document.querySelector<HTMLElement>('#stage [role="search"] [role="status"]')!;
  const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new InputEvent('input'));
  };
  const until = async (isDone: () => boolean) => {
    const deadline = performance.now() + 10_000;
    while (!isDone()) {
      if (performance.now() > deadline) throw new Error('The search was never answered');
      await nextFrame();
    }
  };
  /** The frame after this one starts when this one, with the change in it, has been drawn. */
  const timeUntilDrawn = async (start: number) => {
    await nextFrame();
    return (await nextFrame()) - start;
  };

  document.querySelector<HTMLButtonElement>('#stage button')!.click();
  let searchMs = 0;
  for (const text of texts) {
    type('');
    await until(() => status.textContent === '');
    await nextFrame();
    const start = performance.now();
    type(text);
    await until(() => status.textContent !== '');
    searchMs = Math.max(searchMs, (await nextFrame()) - start);
  }

  const { left, top, width, height } = stage.getBoundingClientRect();
  const click = (x: number, y: number) => {
    const at = { pointerId: 1, button: 0, clientX: left + x, clientY: top + y, bubbles: true };
    stage.dispatchEvent(new PointerEvent('pointerdown', at));
    stage.dispatchEvent(new PointerEvent('pointerup', at));
  };
  let pickMs = 0;
  for (let i = 0; i < clicks; i++) {
    const start = performance.now();
    // Spread over the middle, where the graph is.
    click(width * (0.25 + 0.5 * ((i * 0.618) % 1)), height * (0.25 + (0.5 * i) / clicks));
    pickMs = Math.max(pickMs, await timeUntilDrawn(start));
  }
  click(1, height - 1);
  await nextFrame();
  return { searchMs, pickMs };
}
