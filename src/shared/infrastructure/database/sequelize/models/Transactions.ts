import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/config';
import Envelopes from './Envelopes';
import CreditCards from './CreditCards';

class Transactions extends Model {
    static associate(models: any) {
        this.belongsTo(models.Envelopes, { foreignKey: 'envelope_id', as: 'Envelope' });
        this.belongsTo(models.CreditCards, { foreignKey: 'credit_card_id', as: 'CreditCard' });
        this.hasMany(models.TransactionEntries, { foreignKey: 'transaction_id', as: 'Entries', onDelete: 'CASCADE' });
    }
}

Transactions.init({
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        allowNull: false,
        primaryKey: true
    },
    envelope_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: {
            model: Envelopes,
            key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE'
    },
    processed_incomes_id: {
        type: DataTypes.UUID,
        defaultValue: null,
        allowNull: true,
    },
    debt_id: {
        type: DataTypes.UUID,
        allowNull: true,
    },
    description: {
        type: DataTypes.STRING(255),
        allowNull: false
    },
    credit_card_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: {
            model: CreditCards,
            key: 'id'
        },
        onDelete: 'cascade',
        onUpdate: 'cascade'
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
        allowNull: true
    },
    amount: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false
    },
    date: {
        type: DataTypes.DATEONLY,
        allowNull: false
    },
    reference_year: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    reference_month: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    type: {
        type: DataTypes.ENUM('Credit', 'Debit'),
        allowNull: false,
        defaultValue: 'Debit'
    },
    status: {
        type: DataTypes.ENUM(
            'transaction.status.pending',
            'transaction.status.completed',
            'transaction.status.overdue',
            'transaction.status.cancelled'
        ),
        allowNull: false,
        defaultValue: 'transaction.status.pending'
    },
    is_translatable: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
    },
    version: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1
    }
}, {
    sequelize,
    modelName: 'Transactions',
    tableName: 'transactions',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    timestamps: true,
    indexes: [
        { fields: ['envelope_id', 'date', 'status'] },
        { fields: ['envelope_id', 'reference_year', 'reference_month', 'status'] },
        { fields: ['processed_incomes_id'] },
        { fields: ['debt_id'] },
        { fields: ['credit_card_id'] },
    ],
});

export default Transactions;
