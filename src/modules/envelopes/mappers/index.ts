import { EnvelopesDTO } from "../dtos";
import { Percentage } from "../../../shared/domain/Percentage";
import { Color } from "../../../shared/domain/Color";
import { Id } from "../../../shared/domain/Id";
import { Name } from "../../../shared/domain/Name";
import { Mapper } from "../../../shared/mappers/Mapper";
import { Envelopes } from "../domain/Envelopes";
import { UniqueEntityID } from "../../../shared/domain/UniqueEntityID";
import { Balance } from "../../../shared/domain/Balance";
import { AnalyticsCurrentEnvelopesDTO } from "../../graph/dtos";
import { MONTHS } from "../../../shared/constants/months";


export class EnvelopesMap implements Mapper<Envelopes> {

  public static toAnalyticsCurrentEnvelopesDTO(raw: any): AnalyticsCurrentEnvelopesDTO {
    const filtered = raw.filter(
      (item: { 'envelope_amount': any; 'effective_budget': any }) => {
        const sub = parseFloat(item['envelope_amount'] ?? '0');
        const pureVal = parseFloat(item['effective_budget'] ?? '0');
        return sub > 0 || pureVal > 0;
      }
    );

    const result = filtered.reduce(
      (
        acc: { labels: string[]; colors: string[]; subValues: number[]; values: number[]; pureValues: number[]; },
        item: { name: any; color: any; 'envelope_amount': any; 'effective_budget': any; 'total_debit_no_realloc': any }
      ) => {
        const sub = parseFloat(item['envelope_amount'] ?? '0');
        const pureVal = parseFloat(item['effective_budget'] ?? '0');
        const debitNoRealloc = parseFloat(item['total_debit_no_realloc'] ?? '0');

        acc.labels.push(String(item.name));
        acc.colors.push(String(item.color));
        acc.values.push(sub);
        acc.pureValues.push(pureVal);

        const rawUsedPercent = pureVal > 0
          ? (debitNoRealloc / pureVal) * 100
          : (debitNoRealloc > 0 ? 100 : 0);
        const usedPercent = Math.min(100, Math.max(0, rawUsedPercent));
        acc.subValues.push(Number(usedPercent.toFixed(2)));
        return acc;
      },
      { labels: [], colors: [], subValues: [], values: [], pureValues: [] }
    );

    return {
      labels: result.labels,
      colors: result.colors,
      subValues: result.subValues,
      values: result.values,
      pureValues: result.pureValues,
    };
  }


  public static toDTO(envelope: Envelopes): EnvelopesDTO {
    return {
      id: envelope.id.toString(),
      name: envelope.name.value,
      color: envelope.color.value,
      order: envelope.order.value,
      amount: envelope.amount?.value,
      minAmount: envelope.minAmount?.value,
      userId: envelope.userId.value,
      percentage: envelope.percentage.value,
      allocationType: envelope.allocationType,
      fixedAmount: envelope.fixedAmount?.value ?? null,
      used: envelope.used?.value,
      version: envelope.version,
    };
  }

  public static toDomain(raw: any): Envelopes {
    const NameOrError = Name.create({ name: raw.name });
    const UserIdOrError = Id.create(raw.user_id);
    const ColorOrError = Color.create({ color: raw.color });
    const OrderOrError = Balance.create({ balance: raw.order });
    const rawAmount = raw.EnvelopesAmounts?.length > 0 ? (raw.EnvelopesAmounts[0].amount ?? null) : null;
    const AmountOrError = rawAmount !== null ? Balance.create({ balance: rawAmount, allowNegative: true }) : null;
    const PercentageOrError = Percentage.create({ percentage: raw.percentage });
    const MinAmountOrError = raw.minAmount !== null ? Balance.create({ balance: raw.minAmount }) : null;
    const allocationType = raw.allocation_type === 'fixed' ? 'fixed' : 'percentage';
    const FixedAmountOrError =
      raw.fixed_amount !== null && raw.fixed_amount !== undefined
        ? Balance.create({ balance: raw.fixed_amount })
        : null;


    if (NameOrError.isFailure) {
      throw new Error('Invalid use name');
    }
    if (UserIdOrError.isFailure) {
      throw new Error('Invalid use id');
    }
    if (ColorOrError.isFailure) {
      throw new Error('Invalid use color');
    }
    if (OrderOrError.isFailure) {
      throw new Error('Invalid use order');
    }
    if (PercentageOrError.isFailure) {
      throw new Error('Invalid use Percentage');
    }

    const amount = AmountOrError !== null && !AmountOrError.isFailure ? AmountOrError.getValue() : undefined;
    const minAmount = MinAmountOrError !== null && !MinAmountOrError.isFailure ? MinAmountOrError.getValue() : undefined;
    const fixedAmount = FixedAmountOrError !== null && !FixedAmountOrError.isFailure ? FixedAmountOrError.getValue() : undefined;
    const envelopeOrError = Envelopes.create(
      {
        name: NameOrError.getValue(),
        userId: UserIdOrError.getValue(),
        color: ColorOrError.getValue(),
        order: OrderOrError.getValue(),
        amount,
        minAmount,
        percentage: PercentageOrError.getValue(),
        allocationType,
        fixedAmount,
      }, new UniqueEntityID(raw.id));

    if (envelopeOrError.isFailure) {
      throw new Error('Failed to create envelope');
    }
    const env = envelopeOrError.getValue();
    if (raw.version != null) env.setVersion(Number(raw.version));
    return env;
  }

  public static async toPersistence(envelope: Envelopes): Promise<any> {

    return {
      id: envelope.id.toString(),
      name: envelope.name.value,
      color: envelope.color.value,
      order: envelope.order.value,
      percentage: envelope.percentage.value,
      allocation_type: envelope.allocationType,
      fixed_amount: envelope.fixedAmount?.value ?? null,
      user_id: envelope.userId.value,
    };
  }
}
