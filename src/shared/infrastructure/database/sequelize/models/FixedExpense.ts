import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';
import Envelope from './Envelopes';
import CreditCards from './CreditCards';

class FixedExpenses extends Model {
    static associate(models: any) {
        FixedExpenses.belongsTo(models.Envelopes, { foreignKey: 'envelope_id' });
        FixedExpenses.belongsTo(models.CreditCards, { foreignKey: 'credit_card_id', as: 'CreditCard' });
    }
}

FixedExpenses.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        allowNull: false,
        primaryKey: true,
    },
    envelope_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
            model: Envelope,
            key: 'id'
        },
        onDelete: 'cascade',
        onUpdate: 'cascade'
    },
    description: {
        type: DataTypes.STRING(255),
        allowNull: false
    },
    amount: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false
    },
    payment_day: {
        type: DataTypes.INTEGER,
        allowNull: true,
        validate: {
            min: 1,
            max: 31,
        }
    },
    payment_method: {
        type: DataTypes.ENUM(
            'envelope.transaction.payment_method.CreditCard',
            'envelope.transaction.payment_method.DebitCard',
            'envelope.transaction.payment_method.Cash',
            'envelope.transaction.payment_method.BankTransfer',
            'envelope.transaction.payment_method.DirectDebit',
            'envelope.transaction.payment_method.Pix',
            'envelope.transaction.payment_method.Reallocation',
            'envelope.transaction.payment_method.Ticket'
        ),
        allowNull: false,
        defaultValue: 'envelope.transaction.payment_method.Cash'
    },
    credit_card_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: {
            model: CreditCards,
            key: 'id'
        },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE'
    },
    version: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
}, {
    sequelize,
    modelName: 'FixedExpenses',
    tableName: 'fixed_expenses',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
        { fields: ['envelope_id'] },
    ],
});






export default FixedExpenses;
