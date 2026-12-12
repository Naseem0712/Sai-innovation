/** Amounts are in integer paise. Paid amounts must come from the order ledger,
 * never from the estimate cart or the buyer's browser.
 */
export function windowPaymentTerms (totalPaise, paidPaise = 0) {
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 100 ||
      !Number.isSafeInteger(paidPaise) || paidPaise < 0 || paidPaise > totalPaise) {
    throw new RangeError('Invalid confirmed quote balance.');
  }
  const advancePaise = Number((BigInt(totalPaise) * 3n + 2n) / 4n);
  return { advancePaise, beforeDeliveryPaise:totalPaise-advancePaise,
    advanceDuePaise:Math.max(0,advancePaise-paidPaise), outstandingPaise:totalPaise-paidPaise };
}

export function windowPayNow (terms, choice, customPaise) {
  const amount = choice === 'advance' ? terms.advanceDuePaise
    : choice === 'full' ? terms.outstandingPaise
    : choice === 'other' ? customPaise : null;
  if (!Number.isSafeInteger(amount) || amount < 100 || amount > terms.outstandingPaise ||
      (terms.outstandingPaise > amount && terms.outstandingPaise - amount < 100)) {
    throw new RangeError('Enter an amount within the balance without leaving less than ₹1 unpaid.');
  }
  return amount;
}
