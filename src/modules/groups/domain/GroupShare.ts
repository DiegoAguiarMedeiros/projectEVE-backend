import { Guard } from '../../../shared/core/Guard';
import { Result } from '../../../shared/core/Result';
import { AggregateRoot } from '../../../shared/domain/AggregateRoot';
import { Id } from '../../../shared/domain/Id';
import { UniqueEntityID } from '../../../shared/domain/UniqueEntityID';

export type SharedResourceType =
  | 'budget'
  | 'envelope'
  | 'credit_card'
  | 'transaction'
  | 'fixed_expense'
  | 'debt'
  | 'goal'
  | 'income';

export const VALID_SHARED_RESOURCE_TYPES: SharedResourceType[] = [
  'budget',
  'envelope',
  'credit_card',
  'transaction',
  'fixed_expense',
  'debt',
  'goal',
  'income',
];

export interface GroupShareProps {
  groupId: Id;
  ownerUserId: Id;
  targetUserId?: Id | null;
  resourceType: SharedResourceType;
  resourceId: Id;
  includeTransactions?: boolean;
  ownerName?: string;
  ownerEmail?: string;
  targetUserName?: string | null;
  targetUserEmail?: string | null;
  groupName?: string;
  createdAt?: Date;
}

export class GroupShare extends AggregateRoot<GroupShareProps> {
  get groupId(): Id {
    return this.props.groupId;
  }

  get ownerUserId(): Id {
    return this.props.ownerUserId;
  }

  get targetUserId(): Id | null {
    return this.props.targetUserId ?? null;
  }

  get resourceType(): SharedResourceType {
    return this.props.resourceType;
  }

  get resourceId(): Id {
    return this.props.resourceId;
  }

  get includeTransactions(): boolean {
    return this.props.includeTransactions !== false;
  }

  get ownerName(): string | undefined {
    return this.props.ownerName;
  }

  get ownerEmail(): string | undefined {
    return this.props.ownerEmail;
  }

  get targetUserName(): string | null | undefined {
    return this.props.targetUserName;
  }

  get targetUserEmail(): string | null | undefined {
    return this.props.targetUserEmail;
  }

  get groupName(): string | undefined {
    return this.props.groupName;
  }

  get createdAt(): Date {
    return this.props.createdAt ?? new Date();
  }

  private constructor(props: GroupShareProps, id?: UniqueEntityID) {
    super(props, id);
  }

  public static create(props: GroupShareProps, id?: UniqueEntityID): Result<GroupShare> {
    const guardResult = Guard.againstNullOrUndefinedBulk([
      { argument: props.groupId, argumentName: 'groupId' },
      { argument: props.ownerUserId, argumentName: 'ownerUserId' },
      { argument: props.resourceType, argumentName: 'resourceType' },
      { argument: props.resourceId, argumentName: 'resourceId' },
    ]);

    if (guardResult.isFailure) {
      return Result.fail<GroupShare>('GroupShare: ' + guardResult.getErrorValue());
    }

    if (!VALID_SHARED_RESOURCE_TYPES.includes(props.resourceType)) {
      return Result.fail<GroupShare>('GroupShare: invalid resourceType');
    }

    return Result.ok<GroupShare>(
      new GroupShare(
        {
          ...props,
          targetUserId: props.targetUserId ?? null,
          createdAt: props.createdAt ?? new Date(),
        },
        id
      )
    );
  }
}
