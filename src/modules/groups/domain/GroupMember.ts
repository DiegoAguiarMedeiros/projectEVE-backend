import { Guard } from '../../../shared/core/Guard';
import { Result } from '../../../shared/core/Result';
import { AggregateRoot } from '../../../shared/domain/AggregateRoot';
import { Id } from '../../../shared/domain/Id';
import { UniqueEntityID } from '../../../shared/domain/UniqueEntityID';

export type GroupMemberRole = 'owner' | 'member';
export type GroupMemberStatus = 'pending' | 'accepted' | 'rejected';

export interface GroupMemberProps {
  groupId: Id;
  userId: Id;
  invitedById?: Id | null;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  userName?: string;
  userEmail?: string;
  userAvatar?: string | null;
  invitedByName?: string;
  groupName?: string;
  groupDescription?: string | null;
  createdAt?: Date;
}

export class GroupMember extends AggregateRoot<GroupMemberProps> {
  get groupId(): Id {
    return this.props.groupId;
  }

  get userId(): Id {
    return this.props.userId;
  }

  get invitedById(): Id | null {
    return this.props.invitedById ?? null;
  }

  get role(): GroupMemberRole {
    return this.props.role;
  }

  get status(): GroupMemberStatus {
    return this.props.status;
  }

  get userName(): string | undefined {
    return this.props.userName;
  }

  get userEmail(): string | undefined {
    return this.props.userEmail;
  }

  get userAvatar(): string | null {
    return this.props.userAvatar ?? null;
  }

  get invitedByName(): string | undefined {
    return this.props.invitedByName;
  }

  get groupName(): string | undefined {
    return this.props.groupName;
  }

  get groupDescription(): string | null | undefined {
    return this.props.groupDescription;
  }

  get createdAt(): Date {
    return this.props.createdAt ?? new Date();
  }

  private constructor(props: GroupMemberProps, id?: UniqueEntityID) {
    super(props, id);
  }

  public static create(props: GroupMemberProps, id?: UniqueEntityID): Result<GroupMember> {
    const guardResult = Guard.againstNullOrUndefinedBulk([
      { argument: props.groupId, argumentName: 'groupId' },
      { argument: props.userId, argumentName: 'userId' },
      { argument: props.role, argumentName: 'role' },
      { argument: props.status, argumentName: 'status' },
    ]);

    if (guardResult.isFailure) {
      return Result.fail<GroupMember>('GroupMember: ' + guardResult.getErrorValue());
    }

    return Result.ok<GroupMember>(
      new GroupMember(
        {
          ...props,
          createdAt: props.createdAt ?? new Date(),
        },
        id
      )
    );
  }
}
