import { afterEach, expect, test, vi } from 'vitest';
import { mustInstallFirst } from './platform.ts';

afterEach(() => vi.unstubAllGlobals());

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile Safari/537.36';

test.each([
  ['iPhone, browser tab', IPHONE, 5, false, '', true],
  ['iPhone, home screen', IPHONE, 5, true, '', false],
  ['iPad', MAC, 5, false, '', true],
  ['Mac', MAC, 0, false, '', false],
  ['Android', ANDROID, 5, false, '', false],
  ['asked for', ANDROID, 5, false, '?show=install', true],
])('install first: %s', (_, userAgent, maxTouchPoints, standalone, search, expected) => {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints, standalone });
  vi.stubGlobal('location', { search });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  expect(mustInstallFirst()).toBe(expected);
});
