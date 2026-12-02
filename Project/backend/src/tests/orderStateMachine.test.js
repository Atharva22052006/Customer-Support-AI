const { canTransition, canCancel, canRefund, needsApproval } = require('../services/orderStateMachine');
const { ORDER_STATUSES, TRANSITIONS, REFUND_WINDOW_DAYS, REFUND_APPROVAL_THRESHOLD_PAISE } = require('../config/policy');

describe('canTransition — every status pair', () => {
  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      const shouldAllow = (TRANSITIONS[from] || []).includes(to);
      test(`${from} -> ${to} is ${shouldAllow ? 'allowed' : 'refused'}`, () => {
        const result = canTransition(from, to);
        expect(result.allowed).toBe(shouldAllow);
        if (!shouldAllow) {
          expect(result.reason).toBeTruthy();
        } else {
          expect(result.reason).toBeNull();
        }
      });
    }
  }
});

describe('canTransition — unknown status', () => {
  test('refuses when fromStatus has no entry in the map', () => {
    const result = canTransition('not_a_real_status', 'pending');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBeTruthy();
  });
});

describe('canCancel', () => {
  test.each(['pending', 'confirmed', 'packed'])('allows cancel while %s', (status) => {
    const result = canCancel({ status });
    expect(result.allowed).toBe(true);
  });

  test.each(['shipped', 'delivered', 'cancelled', 'refund_requested', 'refunded'])(
    'refuses cancel while %s, with a reason',
    (status) => {
      const result = canCancel({ status });
      expect(result.allowed).toBe(false);
      expect(result.reason).toBeTruthy();
    }
  );
});

describe('canRefund', () => {
  test('refuses when order is not delivered', () => {
    const result = canRefund({ status: 'shipped', deliveredAt: null }, new Date());
    expect(result.allowed).toBe(false);
    expect(result.reason).toBeTruthy();
  });

  test('refuses delivered order with no deliveredAt recorded', () => {
    const result = canRefund({ status: 'delivered', deliveredAt: null }, new Date());
    expect(result.allowed).toBe(false);
  });

  test('allows refund just inside the window', () => {
    const now = new Date('2026-01-15T00:00:00Z');
    const deliveredAt = new Date(now.getTime() - (REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000 - 1000));
    const result = canRefund({ status: 'delivered', deliveredAt }, now);
    expect(result.allowed).toBe(true);
  });

  test('refuses refund just outside the window', () => {
    const now = new Date('2026-01-15T00:00:00Z');
    const deliveredAt = new Date(now.getTime() - (REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000 + 1000));
    const result = canRefund({ status: 'delivered', deliveredAt }, now);
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/window/i);
  });

  test('boundary: exactly at the deadline is still allowed', () => {
    const now = new Date('2026-01-15T00:00:00Z');
    const deliveredAt = new Date(now.getTime() - REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const result = canRefund({ status: 'delivered', deliveredAt }, now);
    expect(result.allowed).toBe(true);
  });
});

describe('needsApproval', () => {
  test('below threshold does not need approval', () => {
    expect(needsApproval(REFUND_APPROVAL_THRESHOLD_PAISE - 1)).toBe(false);
  });

  test('exactly at threshold needs approval', () => {
    expect(needsApproval(REFUND_APPROVAL_THRESHOLD_PAISE)).toBe(true);
  });

  test('above threshold needs approval', () => {
    expect(needsApproval(REFUND_APPROVAL_THRESHOLD_PAISE + 1)).toBe(true);
  });
});
