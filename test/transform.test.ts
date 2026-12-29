import { describe, expect, it } from 'vitest';
import { emptyJson, LONG_WORD, stretchJson, stretchText } from '../src/transform.js';

describe('emptyJson', () => {
  it('turns every JSON array into an empty array', () => {
    expect(
      emptyJson({
        items: [{ id: 1, tags: ['a'] }],
        nested: { rows: [1, 2] },
      }),
    ).toEqual({
      items: [],
      nested: { rows: [] },
    });
  });

  it('clears next-page cursors and has-more flags beside an emptied list', () => {
    expect(
      emptyJson({
        orders: [{ id: 'ord_1' }],
        nextCursor: 'cursor_2',
        hasMore: true,
        total: 2,
      }),
    ).toEqual({
      orders: [],
      nextCursor: null,
      hasMore: false,
      total: 2,
    });
  });

  it('leaves objects with no list unchanged apart from nested arrays', () => {
    expect(emptyJson({ nextCursor: 'keep', hasMore: true })).toEqual({
      nextCursor: 'keep',
      hasMore: true,
    });
  });
});

describe('stretchJson', () => {
  const visible = 'Alex Rivera Lead Oak stool';

  it('stretches visible strings to about 120 characters with a long word', () => {
    const stretched = stretchText('Alex Rivera');
    expect(stretched.length).toBeGreaterThanOrEqual(120);
    expect(stretched).toContain(LONG_WORD);
    expect(LONG_WORD.includes(' ')).toBe(false);
    expect(stretched.includes(' extended')).toBe(false);

    expect(stretchJson({ name: 'Alex Rivera' }, visible)).toEqual({
      name: stretched,
    });
  });

  it('does not change hidden strings, numbers, dates, urls, ids, or kind-like keys', () => {
    const input = {
      id: 'Alex Rivera',
      status: 'Alex Rivera',
      type: 'Alex Rivera',
      level: 'Alex Rivera',
      kind: 'Alex Rivera',
      count: 12,
      qty: '12',
      when: '2026-04-02',
      href: 'https://example.localhost/team',
      hidden: 'Not on the page',
      name: 'Alex Rivera',
    };
    const output = stretchJson(input, visible) as typeof input;
    expect(output.id).toBe(input.id);
    expect(output.status).toBe(input.status);
    expect(output.type).toBe(input.type);
    expect(output.level).toBe(input.level);
    expect(output.kind).toBe(input.kind);
    expect(output.count).toBe(12);
    expect(output.qty).toBe('12');
    expect(output.when).toBe('2026-04-02');
    expect(output.href).toBe(input.href);
    expect(output.hidden).toBe(input.hidden);
    expect(output.name).toContain(LONG_WORD);
  });

  it('matches visible text without caring about case', () => {
    const output = stretchJson({ name: 'alex rivera' }, 'Alex Rivera') as { name: string };
    expect(output.name).toContain(LONG_WORD);
  });

  it('skips suffix keys, currency, locale, short strings and partial word matches', () => {
    const visibleText = 'Alexander paid 12 USD in the en-GB shop with high risk';
    const input = {
      risk_level: 'high',
      orderStatus: 'paid',
      currency: 'USD',
      locale: 'en-GB',
      code: '12',
      short: 'en',
      name: 'Alex',
      note: 'high risk',
    };
    const output = stretchJson(input, visibleText) as typeof input;
    expect(output.risk_level).toBe('high');
    expect(output.orderStatus).toBe('paid');
    expect(output.currency).toBe('USD');
    expect(output.locale).toBe('en-GB');
    expect(output.short).toBe('en');
    expect(output.name).toBe('Alex');
    expect(output.note).toContain(LONG_WORD);
  });
});
