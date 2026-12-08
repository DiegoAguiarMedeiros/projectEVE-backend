import { Guard } from "../core/Guard";
import { Result } from "../core/Result";
import { Money } from "./Money";
import { ValueObject } from "./ValueObject";



interface BalanceProps {
  balance: number;
  allowNegative?: boolean;
}

export class Balance extends ValueObject<BalanceProps> {

  get value(): number {
    return this.props.balance;
  }

  get cents(): number {
    return Money.toCents(this.props.balance);
  }

  private constructor(props: BalanceProps) {
    super({ balance: Money.round(props.balance) });
  }

  public static create(props: BalanceProps): Result<Balance> {
    const BalanceResult = Guard.againstNullOrUndefined(props.balance, 'Balance');
    if (BalanceResult.isFailure) {
      return Result.fail<Balance>('Balance: ' + BalanceResult.getErrorValue())
    }

    const numericBalance = Number(props.balance);

    if (isNaN(numericBalance) || !Number.isFinite(numericBalance)) {
      return Result.fail<Balance>('Balance must be a valid number');
    }

    const normalized = Money.round(numericBalance);

    if (!props.allowNegative && normalized < 0) {
      return Result.fail<Balance>('Balance cannot be negative');
    }

    return Result.ok<Balance>(new Balance({ ...props, balance: normalized }));
  }
}