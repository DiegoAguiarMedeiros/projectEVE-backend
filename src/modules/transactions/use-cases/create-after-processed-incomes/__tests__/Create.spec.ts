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

const makeEnvelope = (id: string, name: string, percentage: number, order: number): Envelopes =>
  Envelopes.create(
    {
      name: Name.create({ name }).getValue(),
      userId: Id.create(new UniqueEntityID(USER_ID)).getValue(),
      color: Color.create({ color: '#1877F2' }).getValue(),
      percentage: Percentage.create({ percentage }).getValue(),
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
});
