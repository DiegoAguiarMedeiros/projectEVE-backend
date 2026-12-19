import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';

class GroupMembers extends Model {
  static associate(models: any) {
    GroupMembers.belongsTo(models.Groups, { foreignKey: 'group_id', as: 'Group' });
    GroupMembers.belongsTo(models.Users, { foreignKey: 'user_id', as: 'User' });
    GroupMembers.belongsTo(models.Users, { foreignKey: 'invited_by_id', as: 'InvitedBy' });
  }
}

GroupMembers.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
      primaryKey: true,
    },
    group_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'groups',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    invited_by_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    role: {
      type: DataTypes.ENUM('owner', 'member'),
      allowNull: false,
      defaultValue: 'member',
    },
    status: {
      type: DataTypes.ENUM('pending', 'accepted', 'rejected'),
      allowNull: false,
      defaultValue: 'pending',
    },
  },
  {
    sequelize,
    modelName: 'GroupMembers',
    tableName: 'group_members',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
      {
        unique: true,
        name: 'group_members_group_id_user_id_unique',
        fields: ['group_id', 'user_id'],
      },
      { fields: ['user_id', 'status'] },
    ],
  }
);

export default GroupMembers;
