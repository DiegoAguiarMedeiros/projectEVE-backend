import { Result } from '../../../shared/core/Result';
import { UseCaseError } from '../../../shared/core/UseCaseError';

export namespace GroupErrors {
  export class GroupNotFoundError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.not_found' } as UseCaseError);
    }
  }

  export class NotGroupMemberError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.not_member' } as UseCaseError);
    }
  }

  export class NotGroupOwnerError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.not_owner' } as UseCaseError);
    }
  }

  export class ValidationError extends Result<UseCaseError> {
    constructor(message: string) {
      super(false, { message } as UseCaseError);
    }
  }

  export class UserNotFoundByEmailError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.user_not_found' } as UseCaseError);
    }
  }

  export class CannotInviteSelfError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.cannot_invite_self' } as UseCaseError);
    }
  }

  export class AlreadyMemberOrInvitedError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.already_member_or_invited' } as UseCaseError);
    }
  }

  export class InvitationNotFoundError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.invitation_not_found' } as UseCaseError);
    }
  }

  export class ResourceNotFoundError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.resource_not_found' } as UseCaseError);
    }
  }

  export class ShareNotFoundError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.share_not_found' } as UseCaseError);
    }
  }

  export class InvalidTransferError extends Result<UseCaseError> {
    constructor(message: string = 'errors.groups.invalid_transfer') {
      super(false, { message } as UseCaseError);
    }
  }

  export class InsufficientFundsError extends Result<UseCaseError> {
    constructor() {
      super(false, { message: 'errors.groups.insufficient_funds' } as UseCaseError);
    }
  }
}
