
import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';
import User from './Users';

class CreditCards extends Model { }

CreditCards.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    allowNull: false,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  flag: {
    type: DataTypes.ENUM(
      'Visa',
      'Mastercard',
      'Elo',
      'Hipercard',
      'American Express',
      'Diners Club'
    ),
    allowNull: false,
  },
  type: {
    type: DataTypes.ENUM('Credit', 'Debit', 'Both'),
    allowNull: false,
    defaultValue: 'Credit',
  },
  closing_day: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 1,
      max: 31,
    },
  },
  due_day: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 1,
      max: 31,
    },
  },
  color: {
    type: DataTypes.STRING(20),
    allowNull: true,
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: User,
      key: 'id'
    },
    onDelete: 'cascade',
    onUpdate: 'cascade'
  },
  version: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
  },
}, {
  sequelize,
  modelName: 'CreditCards',
  tableName: 'credit_cards',
  createdAt: 'created_at', 
  updatedAt: 'updated_at',
  timestamps: true,
  indexes: [
    { fields: ['user_id'] },
  ],
});

export default CreditCards;