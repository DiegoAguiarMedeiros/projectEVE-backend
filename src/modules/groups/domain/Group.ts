import { Guard } from '../../../shared/core/Guard';
import { Result } from '../../../shared/core/Result';
import { AggregateRoot } from '../../../shared/domain/AggregateRoot';
import { Id } from '../../../shared/domain/Id';
import { UniqueEntityID } from '../../../shared/domain/UniqueEntityID';

export interface GroupProps {
  name: string;
  description?: string | null;
  ownerId: Id;
  createdAt?: Date;
}

export class Group extends AggregateRoot<GroupProps> {
  get name(): string {
    return this.props.name;
  }

  get description(): string | null {
    return this.props.description ?? null;
  }

  get ownerId(): Id {
    return this.props.ownerId;
  }

  get createdAt(): Date {
    return this.props.createdAt ?? new Date();
  }

  public updateName(name: string): void {
    this.props.name = name;
  }

  public updateDescription(description: string | null): void {
    this.props.description = description;
  }

  private constructor(props: GroupProps, id?: UniqueEntityID) {
    super(props, id);
  }

  public static create(props: GroupProps, id?: UniqueEntityID): Result<Group> {
    const guardResult = Guard.againstNullOrUndefinedBulk([
      { argument: props.name, argumentName: 'name' },
      { argument: props.ownerId, argumentName: 'ownerId' },
    ]);

    if (guardResult.isFailure) {
      return Result.fail<Group>('Group: ' + guardResult.getErrorValue());
    }

    const trimmedName = props.name.trim();
    if (!trimmedName || trimmedName.length > 120) {
      return Result.fail<Group>('Group: name must be between 1 and 120 characters');
    }

    return Result.ok<Group>(
      new Group(
        {
          name: trimmedName,
          description: props.description ? props.description.trim() : null,
          ownerId: props.ownerId,
          createdAt: props.createdAt ?? new Date(),
        },
        id
      )
    );
  }
}
