import type {
  ExpenseItem,
  PredictedBillInsight,
  RecurringBillItem,
} from '../types/assistant';

export interface BillPredictionSummary {
  upcomingBills: PredictedBillInsight[];
  totalMonthlyCommitment: number;
  pendingThisMonth: number;
  currentMonthSpent: number;
  avgMonthlySpend: number;
  savingSuggestions: { category: string; currentMonthTotal: number; potentialMonthlySave: number; tip: string }[];
}

export function predictUpcomingBillsAndSavings(
  expenses: ExpenseItem[],
  recurringBills: RecurringBillItem[]
): BillPredictionSummary {
  const now = new Date();
  const todayDate = now.getDate();
  const currentMonthIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const upcomingBills: PredictedBillInsight[] = [];

  for (const bill of recurringBills) {
    if (!bill.active) continue;
    const isPaid = bill.lastPaidMonthIso === currentMonthIso;
    const daysDelta = bill.dueDayOfMonth - todayDate;
    const status: PredictedBillInsight['status'] = isPaid
      ? 'paid'
      : daysDelta < 0
        ? 'overdue'
        : daysDelta <= 5
          ? 'due_soon'
          : 'upcoming';

    upcomingBills.push({
      id: bill.id,
      title: bill.title,
      category: bill.category || 'Bills',
      estimatedAmount: bill.amount,
      dueDayOfMonth: bill.dueDayOfMonth,
      daysUntilDue: isPaid ? 30 + Math.max(0, daysDelta) : daysDelta,
      status,
      source: 'manual',
    });
  }

  // Auto-detect repeating bills/patterns from expense history (e.g. EMI, Rent, Recharge, Electricity, Internet)
  const grouped = new Map<
    string,
    { label: string; category: string; amounts: number[]; days: number[]; months: Set<string> }
  >();
  const billKeywords = /\b(rent|emi|bijli|electricity|recharge|wifi|internet|broadband|gas|maid|milk|doodh|subscription|netflix|insurance|lic|fee|fees)\b/i;

  for (const exp of expenses) {
    if (exp.type !== 'expense') continue;
    const rawNote = (exp.note || exp.category || '').trim().toLowerCase();
    const key = rawNote.replace(/\d+/g, '').replace(/\s+/g, ' ').trim() || exp.category.toLowerCase();
    if (!key) continue;
    const day = Number(exp.dateIso.slice(8, 10)) || 1;
    const month = exp.dateIso.slice(0, 7);
    const existing = grouped.get(key) || {
      label: (exp.note || exp.category).trim(),
      category: exp.category,
      amounts: [],
      days: [],
      months: new Set<string>(),
    };
    existing.amounts.push(exp.amount);
    existing.days.push(day);
    existing.months.add(month);
    grouped.set(key, existing);
  }

  const manualTitlesLower = new Set(recurringBills.map((b) => b.title.trim().toLowerCase()));

  for (const [key, g] of grouped.entries()) {
    const looksRecurring = g.months.size >= 2 || (billKeywords.test(key) && g.amounts.length >= 1);
    if (!looksRecurring) continue;
    if (manualTitlesLower.has(g.label.toLowerCase())) continue;

    const avgAmt = Math.round(g.amounts.reduce((a, b) => a + b, 0) / g.amounts.length);
    const avgDay = Math.max(
      1,
      Math.min(28, Math.round(g.days.reduce((a, b) => a + b, 0) / g.days.length))
    );
    const alreadyPaidThisMonth = g.months.has(currentMonthIso);
    const daysDelta = avgDay - todayDate;
    const status: PredictedBillInsight['status'] = alreadyPaidThisMonth
      ? 'paid'
      : daysDelta < 0
        ? 'overdue'
        : daysDelta <= 5
          ? 'due_soon'
          : 'upcoming';

    upcomingBills.push({
      id: `auto_${key.replace(/\s+/g, '_')}`,
      title: g.label,
      category: g.category || 'Bills',
      estimatedAmount: avgAmt,
      dueDayOfMonth: avgDay,
      daysUntilDue: alreadyPaidThisMonth ? 30 + Math.max(0, daysDelta) : daysDelta,
      status,
      source: 'pattern',
    });
  }

  upcomingBills.sort((a, b) => {
    const rank = { overdue: 0, due_soon: 1, upcoming: 2, paid: 3 };
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    return a.daysUntilDue - b.daysUntilDue;
  });

  const totalMonthlyCommitment = upcomingBills.reduce((s, b) => s + b.estimatedAmount, 0);
  const pendingThisMonth = upcomingBills
    .filter((b) => b.status !== 'paid')
    .reduce((s, b) => s + b.estimatedAmount, 0);

  const byMonth = new Map<string, number>();
  const currentCatTotals = new Map<string, number>();
  let currentMonthSpent = 0;

  for (const exp of expenses) {
    if (exp.type !== 'expense') continue;
    const m = exp.dateIso.slice(0, 7);
    byMonth.set(m, (byMonth.get(m) || 0) + exp.amount);
    if (m === currentMonthIso) {
      currentMonthSpent += exp.amount;
      currentCatTotals.set(
        exp.category,
        (currentCatTotals.get(exp.category) || 0) + exp.amount
      );
    }
  }

  const pastMonths = Array.from(byMonth.entries())
    .filter(([m]) => m !== currentMonthIso)
    .map(([, total]) => total);
  const avgMonthlySpend =
    pastMonths.length > 0
      ? Math.round(pastMonths.reduce((a, b) => a + b, 0) / pastMonths.length)
      : Math.round(currentMonthSpent);

  const flexibleCats = new Set(['Food', 'Shopping', 'Entertainment', 'Travel', 'Other']);
  const savingSuggestions = Array.from(currentCatTotals.entries())
    .filter(([cat, total]) => total >= 400 && (flexibleCats.has(cat) || currentCatTotals.size <= 2))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([category, currentMonthTotal]) => {
      const potentialMonthlySave = Math.round(currentMonthTotal * 0.15);
      return {
        category,
        currentMonthTotal,
        potentialMonthlySave,
        tip: `${category} par is mahine ₹${currentMonthTotal.toLocaleString('en-IN')} kharch hua — 15% control karne par ₹${potentialMonthlySave.toLocaleString('en-IN')}/month bach sakte hain.`,
      };
    });

  return {
    upcomingBills: upcomingBills.slice(0, 12),
    totalMonthlyCommitment,
    pendingThisMonth,
    currentMonthSpent,
    avgMonthlySpend,
    savingSuggestions,
  };
}
