import { ReprocessMonthUseCase } from '../ReprocessMonthUseCase';
import { ReprocessMonthErrors } from '../ReprocessMonthErrors';
import { AppError } from '../../../../../shared/core/AppError';
import { IncomesMap } from '../../../../incomes/mappers';
import { UniqueEntityID } from '../../../../../shared/domain/UniqueEntityID';
import { right, Result } from '../../../../../shared/core/Result';

const makeProcessedIncomesRepo = () => ({
  getAll: jest.fn(),
  getAllByYearMonth: jest.fn(),
  countAllByYearMonth: jest.fn(),
  create: jest.fn(),
  getById: jest.fn(),
  getOnlyById: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  deleteAll: jest.fn(),
  getProcessedMonth: jest.fn(),
  getTotalbyMonth: jest.fn(),
});

const makeIncomesRepo = () => ({
  getAll: jest.fn(),
  create: jest.fn(),
  getById: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  getTotal: jest.fn(),
  deleteAll: jest.fn(),
});

const makeDeleteAllTransactions = () => ({
  execute: jest.fn().mockResolvedValue(right(Result.ok<void>())),
});

const makeTransactionsRepo = () => ({
  detachProcessedIncomes: jest.fn().mockResolvedValue(undefined),
  existsByEnvelopeDescriptionAndMonth: jest.fn().mockResolvedValue(false),
});

const makeEnvelopesRepo = () => ({
  getAll: jest.fn().mockResolvedValue([
    { id: new UniqueEntityID('env-health'), name: { value: 'Saúde' }, percentage: { value: 80 } },
    { id: new UniqueEntityID('env-goals'), name: { value: 'goals' }, percentage: { value: 20 } },
  ]),
});

const makeIncome = (overrides = {}) =>
  IncomesMap.toDomain({
    id: 'inc-uuid-1',
    description: 'Salário Principal',
    amount: 5000,
    payment_day: 5,
    user_id: 'user-uuid',
    ...overrides,
  });

describe('ReprocessMonthUseCase', () => {
  let useCase: ReprocessMonthUseCase;
  let processedIncomesRepo: ReturnType<typeof makeProcessedIncomesRepo>;
  let incomesRepo: ReturnType<typeof makeIncomesRepo>;
  let deleteAllTransactions: ReturnType<typeof makeDeleteAllTransactions>;
  let transactionsRepo: ReturnType<typeof makeTransactionsRepo>;
  let envelopesRepo: ReturnType<typeof makeEnvelopesRepo>;

  beforeEach(() => {
    processedIncomesRepo = makeProcessedIncomesRepo();
    incomesRepo = makeIncomesRepo();
    deleteAllTransactions = makeDeleteAllTransactions();
    transactionsRepo = makeTransactionsRepo();
    envelopesRepo = makeEnvelopesRepo();
    useCase = new ReprocessMonthUseCase(
      processedIncomesRepo as any,
      incomesRepo as any,
      deleteAllTransactions as any,
      transactionsRepo as any,
      envelopesRepo as any,
    );
  });

  it('deve permitir reprocessar mesmo quando a soma das porcentagens dos envelopes é menor que 100', async () => {
    envelopesRepo.getAll.mockResolvedValue([
      { id: new UniqueEntityID('env-1'), name: { value: 'Saúde' }, percentage: { value: 50 } },
      { id: new UniqueEntityID('env-goals'), name: { value: 'goals' }, percentage: { value: 0 } },
    ]);
    incomesRepo.getAll.mockResolvedValue([makeIncome()]);
    processedIncomesRepo.getAllByYearMonth.mockResolvedValue([]);
    processedIncomesRepo.create.mockResolvedValue(undefined);

    const result = await useCase.execute({ userId: 'user-uuid', year: 2026, month: 12 });
    expect(result.isRight()).toBe(true);
    expect(processedIncomesRepo.create).toHaveBeenCalledTimes(1);
  });

  it('deve retornar NoIncomesFound quando usuário não tem rendas cadastradas', async () => {
    incomesRepo.getAll.mockResolvedValue([]);
    const result = await useCase.execute({ userId: 'user-uuid', year: 2026, month: 12 });
    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(ReprocessMonthErrors.NoIncomesFound);
  });

  it('deve remover apenas créditos e metas pendentes, desvinculando contas fixas existentes', async () => {
    incomesRepo.getAll.mockResolvedValue([makeIncome()]);
    processedIncomesRepo.getAllByYearMonth.mockResolvedValue([
      { id: new UniqueEntityID('old-pi-1') },
    ]);
    processedIncomesRepo.delete.mockResolvedValue(true);
    processedIncomesRepo.create.mockResolvedValue(undefined);

    const result = await useCase.execute({ userId: 'user-uuid', year: 2026, month: 12 });

    expect(result.isRight()).toBe(true);
    expect(deleteAllTransactions.execute).toHaveBeenCalledWith({
      processedIncomesId: 'old-pi-1',
      onlyCredits: true,
      goalsEnvelopeId: 'env-goals',
    });
    expect(transactionsRepo.detachProcessedIncomes).toHaveBeenCalledWith('old-pi-1');
    expect(processedIncomesRepo.delete).toHaveBeenCalledWith('old-pi-1');
    expect(processedIncomesRepo.create).toHaveBeenCalledTimes(1);

    const [createdPi] = processedIncomesRepo.create.mock.calls[0];
    expect(createdPi.shouldAddFixedExpenses).toBe(true);
    expect(createdPi.isReprocessed).toBe(false);
    expect(createdPi.isSplitted).toBe(true);
  });

  it('deve marcar shouldAddFixedExpenses=true apenas no primeiro income ao reprocessar múltiplos salários', async () => {
    incomesRepo.getAll.mockResolvedValue([
      makeIncome({ id: 'inc-1', description: 'Salário 1' }),
      makeIncome({ id: 'inc-2', description: 'Salário 2' }),
    ]);
    processedIncomesRepo.getAllByYearMonth.mockResolvedValue([]);
    processedIncomesRepo.create.mockResolvedValue(undefined);

    const result = await useCase.execute({ userId: 'user-uuid', year: 2026, month: 12 });

    expect(result.isRight()).toBe(true);
    expect(processedIncomesRepo.create).toHaveBeenCalledTimes(2);
    expect(processedIncomesRepo.create.mock.calls[0][0].shouldAddFixedExpenses).toBe(true);
    expect(processedIncomesRepo.create.mock.calls[1][0].shouldAddFixedExpenses).toBe(false);
  });

  it('deve retornar UnexpectedError quando ocorre exceção inesperada', async () => {
    incomesRepo.getAll.mockRejectedValue(new Error('DB offline'));
    const result = await useCase.execute({ userId: 'user-uuid', year: 2026, month: 12 });
    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(AppError.UnexpectedError);
  });
});
