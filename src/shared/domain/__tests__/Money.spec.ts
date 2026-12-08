import { Balance } from '../Balance';
import { Money } from '../Money';
import { Percentage } from '../Percentage';

describe('Money, Balance & Percentage exact arithmetic', () => {
  describe('Money.toCents / Money.fromCents / Money.round', () => {
    it('converte valores decimais e strings do PostgreSQL NUMERIC para centavos exatos', () => {
      expect(Money.toCents(10.98)).toBe(1098);
      expect(Money.toCents('10.98')).toBe(1098);
      expect(Money.toCents(19.99)).toBe(1999);
      expect(Money.toCents(1.005)).toBe(101);
      expect(Money.toCents(-1.005)).toBe(-101);
      expect(Money.toCents(0)).toBe(0);
      expect(Money.fromCents(-0)).toBe(0);
    });

    it('elimina erros clássicos de IEEE-754 em somas e subtrações', () => {
      expect(Money.add(0.1, 0.2)).toBe(0.3);
      expect(Money.add('19.99', '0.01')).toBe(20);
      expect(Money.subtract(30.3, 10.1)).toBe(20.2);
      expect(Money.compare(Money.subtract(30.3, 10.1), 20.2)).toBe(0);
      expect(Money.sum([10.98, 5.49, 3.53])).toBe(20);
    });
  });

  describe('Money.percentageOf & Money.distributeByPercentages', () => {
    it('calcula porcentagem de valor em centavos e basis points com arredondamento exato', () => {
      // 15% de R$ 10,98 = 1,647 -> R$ 1,65
      expect(Money.percentageOf(10.98, 15)).toBe(1.65);
      // 33.33% de R$ 100,00 = R$ 33,33
      expect(Money.percentageOf(100, '33.33')).toBe(33.33);
    });

    it('distribui valores por porcentagem usando o Método do Maior Resto sem perder nem criar centavos', () => {
      const dist = Money.distributeByPercentages(100, [
        { id: 'env-1', percentage: 33.33 },
        { id: 'env-2', percentage: 33.33 },
        { id: 'env-3', percentage: 33.34 },
      ]);
      expect(dist.get('env-1')).toBe(33.33);
      expect(dist.get('env-2')).toBe(33.33);
      expect(dist.get('env-3')).toBe(33.34);
      expect(Money.sum(dist.values())).toBe(100);

      // R$ 10,00 dividido igualmente em 3 partes (33.33 / 33.33 / 33.33) -> soma exata 10.00
      const distEqual = Money.distributeByPercentages(10, [
        { id: 'a', percentage: 33.33 },
        { id: 'b', percentage: 33.33 },
        { id: 'c', percentage: 33.33 },
      ]);
      expect(Money.sum(distEqual.values())).toBe(10);
      expect(distEqual.get('a')).toBe(3.34);
      expect(distEqual.get('b')).toBe(3.33);
      expect(distEqual.get('c')).toBe(3.33);
    });
  });

  describe('Balance & Percentage Value Objects', () => {
    it('Balance normaliza valores e expõe cents inteiros', () => {
      const b = Balance.create({ balance: (0.1 + 0.2) as number }).getValue();
      expect(b.value).toBe(0.3);
      expect(b.cents).toBe(30);

      const fromPgDecimal = Balance.create({ balance: '10.98' as any }).getValue();
      expect(fromPgDecimal.value).toBe(10.98);
      expect(fromPgDecimal.cents).toBe(1098);
    });

    it('Percentage aceita string retornada por DECIMAL(16, 12) do PostgreSQL e preserva precisão de razão dívida/renda', () => {
      const p = Percentage.create({ percentage: '33.330000000000' as any });
      expect(p.isSuccess).toBe(true);
      expect(p.getValue().value).toBe(33.33);
      expect(p.getValue().basisPoints).toBe(3333);

      const debtRatio = Percentage.create({ percentage: (50 / 4342.7) * 100 }).getValue();
      expect(debtRatio.value).toBeCloseTo((50 / 4342.7) * 100, 10);
      expect(Money.percentageOf(4342.7, debtRatio.value)).toBe(50);

      const summed = Money.sumPercentages([3.412, 51.163, 34.302, 4.571, 6.55199999999999]);
      expect(Money.round(summed)).toBe(100);
    });
  });
});
