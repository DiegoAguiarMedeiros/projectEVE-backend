import { CardType } from "../domain/CardType";
import { Flags } from "../domain/Flags";


export interface CreditCardDTO {
  id: string;
  name: string;
  flag: Flags;
  type?: CardType;
  closingDay?: number | null;
  dueDay?: number | null;
  color?: string | null;
  active: boolean;
  userId: string;
  version?: number;
}


export interface CreditCardUpdateFiledDTO extends Omit<
  CreditCardDTO,  'id' | 'userId'
> { }

export interface CreditCardIdDTO extends Omit<
  CreditCardDTO, 'name' | 'flag' | 'type' | 'closingDay' | 'dueDay' | 'color' | 'active'
> { }

export interface CreateDTO extends Omit<CreditCardDTO, 'id'> {
  id?: string;
}

export interface DeleteDTO extends CreditCardIdDTO { }

export interface GetByIdDTO extends CreditCardIdDTO { }

export interface UpdateDTO {
  request: GetByIdDTO;
  fieldUpdate: CreditCardUpdateFiledDTO;
}