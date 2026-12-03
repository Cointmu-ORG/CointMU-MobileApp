import { compareVersions } from './version';

describe('compareVersions', () => {
  it('orders by major, then minor, then patch', () => {
    expect(compareVersions('1.2.2', '1.2.2')).toBe(0);
    expect(compareVersions('1.2.3', '1.2.2')).toBeGreaterThan(0);
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.2.2', '2.0.0')).toBeLessThan(0);
  });

  it('ignores a prerelease or codename suffix', () => {
    expect(compareVersions('1.2.2-HippopotamusAmphibius', '1.2.2')).toBe(0);
  });

  it('returns null when either side is not a version', () => {
    expect(compareVersions('1.2', '1.2.2')).toBeNull();
    expect(compareVersions('1.2.2', 'v1.2.2')).toBeNull();
  });
});
