import { realmRestoration } from './art';

describe('realmRestoration', () => {
  test('a ruined realm has nothing restored out of nine stages', () => {
    expect(realmRestoration({}, 'emberforge')).toEqual({ done: 0, total: 9 });
  });

  test('counts each building stage and is complete when all are Legendary', () => {
    expect(realmRestoration({ ember_forge: 2, armory: 1 }, 'emberforge')).toEqual({ done: 3, total: 9 });
    expect(realmRestoration({ ember_forge: 3, armory: 3, fire_watchtower: 3 }, 'emberforge')).toEqual({ done: 9, total: 9 });
  });

  test('only counts buildings in that realm', () => {
    expect(realmRestoration({ ember_forge: 3 }, 'skyreach').done).toBe(0);
  });
});
