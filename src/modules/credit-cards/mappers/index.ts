import { CreditCardDTO } from "../dtos";
import { Id } from "../../../shared/domain/Id";
import { Name } from "../../../shared/domain/Name";
import { Mapper } from "../../../shared/mappers/Mapper";
import { CreditCard } from "../domain";
import { Flag } from "../domain";
import { UniqueEntityID } from "../../../shared/domain/UniqueEntityID";


export class CreditCardMap implements Mapper<CreditCard> {
  public static toDTO(CreditCard: CreditCard): CreditCardDTO {
    return {
      id: CreditCard.id.toString(),
      name: CreditCard.name.value,
      flag: CreditCard.flag.value,
      type: CreditCard.type,
      closingDay: CreditCard.closingDay,
      dueDay: CreditCard.dueDay,
      color: CreditCard.color,
      active: CreditCard.active,
      userId: CreditCard.userId.value,
      version: CreditCard.version,
    };
  }

  public static toDomain(raw: any): CreditCard {
    const NameOrError = Name.create({ name: raw.name });
    const FlagOrError = Flag.create({ flag: raw.flag });
    const UserIdOrError = Id.create(raw.user_id);

    if (NameOrError.isFailure) {
      throw new Error('Invalid use name');
    }
    if (UserIdOrError.isFailure) {
      throw new Error('Invalid use id');
    }

    const CreditCardOrError = CreditCard.create(
      {
        name: NameOrError.getValue(),
        flag: FlagOrError.getValue(),
        type: raw.type ?? 'Credit',
        closingDay: raw.closing_day ?? null,
        dueDay: raw.due_day ?? null,
        color: raw.color ?? null,
        userId: UserIdOrError.getValue(),
        active: raw.active,
      }, new UniqueEntityID(raw.id));

    if (CreditCardOrError.isFailure) {
      throw new Error('Failed to create CreditCard');
    }
    const card = CreditCardOrError.getValue();
    if (raw.version != null) card.setVersion(Number(raw.version));
    return card;
  }

  public static async toPersistence(CreditCard: CreditCard): Promise<any> {

    return {
      id: CreditCard.id.toString(),
      name: CreditCard.name.value,
      flag: CreditCard.flag.value,
      type: CreditCard.type,
      closing_day: CreditCard.closingDay,
      due_day: CreditCard.dueDay,
      color: CreditCard.color,
      active: CreditCard.active,
      user_id: CreditCard.userId.value,
    };
  }
}
