import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClockSign } from './ClockSign';

// react-dom/server renders R3F intrinsic elements as DOM tags — the casing
// warnings are expected noise from the static-markup trick; silence them.
const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
afterEach(() => warnSpy.mockClear());

/**
 * ClockSign is a THIN visual component (graybox plate + canvas dial, same
 * family as LevelSign): the dial geometry lives in the pure
 * `core/systems/tenHourClock.ts` (covered there). This test pins the
 * composition contract in a node environment (no `document` — the canvas
 * texture path stays null and the mesh renders without a map).
 */
describe('ClockSign composition (issue #134 decision A)', () => {
  it('renders the plate frame + face plane at the given placement', () => {
    const markup = renderToStaticMarkup(
      createElement(ClockSign, { hour: 5, position: [1.8, 0.9, 6], rotationY: -Math.PI / 2 }),
    );
    expect(markup).toContain('position="1.8,0.9,6"');
    expect(markup).toContain('rotation-y="-1.5707963267948966"');
    // Plate frame + face plane: two <mesh> elements (frame box + face plane).
    expect(markup.match(/<mesh[\s>]/g)?.length).toBe(2);
  });

  it('defaults rotationY to 0 (level-07 base placement)', () => {
    const markup = renderToStaticMarkup(createElement(ClockSign, { hour: 8, position: [-2.5, 0.8, -3.4] }));
    expect(markup).toContain('position="-2.5,0.8,-3.4"');
    expect(markup).toContain('rotation-y="0"');
  });

  it('mounts without throwing for every campaign clock value (headless canvas path)', () => {
    for (let hour = 0; hour <= 9; hour++) {
      expect(() =>
        renderToStaticMarkup(createElement(ClockSign, { hour, position: [0, 0, 0] })),
      ).not.toThrow();
    }
    expect(() =>
      renderToStaticMarkup(createElement(ClockSign, { hour: 0, recalibrated: true, position: [0, 0, 0] })),
    ).not.toThrow();
  });
});
