/**
 * RF-109 guard test (SPEC 11 §6, issue #40 E07e part 1): fails if a
 * hardcoded Spanish literal appears in `src/ui/**` or `src/scene/**`
 * (including level data) outside the `core/i18n` catalog.
 *
 * Approach (documented heuristic):
 *  - Only `.ts`/`.tsx` source files are scanned; test files
 *    (`*.test.*`) and stories are excluded.
 *  - Comments (block `slash-star ... star-slash` and line `//`) are
 *    stripped before scanning — the
 *    AGENTS.md rule covers player-facing strings, not prose comments.
 *  - Spanish detection: any string literal containing a character only
 *    present in Spanish text (accented vowels, ñ, ¿ ¡ º ª) OR a word from
 *    a curated common-word list (covers unaccented words like "Pausa").
 *  - Allowlist (documented):
 *      * `src/ui/DebugPanel.tsx` — dev-only diagnostics, NOT player-facing
 *        (issue #40 decision: DebugPanel strings are deliberately not in
 *        the catalog).
 *      * Lines whose string literal is a `hint:` value — dev-only landmark
 *        annotations consumed by the `__tpLandmark` debug bridge.
 *      * `console.*` calls — dev logging, never rendered.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ES_AR_DICTIONARY } from './es-AR';

const SCAN_ROOTS = ['src/ui', 'src/scene'];

/** Files excluded from the scan (dev-only, non player-facing). */
const FILE_ALLOWLIST = new Set(['src/ui/DebugPanel.tsx']);

/** Unaccented Spanish words that must also be flagged inside literals. */
const SPANISH_WORDS = [
  'pausa', 'reanudar', 'calidad', 'entrar', 'ciudad', 'listos', 'maquinaria',
  'nivel', 'completado', 'bloqueada', 'vacía', 'canalizando', 'absorber',
  'inyecta', 'invertida', 'requiere', 'estacion', 'calibracion', 'taller',
  'subestacion', 'funicular', 'vagon', 'engranajes', 'contrarios', 'orden',
  'libre', 'bandas', 'puerto', 'cota', 'ruido', 'andén', 'archivo',
];

const SPANISH_CHARS = /[áéíóúñüÁÉÍÓÚÑÜ¿¡ºª]/;
const WORD_RE = new RegExp(`\\b(${SPANISH_WORDS.join('|')})\\b`, 'i');
/** Dev-only landmark hint values (level data `hint:` fields). */
const HINT_LINE = /hint:\s*['"`]/;
const CONSOLE_LINE = /console\./;

function listSourceFiles(root: string): string[] {
  const out: string[] = [];
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) visit(full);
      else if (/\.(ts|tsx)$/.test(entry) && !/\.test\./.test(entry)) out.push(full);
    }
  };
  visit(root);
  return out;
}

/** Strip block and line comments (best-effort, pre-string-scan). */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** All quoted string-literal bodies on a line. */
function stringLiterals(line: string): string[] {
  return [...line.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)].map(
    (m) => m[1] ?? m[2] ?? m[3] ?? '',
  );
}

function isSpanish(text: string): boolean {
  // Word list applies only to prose-like literals (contain a space):
  // single-word matches would false-positive on stable ids such as
  // `funicular.depart` or `rx.n1.funicular`.
  return SPANISH_CHARS.test(text) || (/\s/.test(text) && WORD_RE.test(text));
}

describe('RF-109 guard: no hardcoded Spanish outside the i18n catalog', () => {
  it('ui/ and scene/ contain no Spanish string literals', () => {
    const offenders: string[] = [];

    for (const root of SCAN_ROOTS) {
      for (const file of listSourceFiles(root)) {
        if (FILE_ALLOWLIST.has(file)) continue;
        const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
        lines.forEach((line, i) => {
          if (HINT_LINE.test(line) || CONSOLE_LINE.test(line)) return;
          for (const literal of stringLiterals(line)) {
            if (isSpanish(literal)) {
              offenders.push(`${file}:${i + 1} → "${literal}"`);
            }
          }
        });
      }
    }

    expect(
      offenders,
      `Player-facing strings must live in the core/i18n catalog (RF-109):\n${offenders.join('\n')}`,
    ).toEqual([]);
  });

  it('no catalog value carries the [PLACEHOLDER] marker (issue #126)', () => {
    const offenders = Object.entries(ES_AR_DICTIONARY)
      .filter(([, value]) => value.includes('[PLACEHOLDER]'))
      .map(([key]) => key);

    expect(
      offenders,
      `Placeholder strings must be replaced with final copy before shipping:\n${offenders.join('\n')}`,
    ).toEqual([]);
  });
});
