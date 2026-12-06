import { aggregateEntries } from "../../../domain/TransactionEntry";
import { Transactions } from "../../../domain/Transactions";
import { Id } from "../../../../../shared/domain/Id";
import { Description } from "../../../../../shared/domain/Description";
import { Balance } from "../../../../../shared/domain/Balance";
import { UniqueEntityID } from "../../../../../shared/domain/UniqueEntityID";
import { AddEntryUseCase } from "../AddEntryUseCase";
import { UpdateEntryStatusUseCase } from "../UpdateEntryStatusUseCase";
import { DeleteEntryUseCase } from "../DeleteEntryUseCase";
import { EntriesErrors } from "../EntriesErrors";

function makeTransaction(entries: any[] = [], status: any = "transaction.status.pending", amount = 50) {
  return Transactions.create(
    {
      envelopeId: Id.create(new UniqueEntityID("env-1")).getValue(),
      description: Description.create({ description: "Uber" }).getValue(),
      amount: Balance.create({ balance: amount }).getValue(),
      date: new Date("2026-12-01T12:00:00"),
      referenceYear: 2026,
      referenceMonth: 12,
      type: "Debit",
      status,
      paymentMethod: "envelope.transaction.payment_method.DebitCard",
      entries,
    },
    new UniqueEntityID("tx-1")
  ).getValue();
}

describe("Transaction Entries Use Cases", () => {
  describe("aggregateEntries", () => {
    it("sums amounts, picks latest date, and computes partial/completed status", () => {
      const agg = aggregateEntries([
        {
          amount: 20,
          date: new Date("2026-12-02T12:00:00"),
          status: "transaction.status.completed",
          paymentMethod: "envelope.transaction.payment_method.Pix",
        },
        {
          amount: 35.5,
          date: new Date("2026-12-10T12:00:00"),
          status: "transaction.status.pending",
          paymentMethod: "envelope.transaction.payment_method.CreditCard",
          creditCardId: "cc-1",
        },
      ]);
      expect(agg.totalAmount).toBe(55.5);
      expect(agg.completedAmount).toBe(20);
      expect(agg.status).toBe("transaction.status.pending");
      expect(agg.latestDate.getDate()).toBe(10);
      expect(agg.paymentMethod).toBeUndefined();
      expect(agg.creditCardId).toBeUndefined();

      const aggSingle = aggregateEntries([
        {
          amount: 20,
          date: new Date("2026-12-02T12:00:00"),
          status: "transaction.status.completed",
          paymentMethod: "envelope.transaction.payment_method.CreditCard",
          creditCardId: "cc-1",
        },
      ]);
      expect(aggSingle.paymentMethod).toBe("envelope.transaction.payment_method.CreditCard");
      expect(aggSingle.creditCardId).toBe("cc-1");

      const aggAllPaid = aggregateEntries([
        { amount: 20, date: new Date("2026-12-02T12:00:00"), status: "transaction.status.completed" },
        { amount: 35.5, date: new Date("2026-12-10T12:00:00"), status: "transaction.status.completed" },
      ]);
      expect(aggAllPaid.status).toBe("transaction.status.completed");
      expect(aggAllPaid.completedAmount).toBe(55.5);
    });
  });

  it("AddEntryUseCase materializes legacy entry, adds new entry, and syncs aggregates", async () => {
    const legacyTx = makeTransaction([], "transaction.status.pending", 25);
    const repo: any = {
      getById: jest.fn().mockResolvedValue(legacyTx),
      createEntry: jest.fn().mockImplementation(async (_txId, entry) => ({ id: "e-new", ...entry })),
      getEntriesByTransactionId: jest.fn().mockResolvedValue([
        { id: "e-1", transactionId: "tx-1", amount: 25, date: new Date("2026-12-01T12:00:00"), status: "transaction.status.pending" },
        { id: "e-2", transactionId: "tx-1", amount: 30, date: new Date("2026-12-05T12:00:00"), status: "transaction.status.pending" },
      ]),
      syncTransactionAggregates: jest.fn().mockResolvedValue(undefined),
    };
    const envelopeRepo: any = {
      getAmount: jest.fn().mockResolvedValue(100),
      adjustAmount: jest.fn().mockResolvedValue(undefined),
    };

    const useCase = new AddEntryUseCase(repo, envelopeRepo);
    const result = await useCase.execute({
      transactionId: "tx-1",
      userId: "user-1",
      amount: 30,
      date: "2026-12-05",
      note: "Corrida centro",
      paymentMethod: "envelope.transaction.payment_method.Pix",
    });

    expect(result.isRight()).toBe(true);
    expect(repo.createEntry).toHaveBeenCalledTimes(2);
    expect(repo.createEntry).toHaveBeenNthCalledWith(
      1,
      "tx-1",
      expect.objectContaining({
        paymentMethod: "envelope.transaction.payment_method.DebitCard",
      })
    );
    expect(repo.createEntry).toHaveBeenNthCalledWith(
      2,
      "tx-1",
      expect.objectContaining({
        paymentMethod: "envelope.transaction.payment_method.Pix",
      })
    );
    expect(repo.syncTransactionAggregates).toHaveBeenCalledWith(
      "tx-1",
      55,
      expect.any(Date),
      "transaction.status.pending",
      null,
      null
    );
    expect(envelopeRepo.adjustAmount).not.toHaveBeenCalled();
  });

  it("UpdateEntryStatusUseCase blocks when exceeding envelope budget and adjusts when valid", async () => {
    const tx = makeTransaction([
      { id: "e-1", transactionId: "tx-1", amount: 40, date: new Date("2026-12-02T12:00:00"), status: "transaction.status.pending" },
    ]);
    const repo: any = {
      getById: jest.fn().mockResolvedValue(tx),
      getEntryById: jest.fn().mockResolvedValue({
        id: "e-1",
        transactionId: "tx-1",
        amount: 40,
        date: new Date("2026-12-02T12:00:00"),
        status: "transaction.status.pending",
      }),
      updateEntryStatus: jest.fn().mockResolvedValue(true),
      getEntriesByTransactionId: jest.fn().mockResolvedValue([
        { id: "e-1", transactionId: "tx-1", amount: 40, date: new Date("2026-12-02T12:00:00"), status: "transaction.status.completed" },
      ]),
      syncTransactionAggregates: jest.fn().mockResolvedValue(undefined),
    };
    const envelopeRepo: any = {
      getAmount: jest.fn().mockResolvedValue(20),
      adjustAmount: jest.fn().mockResolvedValue(undefined),
    };

    const useCase = new UpdateEntryStatusUseCase(repo, envelopeRepo);
    const failRes = await useCase.execute({
      transactionId: "tx-1",
      entryId: "e-1",
      userId: "user-1",
      status: "transaction.status.completed",
    });
    expect(failRes.isLeft()).toBe(true);
    expect(failRes.value).toBeInstanceOf(EntriesErrors.ExceedsEnvelopeBudget);

    envelopeRepo.getAmount.mockResolvedValue(100);
    const okRes = await useCase.execute({
      transactionId: "tx-1",
      entryId: "e-1",
      userId: "user-1",
      status: "transaction.status.completed",
    });
    expect(okRes.isRight()).toBe(true);
    expect(envelopeRepo.adjustAmount).toHaveBeenCalledWith("env-1", -40, 2026, 12);
  });

  it("DeleteEntryUseCase deletes parent transaction when last entry is removed and refunds completed amount", async () => {
    const tx = makeTransaction([
      { id: "e-1", transactionId: "tx-1", amount: 40, date: new Date("2026-12-02T12:00:00"), status: "transaction.status.completed" },
    ]);
    const repo: any = {
      getById: jest.fn().mockResolvedValue(tx),
      getEntryById: jest.fn().mockResolvedValue({
        id: "e-1",
        transactionId: "tx-1",
        amount: 40,
        date: new Date("2026-12-02T12:00:00"),
        status: "transaction.status.completed",
      }),
      deleteEntry: jest.fn().mockResolvedValue(true),
      getEntriesByTransactionId: jest.fn().mockResolvedValue([]),
      delete: jest.fn().mockResolvedValue(true),
      syncTransactionAggregates: jest.fn(),
    };
    const envelopeRepo: any = {
      adjustAmount: jest.fn().mockResolvedValue(undefined),
    };

    const useCase = new DeleteEntryUseCase(repo, envelopeRepo);
    const res = await useCase.execute({
      transactionId: "tx-1",
      entryId: "e-1",
      userId: "user-1",
    });

    expect(res.isRight()).toBe(true);
    expect(envelopeRepo.adjustAmount).toHaveBeenCalledWith("env-1", 40, 2026, 12);
    expect(repo.delete).toHaveBeenCalledWith("tx-1");
  });
});
