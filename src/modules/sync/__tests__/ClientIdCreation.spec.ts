import { CreateUseCase as CreateTransactionUseCase } from '../../transactions/use-cases/create/CreateUseCase';
import { CreateUseCase as CreateCreditCardUseCase } from '../../credit-cards/use-cases/create/CreateUseCase';

describe('Client-generated UUID & Idempotency', () => {
  it('Transactions CreateUseCase persists client-provided id and returns existing on duplicate retry', async () => {
    const clientId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const envelopeId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    let createdTx: any = null;

    const txRepo: any = {
      getById: jest.fn(async (id: string) => (createdTx && createdTx.id.toString() === id ? createdTx : null)),
      create: jest.fn(async (tx: any) => {
        createdTx = tx;
      }),
    };
    const envRepo: any = {
      getById: jest.fn(async () => ({ id: { toString: () => envelopeId }, name: { value: 'food' } })),
      getAmount: jest.fn(async () => 1000),
      adjustAmount: jest.fn(async () => {}),
    };

    const useCase = new CreateTransactionUseCase(txRepo, envRepo);

    const payload: any = {
      id: clientId,
      userId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      envelopeId,
      description: 'Almoço',
      amount: 50,
      date: '2026-12-30',
      referenceYear: 2026,
      referenceMonth: 12,
      type: 'Debit',
      status: 'transaction.status.pending',
      paymentMethod: 'envelope.transaction.payment_method.Pix',
    };

    const first = await useCase.execute(payload);
    expect(first.isRight()).toBe(true);
    expect(txRepo.create).toHaveBeenCalledTimes(1);
    expect(createdTx.id.toString()).toBe(clientId);

    // Retry with same UUID should be idempotent
    const second = await useCase.execute(payload);
    expect(second.isRight()).toBe(true);
    expect(txRepo.create).toHaveBeenCalledTimes(1);
  });

  it('CreditCards CreateUseCase persists client-provided id and is idempotent on retry', async () => {
    const clientId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    let createdCard: any = null;

    const cardRepo: any = {
      getById: jest.fn(async (id: string) =>
        createdCard && createdCard.id.toString() === id ? createdCard : null
      ),
      checkName: jest.fn(async () => false),
      create: jest.fn(async (card: any) => {
        createdCard = card;
      }),
    };

    const useCase = new CreateCreditCardUseCase(cardRepo);

    const payload: any = {
      id: clientId,
      userId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      name: 'Nubank',
      flag: 'Mastercard',
      type: 'Credit',
      closingDay: 10,
      dueDay: 17,
      color: '#8E33FF',
      active: true,
    };

    const first = await useCase.execute(payload);
    expect(first.isRight()).toBe(true);
    expect(cardRepo.create).toHaveBeenCalledTimes(1);
    expect(createdCard.id.toString()).toBe(clientId);

    const second = await useCase.execute(payload);
    expect(second.isRight()).toBe(true);
    expect(cardRepo.create).toHaveBeenCalledTimes(1);
  });
});
