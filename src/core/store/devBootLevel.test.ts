import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDevBootLevelId } from './devBootLevel';

/**
 * Dev-only boot-level override (`?level=<id>`, E10 part 1): reads the query
 * string in development builds and validates the id against the level
 * manifest. Production builds and non-DOM environments (unit tests) always
 * return `null`; unknown ids fail safe to `null`.
 */

function stubLocation(search: string): void {
  vi.stubGlobal('window', { location: { search } });
}

describe('readDevBootLevelId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('returns null when there is no window (plain Node / unit tests)', () => {
    vi.stubEnv('DEV', true);
    expect(readDevBootLevelId()).toBeNull();
  });

  it('returns null in production builds even with a query string', () => {
    stubLocation('?level=level-02');
    vi.stubEnv('DEV', false);
    expect(readDevBootLevelId()).toBeNull();
  });

  it('returns null in dev when the query string has no level param', () => {
    stubLocation('?other=1');
    vi.stubEnv('DEV', true);
    expect(readDevBootLevelId()).toBeNull();
  });

  it('returns the id for a valid manifest level', () => {
    stubLocation('?level=level-02');
    vi.stubEnv('DEV', true);
    expect(readDevBootLevelId()).toBe('level-02');
  });

  it('returns null for an unknown level id (fail-safe)', () => {
    stubLocation('?level=not-a-level');
    vi.stubEnv('DEV', true);
    expect(readDevBootLevelId()).toBeNull();
  });

  it('returns null when the level param is empty', () => {
    stubLocation('?level=');
    vi.stubEnv('DEV', true);
    expect(readDevBootLevelId()).toBeNull();
  });
});
