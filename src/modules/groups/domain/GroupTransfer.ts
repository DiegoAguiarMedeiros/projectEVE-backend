import { Guard } from '../../../shared/core/Guard';
import { Result } from '../../../shared/core/Result';
import { AggregateRoot } from '../../../shared/domain/AggregateRoot';
import { Balance } from '../../../shared/domain/Balance';
import { Id } from '../../../shared/domain/Id';
import { UniqueEntityID } from '../../../shared/domain/UniqueEntityID';

export interface GroupTransferProps {
  groupId: Id;
  fromUserId: Id;
  toUserId: Id;
  fromEnvelopeId?: Id | null;
  transactionId?: Id | null;
  processedIncomeId?: Id | null;
  amount: Balance;
  description: string;
  month: number;
  year: number;
  fromUserName?: string;
  toUserName?: string;
  fromEnvelopeName?: string;
  createdAt?: Date;
}

export class GroupTransfer extends AggregateRoot<GroupTransferProps> {
  get groupId(): Id {
    return this.props.groupId;
  }

  get fromUserId(): Id {
    return this.props.fromUserId;
  }

  get toUserId(): Id {
    return this.props.toUserId;
  }

  get fromEnvelopeId(): Id | null {
    return this.props.fromEnvelopeId ?? null;
  }

  get transactionId(): Id | null {
    return this.props.transactionId ?? null;
  }

  get processedIncomeId(): Id | null {
    return this.props.processedIncomeId ?? null;
  }

  get amount(): Balance {
    return this.props.amount;
  }

  get description(): string {
    return this.props.description;
  }

  get month(): number {
    return this.props.month;
  }

  get year(): number {
    return this.props.year;
  }

  get fromUserName(): string | undefined {
    return this.props.fromUserName;
  }

  get toUserName(): string | undefined {
    return this.props.toUserName;
  }

  get fromEnvelopeName(): string | undefined {
    return this.props.fromEnvelopeName;
  }

  get createdAt(): Date {
    return this.props.createdAt ?? new Date();
  }

  private constructor(props: GroupTransferProps, id?: UniqueEntityID) {
    super(props, id);
  }

  public static create(props: GroupTransferProps, id?: UniqueEntityID): Result<GroupTransfer> {
    const guardResult = Guard.againstNullOrUndefinedBulk([
      { argument: props.groupId, argumentName: 'groupId' },
      { argument: props.fromUserId, argumentName: 'fromUserId' },
      { argument: props.toUserId, argumentName: 'toUserId' },
      { argument: props.amount, argumentName: 'amount' },
      { argument: props.description, argumentName: 'description' },
      { argument: props.month, argumentName: 'month' },
      { argument: props.year, argumentName: 'year' },
    ]);

    if (guardResult.isFailure) {
      return Result.fail<GroupTransfer>('GroupTransfer: ' + guardResult.getErrorValue());
    }

    return Result.ok<GroupTransfer>(
      new GroupTransfer(
        {
          ...props,
          createdAt: props.createdAt ?? new Date(),
        },
        id
      )
    );
  }
}
