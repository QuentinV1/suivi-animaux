import { describe, expect, it } from 'vitest';
import {
  buildServiceWorkerUrl,
  detectIosDevice,
  detectIosSafari,
  parseInitialTabFromUrl,
} from '../pwa';

describe('pwa helpers', () => {
  describe('parseInitialTabFromUrl', () => {
    it('returns valid tabs from query string', () => {
      expect(parseInitialTabFromUrl('?tab=pets')).toBe('pets');
      expect(parseInitialTabFromUrl('?tab=reminders')).toBe('reminders');
      expect(parseInitialTabFromUrl('?tab=caresheet')).toBe('caresheet');
      expect(parseInitialTabFromUrl('?foo=bar&tab=REMINDERS')).toBe('reminders');
    });

    it('returns null for missing or unknown tabs', () => {
      expect(parseInitialTabFromUrl('')).toBeNull();
      expect(parseInitialTabFromUrl('?foyer=ABC123')).toBeNull();
      expect(parseInitialTabFromUrl('?tab=unknown')).toBeNull();
    });
  });

  describe('buildServiceWorkerUrl', () => {
    it('normalizes root, subpath, and relative base URLs', () => {
      expect(buildServiceWorkerUrl('/')).toBe('/sw.js');
      expect(buildServiceWorkerUrl('/suivi-animaux/')).toBe('/suivi-animaux/sw.js');
      expect(buildServiceWorkerUrl('/suivi-animaux')).toBe('/suivi-animaux/sw.js');
      expect(buildServiceWorkerUrl('./')).toBe('./sw.js');
      expect(buildServiceWorkerUrl('')).toBe('./sw.js');
    });
  });

  describe('detectIosDevice', () => {
    it('detects iPhone, iPad, and iPadOS desktop mode', () => {
      const iphoneUa =
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
      const ipadDesktopUa =
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
      const androidUa =
        'Mozilla/5.0 (Linux; Android 15; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

      expect(detectIosDevice(iphoneUa, 5)).toBe(true);
      expect(detectIosDevice(ipadDesktopUa, 5)).toBe(true);
      expect(detectIosDevice(ipadDesktopUa, 0)).toBe(false);
      expect(detectIosDevice(androidUa, 5)).toBe(false);
    });
  });

  describe('detectIosSafari', () => {
    it('distinguishes Safari on iOS from Chrome/Firefox on iOS', () => {
      const iosSafari =
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
      const iosChrome =
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
      const iosFirefox =
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/132.0 Mobile/15E148 Safari/605.1.15';

      expect(detectIosSafari(iosSafari, 5)).toBe(true);
      expect(detectIosSafari(iosChrome, 5)).toBe(false);
      expect(detectIosSafari(iosFirefox, 5)).toBe(false);
    });
  });
});
