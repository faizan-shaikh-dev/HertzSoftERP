import pool from '../models/db.js';

// Prefer the live issued invoice amount for a project. This keeps dashboard
// receivables correct when an estimate is edited after invoice issuance, even
// if a legacy project total has not yet been synchronized.
export const getContractFinancialSummary = async () => {
  const [valueRows] = await pool.query(`
    SELECT COALESCE(SUM(contract_value), 0) AS total_project_value
    FROM (
      SELECT q.total_amount AS contract_value
      FROM quotations q
      WHERE q.invoice_number IS NOT NULL AND q.invoice_number <> ''

      UNION ALL

      SELECT p.total_cost AS contract_value
      FROM projects p
      WHERE NOT EXISTS (
        SELECT 1
        FROM quotations q
        WHERE q.invoice_number IS NOT NULL
          AND q.invoice_number <> ''
          AND (
            q.project_id = p.id
            OR (q.project_id IS NULL AND q.client_id = p.client_id AND q.title = p.title)
          )
      )
    ) AS contracts
  `);
  const [paymentRows] = await pool.query(
    'SELECT COALESCE(SUM(amount_paid), 0) AS total_collected FROM payments'
  );

  const totalProjectValue = Number(valueRows[0]?.total_project_value || 0);
  const totalCollected = Number(paymentRows[0]?.total_collected || 0);
  return {
    total_project_value: totalProjectValue,
    total_collected: totalCollected,
    total_pending_due: Math.max(0, totalProjectValue - totalCollected)
  };
};

