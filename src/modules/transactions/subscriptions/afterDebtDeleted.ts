import { DomainEvents } from "../../../shared/domain/events/DomainEvents";
import { IHandle } from "../../../shared/domain/events/IHandle";
import { DebtDeleted } from "../../debts/domain/events/debtDeleted";
import { DeleteAll } from "../use-cases/delete-all-by-debt-id/DeleteAll";
import { Interface as IEnvelopeRepo } from "../../envelopes/repos/Interface";

export class AfterDebtDeleted implements IHandle<DebtDeleted> {
  private deleteAllByDebtId: DeleteAll;
  private envelopeRepo: IEnvelopeRepo;

  constructor(deleteAllByDebtId: DeleteAll, envelopeRepo: IEnvelopeRepo) {
    this.setupSubscriptions();
    this.deleteAllByDebtId = deleteAllByDebtId;
    this.envelopeRepo = envelopeRepo;
  }

  setupSubscriptions(): void {
    DomainEvents.register(
      DomainEvents.asDomainEventHandler<DebtDeleted>(this.onDebtDeleted.bind(this)),
      DebtDeleted.name
    );
  }

  private async onDebtDeleted(event: DebtDeleted): Promise<void> {
    const { debt } = event;
    try {
      const envelope = await this.envelopeRepo.getOnlyById(debt.envelopeId.value);
      if (!envelope) return;
      await this.deleteAllByDebtId.execute({
        debtId: debt.id.toString(),
        userId: envelope.userId.value,
      });
      console.info(
        `[AfterDebtDeleted]: Successfully executed delete transactions use case AfterDebtDeleted`
      );
    } catch (err) {
      console.info(
        `[AfterDebtDeleted]: Failed to execute delete transactions use case AfterDebtDeleted.`
      );
    }
  }
}
