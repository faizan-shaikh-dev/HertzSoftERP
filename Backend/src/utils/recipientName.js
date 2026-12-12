/**
 * Return the recipient's greeting name without guessing that a middle name is
 * the preferred name. Prefer an explicitly stored preferred/given/first name
 * when a caller has one; otherwise the first token of the legal full name is
 * the safest fallback for our HR forms (which store names in natural order).
 */
export const getRecipientGreetingName = (recipient) => {
  const explicitName = typeof recipient === 'object' && recipient !== null
    ? recipient.preferred_name || recipient.given_name || recipient.first_name
    : '';
  const fullName = typeof recipient === 'string'
    ? recipient
    : explicitName || recipient?.name || recipient?.candidate_name || '';

  const cleanedName = String(fullName)
    .trim()
    .replace(/^(mr\.?|ms\.?|mrs\.?|miss)\s+/i, '')
    .replace(/[,]+/g, ' ')
    .trim();

  return cleanedName.split(/\s+/).filter(Boolean)[0] || 'there';
};
