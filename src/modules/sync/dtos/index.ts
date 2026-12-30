export type SyncEntityType =
  | 'envelopes'
  | 'credit-cards'
  | 'incomes'
  | 'fixed-expenses'
  | 'goals'
  | 'debts'
  | 'processed-incomes'
  | 'transactions'
  | 'transaction-entries';

export type SyncAction = 'CREATE' | 'UPDATE' | 'PATCH_STATUS' | 'DELETE';

export type ConflictKind =
  | 'FIELD_COLLISION'
  | 'MODIFY_DELETE'
  | 'DELETE_MODIFY'
  | 'DOMAIN_RULE';

export type ConflictResolution = 'KEEP_LOCAL' | 'KEEP_REMOTE' | 'CUSTOM_MERGE';

export interface SyncPushOperation {
  opId: string;
  entityType: SyncEntityType;
  entityId: string;
  parentEntityId?: string;
  action: SyncAction;
  baseVersion?: number | null;
  baseSnapshot?: Record<string, any> | null;
  payload?: Record<string, any> | null;
  clientTimestamp: number;
}

export interface SyncPushResultItem {
  opId: string;
  entityType: SyncEntityType;
  entityId: string;
  status: 'APPLIED' | 'AUTO_MERGED' | 'CONFLICT' | 'FAILED';
  version?: number;
  mergedSnapshot?: Record<string, any> | null;
  conflictId?: string;
  errorCode?: string;
}

export interface SyncConflictDTO {
  id: string;
  userId: string;
  opId: string;
  entityType: SyncEntityType;
  entityId: string;
  action: SyncAction;
  conflictKind: ConflictKind;
  baseVersion: number | null;
  remoteVersion: number | null;
  baseSnapshot: Record<string, any> | null;
  localSnapshot: Record<string, any> | null;
  remoteSnapshot: Record<string, any> | null;
  autoMergedSnapshot: Record<string, any> | null;
  conflictingFields: string[];
  errorCode: string | null;
  status: 'OPEN' | 'RESOLVED';
  resolution: ConflictResolution | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface ResolveConflictRequestDTO {
  resolution: ConflictResolution;
  customPayload?: Record<string, any> | null;
}
