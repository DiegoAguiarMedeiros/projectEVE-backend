import { DebtsStatus, DebtType } from "../domain";



export interface DebtDTO {
    id: string;
    envelopeId: string;
    description: string;
    amount: number;
    installmentsTotal: number;
    installmentsPaid: number;
    paymentDay: number;
    status: DebtsStatus;
    debtType?: DebtType;
    creditCardId?: string | null;
    startDate?: Date | string | null;
    version?: number;
}

export interface DebtWithoutIdAndEnvelopeIdDTO extends Omit<
    DebtDTO, 'id'
> { }

export interface DebtUpdateFieldsDTO extends Omit<
    DebtDTO, 'id' | 'userId' | 'envelopeId'
> { }

export interface CreateDTO extends Omit<DebtWithoutIdAndEnvelopeIdDTO, 'paymentDay'> {
    id?: string;
    userId: string;
    paymentDay?: number;
}

export interface DebtIdDTO extends Omit<
    DebtDTO, 'description' | 'amount' | 'installmentsTotal' | 'installmentsPaid' | 'paymentDay' | 'status' | 'envelopeId' | 'debtType' | 'creditCardId' | 'startDate'
> { }

export interface DeleteDTO extends DebtIdDTO {
    userId: string;
}

export interface GetByIdDTO extends DebtIdDTO {
    userId: string;
}

export interface UpdateDTO {
    request: GetByIdDTO;
    fieldUpdate: DebtUpdateFieldsDTO;
}