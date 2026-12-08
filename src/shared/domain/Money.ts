export interface PercentageShareInput {
  id: string;
  percentage: number | string;
}

const PERCENTAGE_SCALE = 1e12;

/**
 * Exact monetary (integer cents) & high-precision percentage arithmetic utility.
 * - Monetary amounts operate on integer cents (2 decimal places) to eliminate IEEE-754 drift.
 * - Percentages support up to 12 decimal places (matching PostgreSQL NUMERIC(16, 12))
 *   so derived ratios (e.g. debt / income * 100) preserve exact cent reconstruction.
 */
export class Money {
  public static toCents(value: number | string | null | undefined): number {
    if (value === null || value === undefined || value === '') {
      return 0;
    }
    const num = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(num) || !Number.isFinite(num)) {
      return NaN;
    }
    if (num === 0) {
      return 0;
    }
    const cents = Math.round((num + Math.sign(num) * Number.EPSILON) * 100);
    return Object.is(cents, -0) ? 0 : cents;
  }

  public static fromCents(cents: number): number {
    const result = Math.round(cents) / 100;
    return Object.is(result, -0) ? 0 : result;
  }

  public static round(value: number | string | null | undefined): number {
    return Money.fromCents(Money.toCents(value));
  }

  public static add(...values: Array<number | string | null | undefined>): number {
    let totalCents = 0;
    for (const v of values) {
      totalCents += Money.toCents(v);
    }
    return Money.fromCents(totalCents);
  }

  public static subtract(
    a: number | string | null | undefined,
    b: number | string | null | undefined
  ): number {
    return Money.fromCents(Money.toCents(a) - Money.toCents(b));
  }

  public static sum(values: Iterable<number | string | null | undefined>): number {
    let totalCents = 0;
    for (const v of values) {
      totalCents += Money.toCents(v);
    }
    return Money.fromCents(totalCents);
  }

  public static compare(
    a: number | string | null | undefined,
    b: number | string | null | undefined
  ): -1 | 0 | 1 {
    const diff = Money.toCents(a) - Money.toCents(b);
    if (diff < 0) return -1;
    if (diff > 0) return 1;
    return 0;
  }

  public static toPercentageUnits(value: number | string | null | undefined): number {
    if (value === null || value === undefined || value === '') {
      return 0;
    }
    const num = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(num) || !Number.isFinite(num)) {
      return NaN;
    }
    if (num === 0) {
      return 0;
    }
    const units = Math.round(num * PERCENTAGE_SCALE);
    return Object.is(units, -0) ? 0 : units;
  }

  public static fromPercentageUnits(units: number): number {
    const result = Number((Math.round(units) / PERCENTAGE_SCALE).toFixed(12));
    return Object.is(result, -0) ? 0 : result;
  }

  public static roundPercentage(value: number | string | null | undefined): number {
    return Money.fromPercentageUnits(Money.toPercentageUnits(value));
  }

  public static sumPercentages(values: Iterable<number | string | null | undefined>): number {
    let totalUnits = 0;
    for (const v of values) {
      totalUnits += Money.toPercentageUnits(v);
    }
    return Money.fromPercentageUnits(totalUnits);
  }

  public static addPercentages(...values: Array<number | string | null | undefined>): number {
    return Money.sumPercentages(values);
  }

  public static subtractPercentages(
    a: number | string | null | undefined,
    b: number | string | null | undefined
  ): number {
    return Money.fromPercentageUnits(
      Money.toPercentageUnits(a) - Money.toPercentageUnits(b)
    );
  }

  /**
   * Computes `percentage`% of `amount` returning an exact 2-decimal monetary amount.
   */
  public static percentageOf(
    amount: number | string,
    percentage: number | string
  ): number {
    const amountCents = Money.toCents(amount);
    const pct = Number(percentage);
    const rawCents = (amountCents * pct) / 100;
    const roundedCents = Math.round(rawCents + Math.sign(rawCents) * Number.EPSILON);
    return Money.fromCents(roundedCents);
  }

  /**
   * Distributes `totalAmount` across `items` proportionally to their `percentage`
   * using Hamilton's Largest Remainder Method in integer cents so the sum of
   * allocated amounts equals `totalAmount` to the exact cent.
   */
  public static distributeByPercentages(
    totalAmount: number | string,
    items: PercentageShareInput[]
  ): Map<string, number> {
    const allocated = new Map<string, number>();
    const totalCents = Money.toCents(totalAmount);
    if (totalCents <= 0 || items.length === 0) {
      return allocated;
    }

    const active = items
      .map((item, idx) => ({
        id: item.id,
        units: Money.toPercentageUnits(item.percentage),
        idx,
      }))
      .filter((item) => item.units > 0);

    const totalUnits = active.reduce((acc, item) => acc + item.units, 0);
    if (totalUnits <= 0) {
      return allocated;
    }

    const shares = active.map((item) => {
      const exactCents = totalCents * (item.units / totalUnits);
      const baseCents = Math.floor(exactCents);
      return {
        id: item.id,
        baseCents,
        remainder: exactCents - baseCents,
        idx: item.idx,
      };
    });

    const allocatedBaseCents = shares.reduce((acc, s) => acc + s.baseCents, 0);
    let leftoverCents = totalCents - allocatedBaseCents;

    const byRemainder = [...shares].sort(
      (a, b) => b.remainder - a.remainder || a.idx - b.idx
    );
    for (const share of byRemainder) {
      if (leftoverCents <= 0) break;
      share.baseCents += 1;
      leftoverCents -= 1;
    }

    for (const share of shares) {
      allocated.set(share.id, Money.fromCents(share.baseCents));
    }

    return allocated;
  }
}
