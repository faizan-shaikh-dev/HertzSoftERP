'use client';

const currency = (value) => new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
}).format(Number(value) || 0);

const statementDate = (value) => {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return String(value);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
};

const amountCell = (value) => Number(value) > 0 ? `₹ ${currency(value)}` : '—';

function StatementTable({ children, headings, widths = [] }) {
  return (
    <table className="account-statement-table">
      <thead>
        <tr>{headings.map((heading, index) => (
          <th key={heading} style={widths[index] ? { width: widths[index] } : undefined}>{heading}</th>
        ))}</tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export default function AccountStatementDocument({ statement }) {
  if (!statement) return null;
  const { client, project, summary, transactions = [], reconciliation = [], payment_modes = [], closing } = statement;

  return (
    <article className="account-statement-document printable-document">
      <header className="account-statement-header">
        <div>
          <div className="account-statement-brand">
            <img src="/logo-icon.svg" alt="Hertzsoft" />
            <div><strong>HERTZSOFT</strong><span>Think in New Dimensions</span></div>
          </div>
          <div className="account-statement-contact">www.hertzsoft.com&nbsp; | &nbsp;contact@hertzsoft.com&nbsp; | &nbsp;+91 86572 42757</div>
        </div>
        <h1>ACCOUNT STATEMENT</h1>
      </header>

      <div className="account-statement-meta">
        <div><span>Statement No.:</span><strong>{statement.statement_number}</strong></div>
        <div><span>Statement Date:</span><strong>{statementDate(statement.statement_date)}</strong></div>
        <div><span>Period:</span><strong>{statementDate(statement.period_start)} – {statementDate(statement.period_end)}</strong></div>
      </div>

      <section className="account-statement-parties">
        <div className="account-statement-section-heading"><span>FROM</span><span>BILL TO</span></div>
        <div className="account-statement-party-grid">
          <div>
            <strong>HERTZSOFT TECHNOLOGIES PRIVATE LIMITED</strong>
            <p>Office No. 102, First Floor, A-Wing, Al-Ameer Tower, Jail Road (South), Dongri, Mumbai: 400 009.</p>
            <p><b>PAN NO.:</b> AAECH3898Q</p>
          </div>
          <div>
            <p><b>Client Name:</b> {client?.name || '—'}</p>
            <p><b>Company Name:</b> {client?.company_name || '—'}</p>
            <p><b>Contact No.:</b> {client?.phone || '—'}</p>
            <p><b>Email:</b> {client?.email || '—'}</p>
            <p><b>Address:</b> {client?.billing_address || '—'}</p>
          </div>
        </div>
      </section>

      <section className="account-statement-section">
        <h2>PROJECT DETAILS</h2>
        <div className="account-statement-project-grid">
          <div><span>Project Name / ID</span><strong>{project?.title || '—'} / {project?.id?.slice(0, 8)?.toUpperCase() || '—'}</strong></div>
          <div><span>Onboarding</span><strong>{statementDate(project?.start_date)}</strong></div>
          <div><span>Project Value / Payment Terms</span><strong>₹ {currency(project?.total_cost)} / {project?.payment_terms || 'As agreed'}</strong></div>
        </div>
      </section>

      <section className="account-statement-section">
        <h2>ACCOUNT SUMMARY</h2>
        <div className="account-statement-summary-grid">
          {[
            ['Project Value', summary?.project_value],
            ['Total Invoiced', summary?.total_invoiced],
            ['Unbilled Amount', summary?.unbilled_amount],
            ['Payment Received', summary?.payment_received],
            ['Outstanding', summary?.outstanding],
            ['Remaining Project Amount', summary?.remaining_project_amount]
          ].map(([label, value]) => (
            <div key={label}><span>{label}</span><strong>₹ {currency(value)}</strong></div>
          ))}
        </div>
      </section>

      <section className="account-statement-section account-statement-transaction-section">
        <h2>DETAILED TRANSACTION STATEMENT</h2>
        <StatementTable
          headings={['Date', 'Particulars', 'Document Ref.', 'Payment Mode', 'Sender ID / Details', 'Transaction ID / Ref.', 'Debit (₹)', 'Credit (₹)', 'Balance (₹)']}
          widths={['8%', '13%', '11%', '10%', '15%', '14%', '9%', '9%', '11%']}
        >
          {transactions.length ? transactions.map((row, index) => (
            <tr key={`${row.type}-${row.document_reference}-${index}`}>
              <td>{statementDate(row.date)}</td><td>{row.particulars}</td><td>{row.document_reference || '—'}</td>
              <td>{row.payment_method || '—'}</td><td>{row.sender_details || '—'}</td><td>{row.transaction_reference || '—'}</td>
              <td className="numeric">{amountCell(row.debit)}</td><td className="numeric">{amountCell(row.credit)}</td>
              <td className="numeric">₹ {currency(row.balance)}</td>
            </tr>
          )) : (
            <tr><td colSpan={9} className="account-statement-empty">No estimates, invoices, or payments are recorded for this project yet.</td></tr>
          )}
          <tr className="account-statement-total-row">
            <td colSpan={6}>TOTAL</td>
            <td className="numeric">₹ {currency(transactions.reduce((sum, row) => sum + Number(row.debit || 0), 0))}</td>
            <td className="numeric">₹ {currency(transactions.reduce((sum, row) => sum + Number(row.credit || 0), 0))}</td>
            <td className="numeric">₹ {currency(closing?.outstanding)}</td>
          </tr>
        </StatementTable>
      </section>

      <div className="account-statement-two-column">
        <section className="account-statement-section">
          <h2>INVOICE &amp; RECEIPT RECONCILIATION</h2>
          <StatementTable headings={['Invoice No.', 'Invoice Amount', 'Payment References', 'Receipt No.', 'Status']} widths={['19%', '19%', '25%', '21%', '16%']}>
            {reconciliation.length ? reconciliation.map((row) => (
              <tr key={row.invoice_number}>
                <td>{row.invoice_number}</td><td className="numeric">₹ {currency(row.invoice_amount)}</td>
                <td>{row.payment_references.length ? row.payment_references.join(', ') : '—'}</td>
                <td>{row.receipt_numbers.length ? row.receipt_numbers.join(', ') : '—'}</td><td>{row.status}</td>
              </tr>
            )) : <tr><td colSpan={5} className="account-statement-empty">No issued invoices yet.</td></tr>}
          </StatementTable>
        </section>

        <section className="account-statement-section">
          <h2>PAYMENT MODE SUMMARY</h2>
          <StatementTable headings={['Payment Mode', 'Amount Received', 'Share']} widths={['48%', '32%', '20%']}>
            {payment_modes.length ? payment_modes.map((row) => (
              <tr key={row.mode}><td>{row.mode}</td><td className="numeric">₹ {currency(row.amount)}</td><td className="numeric">{currency(row.share_percent)}%</td></tr>
            )) : <tr><td colSpan={3} className="account-statement-empty">No payments recorded.</td></tr>}
            <tr className="account-statement-total-row"><td>TOTAL</td><td className="numeric">₹ {currency(summary?.payment_received)}</td><td className="numeric">{summary?.payment_received ? '100%' : '0%'}</td></tr>
          </StatementTable>
        </section>
      </div>

      <section className="account-statement-closing">
        <h2>CLOSING ACCOUNT STATUS</h2>
        <div><span>Total Outstanding Balance</span><strong>₹ {currency(closing?.outstanding)}</strong></div>
        <div><span>Payment Status</span><strong>{closing?.payment_status || 'Unpaid'}</strong></div>
        <div><span>Amount Received in Words</span><strong>{closing?.amount_received_in_words || 'Zero Rupees Only.'}</strong></div>
      </section>

      <footer className="account-statement-footer">
        <div>
          <h2>REMARKS &amp; DECLARATION</h2>
          <p>1. This statement summarizes estimates, invoices, payments, and receipts recorded for the project through the statement date.</p>
          <p>2. Please contact Hertzsoft if any transaction needs reconciliation. This statement is issued for financial reconciliation and record purposes.</p>
          <p className="account-statement-thanks">Thank you for your business and continued trust in Hertzsoft.</p>
        </div>
        <div className="account-statement-signature"><strong>TAHSEEN S. GHATTE</strong><span>Authorized Signatory</span><span>Signature and Stamp</span></div>
      </footer>
    </article>
  );
}
