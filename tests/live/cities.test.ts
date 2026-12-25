import { describe, expect, test } from 'vitest';
import { CITIES } from '../../src/lib/cities';

describe.concurrent.each(CITIES.map((city) => [city.id, city] as const))('%s', (id, city) => {
  test('search leads to a full record', async () => {
    const places = await city.search("joe's");
    const place = places.find((item) => item.inspections.length > 1);
    expect(place, `${id} returned ${places.length} places`).toBeDefined();
    const full = await city.place(place!.id);
    expect(full!.inspections.length).toBe(place!.inspections.length);
    expect(full!.inspections.some((item) => item.outcome !== 'none')).toBe(true);
    if (city.hasViolations) expect(full!.inspections.some((item) => item.violations.length > 0)).toBe(true);
    await expect(city.sameAddress(full!)).resolves.toBeInstanceOf(Array);
    if (city.earlier) await expect(city.earlier(full!)).resolves.toHaveProperty('inspections');
  });
  test('an unknown id gives nothing', async () => {
    expect(await city.place("0'0")).toBeNull();
  });
  test.skipIf(!city.recentClosures)('closures are marked closed', async () => {
    const closures = await city.recentClosures!(4);
    expect(closures.length).toBe(4);
    expect(closures.every((item) => item.closure.outcome === 'closed' && item.next?.outcome !== 'closed')).toBe(true);
  });
});
