import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';

class SyncTombstones extends Model {}

SyncTombstones.init(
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
    entity_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    entity_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    last_version: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    last_snapshot: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    deleted_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    modelName: 'SyncTombstones',
    tableName: 'sync_tombstones',
    timestamps: false,
    indexes: [
      { fields: ['user_id', 'entity_type', 'entity_id'] },
      { fields: ['deleted_at'] },
    ],
  }
);

export default SyncTombstones;
