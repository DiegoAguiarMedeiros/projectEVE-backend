export interface EnvelopesDTO {
  id: string;
  name: string;
  color: string;
  order: number;
  amount?: number;
  percentage: number;
  allocationType?: 'percentage' | 'fixed';
  fixedAmount?: number | null;
  minAmount?: number;
  used?: number;
  userId: string;
  version?: number;
}

export interface BaseEnvelopesDTO {
  name: string;
  color: string;
  order: number;
  percentage: number;
  id: string;
}

export interface EnvelopesWithoutIdDTO extends Omit<
  EnvelopesDTO, 'id'
> { }
export interface EnvelopesUpdateFiledDTO extends Omit<
  EnvelopesDTO, 'id' | 'userId' | 'order' | 'amount'
> { }

export interface EnvelopesIdDTO extends Omit<
  EnvelopesDTO, 'name' | 'color' | 'percentage' | 'order' | 'amount'
> { }

export interface CreateDTO extends EnvelopesWithoutIdDTO {
  id?: string;
}

export interface DeleteDTO extends EnvelopesIdDTO { }

export interface GetByIdDTO extends EnvelopesIdDTO { }

export interface UpdateDTO {
  request: GetByIdDTO;
  fieldUpdate: EnvelopesUpdateFiledDTO;
}