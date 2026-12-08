import { Guard } from "../core/Guard";
import { Result } from "../core/Result";
import { Money } from "./Money";
import { ValueObject } from "./ValueObject";


interface PercentageProps {
  percentage: number
}

export class Percentage extends ValueObject<PercentageProps> {
  public static maxLength: number = 100;
  public static minLength: number = 0;

  get value(): number {
    return this.props.percentage;
  }

  get basisPoints(): number {
    return Money.toCents(this.props.percentage);
  }

  get scaledUnits(): number {
    return Money.toPercentageUnits(this.props.percentage);
  }

  private constructor(props: PercentageProps) {
    super({ percentage: Money.roundPercentage(props.percentage) });
  }

  public static create(props: PercentageProps): Result<Percentage> {
    const flagResult = Guard.againstNullOrUndefined(props.percentage, 'name');
    if (flagResult.isFailure) {
      return Result.fail<Percentage>('Percentage: ' + flagResult.getErrorValue())
    }

    const numericPercentage = Number(props.percentage);
    if (Number.isNaN(numericPercentage) || !Number.isFinite(numericPercentage)) {
      return Result.fail<Percentage>('Percentage: name must be a valid number');
    }

    const normalized = Money.roundPercentage(numericPercentage);

    const minLengthResult = Guard.inRange(normalized, this.minLength, this.maxLength, 'name');
    if (minLengthResult.isFailure) {
      return Result.fail<Percentage>('Percentage: ' + minLengthResult.getErrorValue())
    }


    return Result.ok<Percentage>(new Percentage({ percentage: normalized }));
  }
}
