import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';

class SyncConflicts extends Model {}

SyncConflicts.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    op_id: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    entity_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    entity_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    action: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    conflict_kind: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    base_version: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    remote_version: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    base_snapshot: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    local_snapshot: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    remote_snapshot: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    auto_merged_snapshot: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    conflicting_fields: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    error_code: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'OPEN',
    },
    resolution: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    resolved_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'SyncConflicts',
    tableName: 'sync_conflicts',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
      { fields: ['user_id', 'status'] },
      { fields: ['user_id', 'entity_id'] },
    ],
  }
);

export default SyncConflicts;
