import { describe, expect, it } from 'vitest';
import { isAppleMobile, isStandalone } from './install';

function fakeWindow(standaloneMedia: boolean, navigatorStandalone?: boolean): Window {
  return {
    matchMedia: (query: string) => ({ matches: query === '(display-mode: standalone)' && standaloneMedia }),
    navigator: { standalone: navigatorStandalone },
  } as unknown as Window;
}

function fakeNavigator(userAgent: string, maxTouchPoints = 0): Navigator {
  return { userAgent, maxTouchPoints } as Navigator;
}

describe('installazione', () => {
  it('riconosce la modalità standalone', () => {
    expect(isStandalone(fakeWindow(true))).toBe(true);
    expect(isStandalone(fakeWindow(false, true))).toBe(true);
    expect(isStandalone(fakeWindow(false, false))).toBe(false);
    expect(isStandalone(fakeWindow(false))).toBe(false);
  });

  it('riconosce iPhone e iPad', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    const android = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko)';
    expect(isAppleMobile(fakeNavigator(iphone))).toBe(true);
    expect(isAppleMobile(fakeNavigator(ipad, 5))).toBe(true);
    expect(isAppleMobile(fakeNavigator(ipad, 0))).toBe(false);
    expect(isAppleMobile(fakeNavigator(android, 5))).toBe(false);
  });
});
