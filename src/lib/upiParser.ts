import type {
  DeviceNotificationItem,
  ParsedUpiTransaction,
} from '../types/assistant';

const BANK_OR_UPI_HINT =
  /\b(upi|debited|credited|spent|paid|sent|received|rs\.?|inr|₹|phonepe|gpay|google pay|paytm|bhim|neft|imps|txn|transaction|a\/c|acct|account)\b/i;

const DEBIT_HINT =
  /\b(debited|paid|sent|spent|purchase|withdrawn|transferred to|payment of|you paid|deducted)\b/i;

const CREDIT_HINT =
  /\b(credited|received|deposited|refund|cashback|salary|sent you|you received)\b/i;

function inferMerchantCategory(merchant: string, rawText: string): string {
  const s = `${merchant} ${rawText}`.toLowerCase();
  if (/swiggy|zomato|dominos|kfc|mcdonald|starbucks|cafe|chai|tea|food|restaurant|bakery|blinkit|zepto|instamart/.test(s)) {
    return 'Food';
  }
  if (/uber|ola|rapido|irctc|redbus|indigo|petrol|diesel|fuel|hpcl|bpcl|ioc|metro|fastag|toll/.test(s)) {
    return 'Travel';
  }
  if (/jio|airtel|vi\b|bsnl|recharge|electricity|bescom|tata power|mseb|bill|broadband|wifi|rent|gas|netflix|spotify|hotstar/.test(s)) {
    return 'Bills';
  }
  if (/amazon|flipkart|myntra|ajio|meesho|nykaa|dmart|reliance|bigbasket|store|mart|shop/.test(s)) {
    return 'Shopping';
  }
  if (/salary|payroll|dividend|interest|cashback|refund/.test(s)) {
    return 'Salary';
  }
  if (/upi|paytm|phonepe|gpay|transfer|neft|imps/.test(s)) {
    return 'Transfer';
  }
  return 'Other';
}

function cleanMerchantName(raw: string): string {
  return raw
    .replace(/\b(via|using|on|at|ref|utr|upi|txn|avl|bal|balance|not|call|if)\b.*$/i, '')
    .replace(/[.,;:|()[\]]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

export function parseUpiMessage(
  rawText: string,
  id?: string,
  source = 'SMS',
  timestamp = Date.now()
): ParsedUpiTransaction | null {
  const text = rawText.replace(/\s+/g, ' ').trim();
  if (text.length < 8) return null;
  if (!BANK_OR_UPI_HINT.test(text)) return null;

  // Extract INR amount
  const amountMatch =
    text.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i) ||
    text.match(/([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:rs\.?|inr|rupees?)/i);

  if (!amountMatch) return null;

  const amount = Number(amountMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) {
    return null;
  }

  const hasDebit = DEBIT_HINT.test(text);
  const hasCredit = CREDIT_HINT.test(text);
  if (!hasDebit && !hasCredit) {
    return null;
  }

  // Prefer credit if explicitly credited and not a debit alert
  const type: 'expense' | 'income' = hasCredit && !hasDebit ? 'income' : 'expense';

  // Extract merchant / sender
  let merchant = '';
  const patterns =
    type === 'expense'
      ? [
          /(?:to|at|towards|for)\s+([A-Za-z0-9@._&\-\s]{2,42}?)(?=\s+(?:on|via|ref|utr|upi|for|from|avl|bal|not|if|with)\b|[.,;]|$)/i,
          /(?:paid|sent)\s+(?:rs\.?|inr|₹)?\s*[0-9,.]+\s+to\s+([A-Za-z0-9@._&\-\s]{2,40})/i,
        ]
      : [
          /(?:from|by)\s+([A-Za-z0-9@._&\-\s]{2,42}?)(?=\s+(?:on|via|ref|utr|upi|to|into|avl|bal)\b|[.,;]|$)/i,
          /([A-Za-z0-9@._&\-\s]{2,32})\s+sent you/i,
        ];

  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const cleaned = cleanMerchantName(m[1]);
      if (cleaned.length >= 2) {
        merchant = cleaned;
        break;
      }
    }
  }

  if (!merchant) {
    merchant = type === 'income' ? 'UPI Credit' : 'UPI Payment';
  }

  const refMatch = text.match(/(?:ref(?:erence)?(?:\s*no\.?)?|utr|upi\s*ref)[:#\s-]*([A-Za-z0-9]{6,22})/i);
  const refId = refMatch ? refMatch[1] : undefined;

  const fallbackId = `upi_${refId || `${amount}_${type}_${merchant.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}`}`;

  return {
    id: id || fallbackId,
    type,
    amount,
    merchant,
    category: inferMerchantCategory(merchant, text),
    rawText: text.slice(0, 280),
    source,
    timestamp,
    refId,
  };
}

export function extractUpiFromNotifications(
  notifications: DeviceNotificationItem[],
  dismissedIds: Set<string> = new Set()
): ParsedUpiTransaction[] {
  const seen = new Set<string>();
  const results: ParsedUpiTransaction[] = [];

  for (const n of notifications) {
    const combined = [n.title, n.text].filter(Boolean).join(' ').trim();
    if (!combined) continue;
    const source = n.appName || n.packageName || 'Notification';
    const tx = parseUpiMessage(combined, `notif_${n.key || n.timestamp}`, source, n.timestamp || Date.now());
    if (!tx) continue;
    const dedupeKey = tx.refId ? `ref_${tx.refId}` : `${tx.type}_${tx.amount}_${tx.merchant.toLowerCase()}`;
    if (seen.has(dedupeKey) || dismissedIds.has(tx.id)) continue;
    seen.add(dedupeKey);
    results.push(tx);
  }

  return results.sort((a, b) => b.timestamp - a.timestamp);
}
