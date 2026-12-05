import { Result } from "../../../../shared/core/Result";
import { UseCaseError } from "../../../../shared/core/UseCaseError";

export namespace EntriesErrors {
  export class TransactionNotFound extends Result<UseCaseError> {
    constructor(id: string) {
      super(false, {
        message: `Transaction not found: ${id}`,
      } as UseCaseError);
    }
  }

  export class EntryNotFound extends Result<UseCaseError> {
    constructor(id: string) {
      super(false, {
        message: `Transaction entry not found: ${id}`,
      } as UseCaseError);
    }
  }

  export class InvalidEntry extends Result<UseCaseError> {
    constructor(message: string) {
      super(false, { message } as UseCaseError);
    }
  }

  export class ExceedsEnvelopeBudget extends Result<UseCaseError> {
    constructor() {
      super(false, {
        message: `Transaction exceeds the available envelope budget.`,
      } as UseCaseError);
    }
  }
}
