import { Create } from '../Create';
import { Envelopes } from '../../../../envelopes/domain/Envelopes';
import { Name } from '../../../../../shared/domain/Name';
import { Id } from '../../../../../shared/domain/Id';
import { Color } from '../../../../../shared/domain/Color';
import { Percentage } from '../../../../../shared/domain/Percentage';
import { Balance } from '../../../../../shared/domain/Balance';
import { UniqueEntityID } from '../../../../../shared/domain/UniqueEntityID';
import { ProcessedIncomes } from '../../../../processed-incomes/domain/ProcessedIncomes';
import { Description } from '../../../../../shared/domain/Description';
import { Year } from '../../../../processed-incomes/domain/Year';
import { Month } from '../../../../processed-incomes/domain/Month';
import { Day } from '../../../../processed-incomes/domain/Day';
import { Result, right } from '../../../../../shared/core/Result';

const USER_ID = 'd98b2a90-47b5-4d4b-8d9a-0d9affc62062';

const makeEnvelope = (
  id: string,
  name: string,
  percentage: number,
  order: number,
  options?: { allocationType?: 'percentage' | 'fixed'; fixedAmount?: number }
): Envelopes =>
  Envelopes.create(
    {
      name: Name.create({ name }).getValue(),
      userId: Id.create(new UniqueEntityID(USER_ID)).getValue(),
      color: Color.create({ color: '#1877F2' }).getValue(),
      percentage: Percentage.create({ percentage }).getValue(),
      allocationType: options?.allocationType ?? 'percentage',
      fixedAmount:
        options?.fixedAmount !== undefined
          ? Balance.create({ balance: options.fixedAmount }).getValue()
          : undefined,
      order: Balance.create({ balance: order }).getValue(),
    },
    new UniqueEntityID(id)
  ).getValue();

const makeProcessedIncome = (
  id: string,
  amount: number,
  overrides: { isReprocessed?: boolean; shouldAddFixedExpenses?: boolean } = {}
): ProcessedIncomes =>
  ProcessedIncomes.create(
    {
      description: Description.create({ description: 'Renda' }).getValue(),
      userId: Id.create(new UniqueEntityID(USER_ID)).getValue(),
      year: Year.create({ year: 2026 }).getValue(),
      month: Month.create({ month: 12 }).getValue(),
      day: Day.create({ day: 5 }).getValue(),
      totalIncomeProcessed: Balance.create({ balance: amount }).getValue(),
      processedAt: new Date(),
      isReprocessed: overrides.isReprocessed ?? false,
      isSplitted: true,
      shouldAddFixedExpenses: overrides.shouldAddFixedExpenses ?? false,
    },
    new UniqueEntityID(id)
  ).getValue();

describe('CreateAfterProcessedIncomes (Create)', () => {
  const envelopes = [
    makeEnvelope('env-goals', 'goals', 0, 1),
    makeEnvelope('env-debts', 'debts', 17.10590984304929, 2),
    makeEnvelope('env-housing', 'housing', 42.89, 3),
    makeEnvelope('env-groceries', 'groceries', 20, 4),
    makeEnvelope('env-health', 'health', 5, 5),
    makeEnvelope('env-leisure', 'leisure', 5, 6),
    makeEnvelope('env-transport', 'transport', 5, 7),
    makeEnvelope('env-others', 'others', 5, 8),
  ];

  const runForAmount = async (amount: number) => {
    const createUseCase = { execute: jest.fn().mockResolvedValue(right(Result.ok<void>())) };
    const processedIncomesRepo = {
      getOnlyById: jest.fn().mockResolvedValue(makeProcessedIncome('pi-1', amount)),
    };
    const envelopesRepo = {
      getAll: jest.fn().mockResolvedValue(envelopes),
    };
    const fixedExpensesRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn() };
    const transactionsRepo = {
      getDebtTransactionsByMonth: jest.fn().mockResolvedValue([]),
      getMonthlyProcessedCreditsByEnvelope: jest.fn().mockResolvedValue(0),
    };

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    const result = await useCase.execute({ processedIncomesId: 'pi-1' });
    expect(result.isRight()).toBe(true);

    const amounts = createUseCase.execute.mock.calls.map((call) => call[0].amount as number);
    const totalCents = amounts.reduce((sum, v) => sum + Math.round(v * 100), 0);
    return { amounts, total: totalCents / 100 };
  };

  it('distribui R$ 2.900,00 sem perder centavos por arredondamento', async () => {
    const { total } = await runForAmount(2900.0);
    expect(total).toBe(2900.0);
  });

  it('distribui R$ 1.442,69 sem perder centavos por arredondamento', async () => {
    const { total } = await runForAmount(1442.69);
    expect(total).toBe(1442.69);
  });

  it('ao reprocessar (editar renda), apaga apenas créditos/metas pendentes e não recria despesas fixas', async () => {
    const createUseCase = { execute: jest.fn().mockResolvedValue(right(Result.ok<void>())) };
    const processedIncomesRepo = {
      getOnlyById: jest.fn().mockResolvedValue(
        makeProcessedIncome('pi-edit', 2900.0, { isReprocessed: true, shouldAddFixedExpenses: true })
      ),
    };
    const envelopesRepo = { getAll: jest.fn().mockResolvedValue(envelopes) };
    const fixedExpensesRepo = {
      getAll: jest.fn().mockResolvedValue([
        {
          envelopeId: { value: 'env-housing' },
          description: { value: 'Aluguel' },
          amount: { value: 1000 },
          paymentDay: { value: 5 },
          paymentMethod: 'envelope.transaction.payment_method.Pix',
        },
      ]),
    };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn().mockResolvedValue(right(Result.ok<void>())) };
    const transactionsRepo = {
      getDebtTransactionsByMonth: jest.fn().mockResolvedValue([]),
      getMonthlyProcessedCreditsByEnvelope: jest.fn().mockResolvedValue(0),
    };

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    const result = await useCase.execute({ processedIncomesId: 'pi-edit' });
    expect(result.isRight()).toBe(true);
    expect(deleteAll.execute).toHaveBeenCalledWith({
      processedIncomesId: 'pi-edit',
      onlyCredits: true,
      goalsEnvelopeId: 'env-goals',
    });
    const debitCalls = createUseCase.execute.mock.calls.filter((c) => c[0].type === 'Debit');
    expect(debitCalls).toHaveLength(0);
  });

  it('não distribui saldo quando isPendingAllocation é true (aguardando escolha do destinatário)', async () => {
    const createUseCase = { execute: jest.fn().mockResolvedValue(right(Result.ok<void>())) };
    const pendingPI = ProcessedIncomes.create(
      {
        description: Description.create({ description: 'Transferência grupo' }).getValue(),
        userId: Id.create(new UniqueEntityID(USER_ID)).getValue(),
        year: Year.create({ year: 2026 }).getValue(),
        month: Month.create({ month: 12 }).getValue(),
        day: Day.create({ day: 10 }).getValue(),
        totalIncomeProcessed: Balance.create({ balance: 300 }).getValue(),
        processedAt: new Date(),
        isReprocessed: false,
        isSplitted: false,
        shouldAddFixedExpenses: false,
        isPendingAllocation: true,
      },
      new UniqueEntityID('pi-pending')
    ).getValue();

    const processedIncomesRepo = { getOnlyById: jest.fn().mockResolvedValue(pendingPI) };
    const envelopesRepo = { getAll: jest.fn().mockResolvedValue(envelopes) };
    const fixedExpensesRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn() };
    const transactionsRepo = {};

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    const result = await useCase.execute({ processedIncomesId: 'pi-pending' });
    expect(result.isRight()).toBe(true);
    expect(createUseCase.execute).not.toHaveBeenCalled();
  });

  it('aloca o restante não distribuído no envelope de metas quando soma dos envelopes é menor que 100%', async () => {
    const partialEnvelopes = [
      makeEnvelope('env-goals', 'goals', 10, 1),
      makeEnvelope('env-debts', 'debts', 0, 2),
      makeEnvelope('env-housing', 'housing', 40, 3),
      makeEnvelope('env-groceries', 'groceries', 20, 4),
    ];
    const createUseCase = { execute: jest.fn().mockResolvedValue(right(Result.ok<void>())) };
    const processedIncomesRepo = {
      getOnlyById: jest.fn().mockResolvedValue(makeProcessedIncome('pi-partial', 1000)),
    };
    const envelopesRepo = { getAll: jest.fn().mockResolvedValue(partialEnvelopes) };
    const fixedExpensesRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn() };
    const transactionsRepo = {
      getDebtTransactionsByMonth: jest.fn().mockResolvedValue([]),
      getMonthlyProcessedCreditsByEnvelope: jest.fn().mockResolvedValue(0),
    };

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    const result = await useCase.execute({ processedIncomesId: 'pi-partial' });
    expect(result.isRight()).toBe(true);

    const byEnvelope = Object.fromEntries(
      createUseCase.execute.mock.calls.map((c) => [c[0].envelopeId, c[0].amount])
    );
    expect(byEnvelope['env-housing']).toBe(400);
    expect(byEnvelope['env-groceries']).toBe(200);
    expect(byEnvelope['env-goals']).toBe(400); // 10% configurado + 30% restante
  });

  it('aloca 100% da renda no envelope de metas quando nenhum envelope tem percentual alocado', async () => {
    const zeroEnvelopes = [
      makeEnvelope('env-goals', 'goals', 0, 1),
      makeEnvelope('env-debts', 'debts', 0, 2),
      makeEnvelope('env-housing', 'housing', 0, 3),
    ];
    const createUseCase = { execute: jest.fn().mockResolvedValue(right(Result.ok<void>())) };
    const processedIncomesRepo = {
      getOnlyById: jest.fn().mockResolvedValue(makeProcessedIncome('pi-zero', 2500)),
    };
    const envelopesRepo = { getAll: jest.fn().mockResolvedValue(zeroEnvelopes) };
    const fixedExpensesRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn() };
    const transactionsRepo = {
      getDebtTransactionsByMonth: jest.fn().mockResolvedValue([]),
      getMonthlyProcessedCreditsByEnvelope: jest.fn().mockResolvedValue(0),
    };

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    const result = await useCase.execute({ processedIncomesId: 'pi-zero' });
    expect(result.isRight()).toBe(true);
    expect(createUseCase.execute).toHaveBeenCalledTimes(1);
    expect(createUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        envelopeId: 'env-goals',
        amount: 2500,
        type: 'Credit',
      })
    );
  });

  it('aloca o restante não distribuído no envelope de metas preservando dívidas do mês', async () => {
    const partialWithDebts = [
      makeEnvelope('env-goals', 'goals', 10, 1),
      makeEnvelope('env-debts', 'debts', 20, 2),
      makeEnvelope('env-housing', 'housing', 40, 3),
    ];
    const createUseCase = { execute: jest.fn().mockResolvedValue(right(Result.ok<void>())) };
    const processedIncomesRepo = {
      getOnlyById: jest.fn().mockResolvedValue(makeProcessedIncome('pi-debts', 1000)),
    };
    const envelopesRepo = { getAll: jest.fn().mockResolvedValue(partialWithDebts) };
    const fixedExpensesRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn() };
    const transactionsRepo = {
      getDebtTransactionsByMonth: jest.fn().mockResolvedValue([{ amount: { value: 200 } }]),
      getMonthlyProcessedCreditsByEnvelope: jest.fn().mockResolvedValue(0),
    };

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    const result = await useCase.execute({ processedIncomesId: 'pi-debts' });
    expect(result.isRight()).toBe(true);

    const byEnvelope = Object.fromEntries(
      createUseCase.execute.mock.calls.map((c) => [c[0].envelopeId, c[0].amount])
    );
    expect(byEnvelope['env-debts']).toBe(200);
    expect(byEnvelope['env-housing']).toBe(400);
    expect(byEnvelope['env-goals']).toBe(400); // 10% configurado + 30% restante
  });

  it('envelope com valor fixo de R$ 200 recebe apenas R$ 200 no mês mesmo processando R$ 5.000 duas vezes', async () => {
    const mixedEnvelopes = [
      makeEnvelope('env-goals', 'goals', 20, 1),
      makeEnvelope('env-debts', 'debts', 0, 2, { allocationType: 'fixed', fixedAmount: 0 }),
      makeEnvelope('env-streaming', 'streaming', 0, 3, { allocationType: 'fixed', fixedAmount: 200 }),
      makeEnvelope('env-housing', 'housing', 50, 4),
      makeEnvelope('env-groceries', 'groceries', 30, 5),
    ];

    const creditedByEnvelope: Record<string, number> = {};
    const createUseCase = {
      execute: jest.fn().mockImplementation(async (dto: any) => {
        if (dto.type === 'Credit') {
          creditedByEnvelope[dto.envelopeId] = (creditedByEnvelope[dto.envelopeId] ?? 0) + dto.amount;
        }
        return right(Result.ok<void>());
      }),
    };
    const processedIncomesRepo = {
      getOnlyById: jest
        .fn()
        .mockResolvedValueOnce(makeProcessedIncome('pi-1', 5000))
        .mockResolvedValueOnce(makeProcessedIncome('pi-2', 5000)),
    };
    const envelopesRepo = { getAll: jest.fn().mockResolvedValue(mixedEnvelopes) };
    const fixedExpensesRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn() };
    const transactionsRepo = {
      getDebtTransactionsByMonth: jest.fn().mockResolvedValue([]),
      getMonthlyProcessedCreditsByEnvelope: jest
        .fn()
        .mockImplementation(async (envId: string) => creditedByEnvelope[envId] ?? 0),
    };

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    // 1º processamento de R$ 5.000
    const res1 = await useCase.execute({ processedIncomesId: 'pi-1' });
    expect(res1.isRight()).toBe(true);
    expect(creditedByEnvelope['env-streaming']).toBe(200);
    expect(creditedByEnvelope['env-housing']).toBe(2400); // 50% de 4800
    expect(creditedByEnvelope['env-groceries']).toBe(1440); // 30% de 4800
    expect(creditedByEnvelope['env-goals']).toBe(960); // 20% de 4800

    // 2º processamento de R$ 5.000 no mesmo mês
    const res2 = await useCase.execute({ processedIncomesId: 'pi-2' });
    expect(res2.isRight()).toBe(true);
    expect(creditedByEnvelope['env-streaming']).toBe(200); // não recebe acima de R$ 200
    expect(creditedByEnvelope['env-housing']).toBe(4900); // 2400 + 2500
    expect(creditedByEnvelope['env-groceries']).toBe(2940); // 1440 + 1500
    expect(creditedByEnvelope['env-goals']).toBe(1960); // 960 + 1000
  });

  it('envelope de dívidas fica travado no total das parcelas do mês mesmo processando múltiplos salários', async () => {
    const envs = [
      makeEnvelope('env-goals', 'goals', 50, 1),
      makeEnvelope('env-debts', 'debts', 0, 2, { allocationType: 'fixed', fixedAmount: 600 }),
      makeEnvelope('env-housing', 'housing', 50, 3),
    ];

    const creditedByEnvelope: Record<string, number> = {};
    const createUseCase = {
      execute: jest.fn().mockImplementation(async (dto: any) => {
        if (dto.type === 'Credit') {
          creditedByEnvelope[dto.envelopeId] = (creditedByEnvelope[dto.envelopeId] ?? 0) + dto.amount;
        }
        return right(Result.ok<void>());
      }),
    };
    const processedIncomesRepo = {
      getOnlyById: jest
        .fn()
        .mockResolvedValueOnce(makeProcessedIncome('pi-d1', 5000))
        .mockResolvedValueOnce(makeProcessedIncome('pi-d2', 5000)),
    };
    const envelopesRepo = { getAll: jest.fn().mockResolvedValue(envs) };
    const fixedExpensesRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const goalsRepo = { getAll: jest.fn().mockResolvedValue([]) };
    const deleteAll = { execute: jest.fn() };
    const transactionsRepo = {
      getDebtTransactionsByMonth: jest.fn().mockResolvedValue([
        { amount: { value: 350 } },
        { amount: { value: 250 } },
      ]),
      getMonthlyProcessedCreditsByEnvelope: jest
        .fn()
        .mockImplementation(async (envId: string) => creditedByEnvelope[envId] ?? 0),
    };

    const useCase = new Create(
      processedIncomesRepo as any,
      createUseCase as any,
      envelopesRepo as any,
      fixedExpensesRepo as any,
      goalsRepo as any,
      deleteAll as any,
      transactionsRepo as any
    );

    await useCase.execute({ processedIncomesId: 'pi-d1' });
    await useCase.execute({ processedIncomesId: 'pi-d2' });

    expect(creditedByEnvelope['env-debts']).toBe(600);
    expect(creditedByEnvelope['env-housing']).toBe(4700); // 2200 + 2500
    expect(creditedByEnvelope['env-goals']).toBe(4700); // 2200 + 2500
  });
});
