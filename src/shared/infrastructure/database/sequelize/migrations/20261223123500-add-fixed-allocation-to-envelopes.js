'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('envelopes');
    if (!tableInfo.allocation_type) {
      await queryInterface.addColumn('envelopes', 'allocation_type', {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'percentage',
      });
    }
    if (!tableInfo.fixed_amount) {
      await queryInterface.addColumn('envelopes', 'fixed_amount', {
        type: Sequelize.DECIMAL(15, 2),
        allowNull: true,
        defaultValue: null,
      });
    }
  },

  async down(queryInterface) {
    const tableInfo = await queryInterface.describeTable('envelopes');
    if (tableInfo.fixed_amount) {
      await queryInterface.removeColumn('envelopes', 'fixed_amount');
    }
    if (tableInfo.allocation_type) {
      await queryInterface.removeColumn('envelopes', 'allocation_type');
    }
  },
};
