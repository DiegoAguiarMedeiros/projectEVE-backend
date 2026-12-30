import { ConflictKind, SyncAction, SyncEntityType } from '../dtos';

export const COMPARABLE_FIELDS: Record<SyncEntityType, string[]> = {
  transactions: [
    'description',
    'amount',
    'date',
    'referenceYear',
    'referenceMonth',
    'type',
    'status',
    'paymentMethod',
    'creditCardId',
    'envelopeId',
  ],
  'transaction-entries': [
    'amount',
    'date',
    'note',
    'status',
    'paymentMethod',
    'creditCardId',
  ],
  'credit-cards': ['name', 'flag', 'type', 'closingDay', 'dueDay', 'color'],
  debts: [
    'description',
    'amount',
    'installmentsTotal',
    'installmentsPaid',
    'status',
    'debtType',
    'creditCardId',
    'envelopeId',
    'startDate',
  ],
  envelopes: [
    'name',
    'color',
    'percentage',
    'allocationType',
    'fixedAmount',
    'order',
  ],
  'fixed-expenses': [
    'description',
    'amount',
    'paymentDay',
    'paymentMethod',
    'creditCardId',
    'envelopeId',
  ],
  goals: [
    'description',
    'amount',
    'amountTotal',
    'percentage',
    'deadline',
    'monthYear',
  ],
  incomes: ['description', 'amount', 'paymentDay'],
  'processed-incomes': [
    'description',
    'day',
    'month',
    'year',
    'totalIncomeProcessed',
    'isSplitted',
    'envelopeId',
  ],
};

const NUMERIC_FIELDS = new Set([
  'amount',
  'amountTotal',
  'fixedAmount',
  'totalIncomeProcessed',
  'percentage',
  'order',
  'closingDay',
  'dueDay',
  'paymentDay',
  'installmentsTotal',
  'installmentsPaid',
  'deadline',
  'day',
  'month',
  'year',
  'referenceYear',
  'referenceMonth',
]);

const PERCENTAGE_FIELDS = new Set(['percentage']);

const DATE_ONLY_FIELDS = new Set(['date', 'startDate']);

export function normalizeFieldValue(field: string, value: unknown): any {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (DATE_ONLY_FIELDS.has(field)) {
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) return null;
      return value.toISOString().slice(0, 10);
    }
    if (typeof value === 'string') {
      const isoMatch = value.match(/^(\d{4}-\d{2}-\d{2})/);
      if (isoMatch) return isoMatch[1];
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString().slice(0, 10);
      }
    }
    return String(value);
  }

  if (NUMERIC_FIELDS.has(field)) {
    const num = Number(value);
    if (Number.isNaN(num)) return null;
    if (PERCENTAGE_FIELDS.has(field)) {
      return Number(num.toFixed(12));
    }
    return Number(num.toFixed(2));
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    return value.trim();
  }

  return value;
}

export function valuesEqual(field: string, a: unknown, b: unknown): boolean {
  const na = normalizeFieldValue(field, a);
  const nb = normalizeFieldValue(field, b);
  return JSON.stringify(na) === JSON.stringify(nb);
}

export interface ThreeWayMergeInput {
  entityType: SyncEntityType;
  action: SyncAction;
  baseVersion?: number | null;
  remoteVersion?: number | null;
  baseSnapshot?: Record<string, any> | null;
  localSnapshot?: Record<string, any> | null;
  remoteSnapshot?: Record<string, any> | null;
}

export interface ThreeWayMergeResult {
  outcome: 'FAST_FORWARD' | 'AUTO_MERGED' | 'CONFLICT';
  conflictKind?: ConflictKind;
  conflictingFields: string[];
  mergedSnapshot: Record<string, any> | null;
  localChangedFields: string[];
  remoteChangedFields: string[];
}

/**
 * Git-style 3-way merge comparing BASE (common ancestor at offline edit time),
 * OURS (local mobile payload), and THEIRS (current PostgreSQL row).
 */
export function computeThreeWayMerge(input: ThreeWayMergeInput): ThreeWayMergeResult {
  const {
    entityType,
    action,
    baseVersion,
    remoteVersion,
    baseSnapshot,
    localSnapshot,
    remoteSnapshot,
  } = input;

  const fields = COMPARABLE_FIELDS[entityType] || [];
  const local = localSnapshot || {};
  const base = baseSnapshot || null;

  // CREATE operations don't merge; caller checks existence/idempotency separately.
  if (action === 'CREATE') {
    return {
      outcome: 'FAST_FORWARD',
      conflictingFields: [],
      mergedSnapshot: localSnapshot || null,
      localChangedFields: fields.filter((f) => local[f] !== undefined),
      remoteChangedFields: [],
    };
  }

  // Case 1: Remote entity no longer exists (deleted on server/Web while edited offline)
  if (!remoteSnapshot) {
    if (action === 'DELETE') {
      // Both sides deleted -> idempotent fast-forward
      return {
        outcome: 'FAST_FORWARD',
        conflictingFields: [],
        mergedSnapshot: null,
        localChangedFields: [],
        remoteChangedFields: [],
      };
    }

    return {
      outcome: 'CONFLICT',
      conflictKind: 'MODIFY_DELETE',
      conflictingFields: fields.filter((f) => local[f] !== undefined && (!base || !valuesEqual(f, base[f], local[f]))),
      mergedSnapshot: localSnapshot || null,
      localChangedFields: fields.filter((f) => local[f] !== undefined && (!base || !valuesEqual(f, base[f], local[f]))),
      remoteChangedFields: [],
    };
  }

  const remote = remoteSnapshot;
  const resolvedBaseVersion = baseVersion ?? null;
  const resolvedRemoteVersion = remoteVersion ?? Number(remote.version ?? 1);

  // Case 2: DELETE on App vs remote state
  if (action === 'DELETE') {
    // Check if remote was modified since BASE
    const remoteChangedFields = base
      ? fields.filter((f) => !valuesEqual(f, base[f], remote[f]))
      : [];
    const versionAdvanced =
      resolvedBaseVersion !== null && resolvedRemoteVersion > resolvedBaseVersion;

    if (remoteChangedFields.length > 0 || (base === null && versionAdvanced)) {
      return {
        outcome: 'CONFLICT',
        conflictKind: 'DELETE_MODIFY',
        conflictingFields: remoteChangedFields,
        mergedSnapshot: remote,
        localChangedFields: [],
        remoteChangedFields,
      };
    }

    return {
      outcome: 'FAST_FORWARD',
      conflictingFields: [],
      mergedSnapshot: null,
      localChangedFields: [],
      remoteChangedFields: [],
    };
  }

  // Case 3: UPDATE / PATCH_STATUS when remote version equals baseVersion -> clean fast-forward
  if (
    resolvedBaseVersion !== null &&
    resolvedRemoteVersion === resolvedBaseVersion &&
    (!base || fields.every((f) => valuesEqual(f, base[f], remote[f])))
  ) {
    const merged: Record<string, any> = { ...remote };
    const localChangedFields: string[] = [];
    for (const f of fields) {
      if (f in local && local[f] !== undefined) {
        if (!base || !valuesEqual(f, base[f], local[f])) {
          localChangedFields.push(f);
        }
        merged[f] = local[f];
      }
    }
    return {
      outcome: 'FAST_FORWARD',
      conflictingFields: [],
      mergedSnapshot: merged,
      localChangedFields,
      remoteChangedFields: [],
    };
  }

  // Case 4: No BASE snapshot available to diff -> conservatively flag collision on differing fields
  if (!base) {
    const differingFields = fields.filter(
      (f) => f in local && local[f] !== undefined && !valuesEqual(f, local[f], remote[f])
    );
    if (differingFields.length === 0) {
      return {
        outcome: 'AUTO_MERGED',
        conflictingFields: [],
        mergedSnapshot: { ...remote },
        localChangedFields: [],
        remoteChangedFields: [],
      };
    }
    return {
      outcome: 'CONFLICT',
      conflictKind: 'FIELD_COLLISION',
      conflictingFields: differingFields,
      mergedSnapshot: { ...remote, ...local },
      localChangedFields: differingFields,
      remoteChangedFields: differingFields,
    };
  }

  // Case 5: True 3-way merge using BASE, OURS (local), THEIRS (remote)
  const localChangedFields: string[] = [];
  const remoteChangedFields: string[] = [];
  const conflictingFields: string[] = [];
  const merged: Record<string, any> = { ...remote };

  for (const field of fields) {
    const hasLocalField = field in local && local[field] !== undefined;
    const localChanged = hasLocalField && !valuesEqual(field, base[field], local[field]);
    const remoteChanged = !valuesEqual(field, base[field], remote[field]);

    if (localChanged) localChangedFields.push(field);
    if (remoteChanged) remoteChangedFields.push(field);

    if (localChanged && !remoteChanged) {
      // Only OURS changed this field -> take local value cleanly
      merged[field] = local[field];
    } else if (!localChanged && remoteChanged) {
      // Only THEIRS changed this field -> keep remote value cleanly
      merged[field] = remote[field];
    } else if (localChanged && remoteChanged) {
      if (valuesEqual(field, local[field], remote[field])) {
        // Both sides changed to the exact same value -> convergent clean merge
        merged[field] = remote[field];
      } else {
        // True Git conflict: both sides changed the same field differently
        conflictingFields.push(field);
        // Default suggestion in preview uses local, user chooses in UI
        merged[field] = local[field];
      }
    }
  }

  if (conflictingFields.length > 0) {
    return {
      outcome: 'CONFLICT',
      conflictKind: 'FIELD_COLLISION',
      conflictingFields,
      mergedSnapshot: merged,
      localChangedFields,
      remoteChangedFields,
    };
  }

  return {
    outcome: remoteChangedFields.length > 0 ? 'AUTO_MERGED' : 'FAST_FORWARD',
    conflictingFields: [],
    mergedSnapshot: merged,
    localChangedFields,
    remoteChangedFields,
  };
}
