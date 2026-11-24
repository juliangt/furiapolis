import { describe, expect, it } from 'vitest';
import { SUBTITLE_CONFIG, subtitleLineDurationMs } from './story.config';

describe('subtitleLineDurationMs (RF-093, issue #41 part 3)', () => {
  it('never goes below the 2 s minimum', () => {
    expect(subtitleLineDurationMs('')).toBe(SUBTITLE_CONFIG.minLineMs);
    expect(subtitleLineDurationMs('   ')).toBe(SUBTITLE_CONFIG.minLineMs);
  });

  it('grants any non-empty line at least one extra second (ceil chunks)', () => {
    expect(subtitleLineDurationMs('Ey.')).toBe(SUBTITLE_CONFIG.minLineMs + 1000);
    expect(subtitleLineDurationMs('x'.repeat(14))).toBe(SUBTITLE_CONFIG.minLineMs + 1000);
  });

  it('adds 1 s per full 15-character chunk', () => {
    const line15 = 'x'.repeat(15);
    expect(subtitleLineDurationMs(line15)).toBe(3000);
    const line30 = 'x'.repeat(30);
    expect(subtitleLineDurationMs(line30)).toBe(4000);
    const line45 = 'x'.repeat(45);
    expect(subtitleLineDurationMs(line45)).toBe(5000);
  });

  it('counts any partial chunk as a full one (always readable)', () => {
    expect(subtitleLineDurationMs('x'.repeat(1))).toBe(3000);
    expect(subtitleLineDurationMs('x'.repeat(16))).toBe(4000);
    expect(subtitleLineDurationMs('x'.repeat(44))).toBe(5000);
  });

  it('measures the resolved text, ignoring surrounding whitespace', () => {
    expect(subtitleLineDurationMs('  x'.repeat(5).trimEnd())).toBe(
      subtitleLineDurationMs('x'.repeat(5)),
    );
  });

  it('counts unicode characters (Á, é) as single characters', () => {
    expect(subtitleLineDurationMs('Á'.repeat(15))).toBe(3000);
  });
});
