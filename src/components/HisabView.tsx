import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Download,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { predictUpcomingBillsAndSavings } from '../lib/billPredictor';
import {
  loadUdhaarEntries,
  parseUdhaarSentence,
  saveUdhaarEntries,
} from '../lib/udhaarParser';
import type {
  ExpenseItem,
  ExpenseType,
  PredictedBillInsight,
  RecurringBillItem,
  UdhaarEntry,
} from '../types/assistant';

interface HisabViewProps {
  expenses: ExpenseItem[];
  onAddExpense: (entry: {
    amount: number;
    type: ExpenseType;
    category: string;
    note: string;
    dateIso: string;
  }) => void;
  onDeleteExpense: (id: string) => void;
  recurringBills?: RecurringBillItem[];
  onAddRecurringBill?: (bill: Omit<RecurringBillItem, 'id' | 'createdAt'>) => void;
  onMarkBillPaid?: (bill: PredictedBillInsight) => void;
  onDeleteRecurringBill?: (id: string) => void;
  onSetBillReminder?: (bill: PredictedBillInsight) => void;
}

const EXPENSE_CATEGORIES = [
  'Food',
  'Travel',
  'Bills',
  'Shopping',
  'Health',
  'Rent',
  'Education',
  'Entertainment',
  'Other',
];

const INCOME_CATEGORIES = ['Salary', 'Business', 'Freelance', 'Gift', 'Refund', 'Other'];

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function HisabView({
  expenses,
  onAddExpense,
  onDeleteExpense,
  recurringBills = [],
  onAddRecurringBill,
  onMarkBillPaid,
  onDeleteRecurringBill,
  onSetBillReminder,
}: HisabViewProps) {
  const [type, setType] = useState<ExpenseType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [note, setNote] = useState('');
  const [dateIso, setDateIso] = useState(todayIso());
  const [rangeFilter, setRangeFilter] = useState<'today' | 'month' | 'all'>('month');
  const [typeFilter, setTypeFilter] = useState<'all' | ExpenseType>('all');

  // Recurring Bill / EMI form (#8)
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('5');
  const [billCategory, setBillCategory] = useState('Bills');

  // Udhaar Khata state
  const [udhaarEntries, setUdhaarEntries] = useState<UdhaarEntry[]>(loadUdhaarEntries);
  const [quickUdhaar, setQuickUdhaar] = useState('');
  const [uParty, setUParty] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uAmount, setUAmount] = useState('');
  const [uKind, setUKind] = useState<'given' | 'taken'>('given');
  const [uNote, setUNote] = useState('');
  const [uToast, setUToast] = useState<string | null>(null);

  // Monthly Budget Limit Alert
  const [monthlyBudget, setMonthlyBudget] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const n = Number(window.localStorage.getItem('jarvis_monthly_budget_v1') || 0);
      return Number.isFinite(n) && n > 0 ? n : 0;
    } catch {
      return 0;
    }
  });
  const [budgetDraft, setBudgetDraft] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const n = Number(window.localStorage.getItem('jarvis_monthly_budget_v1') || 0);
      return Number.isFinite(n) && n > 0 ? String(n) : '';
    } catch {
      return '';
    }
  });
  const [editingBudget, setEditingBudget] = useState(false);

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Math.round(Number(budgetDraft) || 0));
    setMonthlyBudget(val);
    try {
      window.localStorage.setItem('jarvis_monthly_budget_v1', String(val));
    } catch {
      // Ignore
    }
    setEditingBudget(false);
  };

  useEffect(() => {
    const onUpdated = () => setUdhaarEntries(loadUdhaarEntries());
    window.addEventListener('jarvis_udhaar_updated', onUpdated);
    return () => window.removeEventListener('jarvis_udhaar_updated', onUpdated);
  }, []);

  const udhaarTotals = useMemo(() => {
    let lene = 0;
    let dene = 0;
    for (const u of udhaarEntries) {
      if (u.settled) continue;
      if (u.kind === 'given') lene += u.amount;
      else dene += u.amount;
    }
    return { lene, dene, net: lene - dene };
  }, [udhaarEntries]);

  const updateUdhaar = (next: UdhaarEntry[]) => {
    setUdhaarEntries(next);
    saveUdhaarEntries(next);
  };

  const handleQuickUdhaarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseUdhaarSentence(quickUdhaar);
    if (!parsed) {
      setUToast('Jaise likhein: "Rahul ko 5000 udhaar diya" ya "Suresh se 2000 liya"');
      return;
    }
    const entry: UdhaarEntry = {
      id: `udh_${Date.now()}`,
      partyName: parsed.partyName,
      kind: parsed.kind,
      amount: parsed.amount,
      note: parsed.note,
      dateIso: todayIso(),
      settled: false,
      createdAt: Date.now(),
    };
    updateUdhaar([entry, ...udhaarEntries]);
    setQuickUdhaar('');
    setUToast(
      `Saved: ${entry.partyName} — ₹${entry.amount.toLocaleString('en-IN')} (${
        entry.kind === 'given' ? 'Lene Hain' : 'Dene Hain'
      })`
    );
    window.setTimeout(() => setUToast(null), 3000);
  };

  const handleManualUdhaarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(uAmount);
    if (!uParty.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    const entry: UdhaarEntry = {
      id: `udh_${Date.now()}`,
      partyName: uParty.trim(),
      phone: uPhone.replace(/[^\d+]/g, '').trim() || undefined,
      kind: uKind,
      amount: Math.round(numeric * 100) / 100,
      note: uNote.trim() || (uKind === 'given' ? 'Udhaar diya' : 'Udhaar liya'),
      dateIso: todayIso(),
      settled: false,
      createdAt: Date.now(),
    };
    updateUdhaar([entry, ...udhaarEntries]);
    setUParty('');
    setUPhone('');
    setUAmount('');
    setUNote('');
  };

  const currentMonth = todayIso().slice(0, 7);
  const today = todayIso();

  const prediction = useMemo(
    () => predictUpcomingBillsAndSavings(expenses, recurringBills),
    [expenses, recurringBills]
  );

  const filtered = useMemo(() => {
    return expenses
      .filter((item) => {
        if (rangeFilter === 'today' && item.dateIso !== today) return false;
        if (rangeFilter === 'month' && !item.dateIso.startsWith(currentMonth)) {
          return false;
        }
        if (typeFilter !== 'all' && item.type !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [expenses, rangeFilter, typeFilter, today, currentMonth]);

  const monthTotals = useMemo(() => {
    let spent = 0;
    let income = 0;
    const byCat = new Map<string, number>();
    for (const item of expenses) {
      if (!item.dateIso.startsWith(currentMonth)) continue;
      if (item.type === 'income') {
        income += item.amount;
      } else {
        spent += item.amount;
        byCat.set(item.category, (byCat.get(item.category) || 0) + item.amount);
      }
    }
    const categories = Array.from(byCat.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total);
    return { spent, income, net: income - spent, categories };
  }, [expenses, currentMonth]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    onAddExpense({
      amount: Math.round(numeric * 100) / 100,
      type,
      category: category || 'Other',
      note: note.trim() || category,
      dateIso: dateIso || todayIso(),
    });
    setAmount('');
    setNote('');
  };

  const handleAddBillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRecurringBill) return;
    const numeric = Number(billAmount);
    const due = Math.min(28, Math.max(1, Math.round(Number(billDueDay) || 5)));
    if (!billTitle.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    onAddRecurringBill({
      title: billTitle.trim(),
      amount: Math.round(numeric * 100) / 100,
      category: billCategory || 'Bills',
      dueDayOfMonth: due,
      active: true,
    });
    setBillTitle('');
    setBillAmount('');
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Type', 'Category', 'Amount (INR)', 'Note'];
    const rows = filtered.map((item) => [
      item.dateIso,
      item.type,
      item.category,
      String(item.amount),
      `"${item.note.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jarvis-hisab-${todayIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const categoriesForForm = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Monthly KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 text-red-500" />
              Spent (This Month)
            </p>
            <p className="text-2xl font-display font-semibold tabular-nums text-zinc-900 dark:text-sky-100 mt-1">
              ₹{monthTotals.spent.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />
              Income (This Month)
            </p>
            <p className="text-2xl font-display font-semibold tabular-nums text-emerald-600 dark:text-emerald-300 mt-1">
              ₹{monthTotals.income.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5 text-sky-500" />
              Net Balance
            </p>
            <p
              className={`text-2xl font-display font-semibold tabular-nums mt-1 ${
                monthTotals.net >= 0
                  ? 'text-sky-600 dark:text-sky-300'
                  : 'text-red-500'
              }`}
            >
              {monthTotals.net < 0 ? '-' : ''}₹
              {Math.abs(monthTotals.net).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Monthly Budget Limit & Alert */}
        <div
          className={`p-4 rounded-xl border space-y-2.5 ${
            monthlyBudget > 0 && monthTotals.spent >= monthlyBudget
              ? 'bg-red-500/10 border-red-500/40'
              : monthlyBudget > 0 && monthTotals.spent >= monthlyBudget * 0.8
                ? 'bg-amber-500/10 border-amber-500/40'
                : 'bg-white dark:bg-[#09101B] border-zinc-200 dark:border-sky-500/20'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-display font-semibold text-zinc-900 dark:text-sky-100">
              <Bell
                className={`w-4 h-4 ${
                  monthlyBudget > 0 && monthTotals.spent >= monthlyBudget
                    ? 'text-red-500 animate-pulse'
                    : monthlyBudget > 0 && monthTotals.spent >= monthlyBudget * 0.8
                      ? 'text-amber-500'
                      : 'text-sky-500'
                }`}
              />
              <span>Monthly Budget Limit</span>
              {monthlyBudget > 0 && (
                <span className="font-mono font-normal text-zinc-500 dark:text-zinc-400">
                  ₹{monthTotals.spent.toLocaleString('en-IN')} / ₹{monthlyBudget.toLocaleString('en-IN')}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setBudgetDraft(monthlyBudget > 0 ? String(monthlyBudget) : '');
                setEditingBudget((v) => !v);
              }}
              className="text-[11px] font-medium text-sky-600 dark:text-sky-300 hover:underline"
            >
              {editingBudget ? 'Cancel' : monthlyBudget > 0 ? 'Limit Badlein' : 'Set Limit'}
            </button>
          </div>

          {editingBudget ? (
            <form onSubmit={handleSaveBudget} className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                placeholder="Monthly limit in ₹ (e.g. 25000)"
                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-[#060C16] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-zinc-100"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium"
              >
                Save
              </button>
            </form>
          ) : monthlyBudget > 0 ? (
            <>
              <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    monthTotals.spent >= monthlyBudget
                      ? 'bg-red-500'
                      : monthTotals.spent >= monthlyBudget * 0.8
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.round((monthTotals.spent / monthlyBudget) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span
                  className={
                    monthTotals.spent >= monthlyBudget
                      ? 'font-semibold text-red-600 dark:text-red-300'
                      : monthTotals.spent >= monthlyBudget * 0.8
                        ? 'font-semibold text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                  }
                >
                  {monthTotals.spent >= monthlyBudget
                    ? `Alert: Budget ₹${(monthTotals.spent - monthlyBudget).toLocaleString('en-IN')} exceed ho gaya!`
                    : monthTotals.spent >= monthlyBudget * 0.8
                      ? `Warning: ${Math.round((monthTotals.spent / monthlyBudget) * 100)}% budget khatam — sirf ₹${(monthlyBudget - monthTotals.spent).toLocaleString('en-IN')} bacha hai!`
                      : `Safe: ₹${(monthlyBudget - monthTotals.spent).toLocaleString('en-IN')} bacha hai (${Math.round((monthTotals.spent / monthlyBudget) * 100)}% used).`}
                </span>
              </div>
            </>
          ) : (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Mahine ka kharch limit set karein — 80% cross hote hi Jarvis automatic alert dega.
            </p>
          )}
        </div>

        {/* Add Entry Form */}
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100">
              Add Hisab Entry
            </h2>
            <div className="flex rounded-lg overflow-hidden border border-zinc-200 dark:border-sky-500/25">
              <button
                type="button"
                onClick={() => {
                  setType('expense');
                  setCategory('Food');
                }}
                className={`px-3 py-1 text-xs font-medium ${
                  type === 'expense'
                    ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                    : 'text-zinc-500'
                }`}
              >
                Expense
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('income');
                  setCategory('Salary');
                }}
                className={`px-3 py-1 text-xs font-medium ${
                  type === 'income'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : 'text-zinc-500'
                }`}
              >
                Income
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 tabular-nums"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            >
              {categoriesForForm.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateIso}
              onChange={(e) => setDateIso(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Save
            </button>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (e.g. Chai & nashta, Metro recharge, Client payment)"
            className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
          />
        </form>

        {/* Auto-Money, EMI & Bill Predictor (#8) */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-sky-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-sky-500" />
                Auto-Money, EMI &amp; Bill Predictor
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Recurring EMI, rent, recharge aur kharch patterns se upcoming bills aur savings predict karta hai.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-semibold tabular-nums">
                Pending Bills: ₹{prediction.pendingThisMonth.toLocaleString('en-IN')}
              </span>
              {prediction.avgMonthlySpend > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-700 dark:text-sky-300 font-medium tabular-nums">
                  Past Avg: ₹{prediction.avgMonthlySpend.toLocaleString('en-IN')}/mo
                </span>
              )}
            </div>
          </div>

          {onAddRecurringBill && (
            <form onSubmit={handleAddBillSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={billTitle}
                onChange={(e) => setBillTitle(e.target.value)}
                placeholder="Fixed bill / EMI (e.g. Bike EMI, Wifi, Rent)"
                className="sm:col-span-4 px-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
              />
              <input
                type="number"
                required
                min={1}
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                placeholder="Amount ₹"
                className="sm:col-span-3 px-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 tabular-nums"
              />
              <input
                type="number"
                min={1}
                max={28}
                value={billDueDay}
                onChange={(e) => setBillDueDay(e.target.value)}
                placeholder="Due Day (1-28)"
                title="Due date of month (1-28)"
                className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100 tabular-nums"
              />
              <select
                value={billCategory}
                onChange={(e) => setBillCategory(e.target.value)}
                className="sm:col-span-2 px-2 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="sm:col-span-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center justify-center"
                title="Add Recurring Bill"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {prediction.upcomingBills.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Upar apna Rent / EMI / WiFi add karein ya normal Hisab entries daalte rahein — Jarvis automatically recurring bills track karega.
            </p>
          ) : (
            <div className="space-y-2">
              {prediction.upcomingBills.map((bill) => (
                <div
                  key={bill.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200/80 dark:border-sky-500/15"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-sky-100 truncate">
                        {bill.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          bill.status === 'overdue'
                            ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                            : bill.status === 'due_soon'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : bill.status === 'paid'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {bill.status === 'due_soon'
                          ? `Due in ${bill.daysUntilDue}d`
                          : bill.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Est. ₹{bill.estimatedAmount.toLocaleString('en-IN')} · Every {bill.dueDayOfMonth}th · {bill.category}
                      {bill.source === 'pattern' ? ' · Auto-detected' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {bill.status !== 'paid' && onMarkBillPaid && (
                      <button
                        type="button"
                        onClick={() => onMarkBillPaid(bill)}
                        className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Mark Paid → Hisab
                      </button>
                    )}
                    {bill.status !== 'paid' && onSetBillReminder && (
                      <button
                        type="button"
                        onClick={() => onSetBillReminder(bill)}
                        className="px-2 py-1 rounded-md border border-sky-500/35 text-sky-700 dark:text-sky-300 text-[11px] font-medium flex items-center gap-1"
                      >
                        <Bell className="w-3 h-3" />
                        Remind
                      </button>
                    )}
                    {bill.source === 'manual' && onDeleteRecurringBill && (
                      <button
                        type="button"
                        onClick={() => onDeleteRecurringBill(bill.id)}
                        className="p-1 text-zinc-400 hover:text-red-500"
                        aria-label="Delete recurring bill"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {prediction.savingSuggestions.length > 0 && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 space-y-1">
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Smart Savings Insights
              </p>
              {prediction.savingSuggestions.map((s) => (
                <p key={s.category} className="text-xs text-emerald-900 dark:text-emerald-100">
                  • {s.tip}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Udhaar Khata */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-emerald-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-sky-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-500" />
                Udhaar Khata (Voice & WhatsApp Reminder)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Chat/Voice me bolein &quot;Rahul ko 5000 udhaar diya&quot; ya neeche jaldi likh dein.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                Lene Hain: ₹{udhaarTotals.lene.toLocaleString('en-IN')}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300">
                Dene Hain: ₹{udhaarTotals.dene.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <form onSubmit={handleQuickUdhaarSubmit} className="flex gap-2">
            <input
              type="text"
              value={quickUdhaar}
              onChange={(e) => setQuickUdhaar(e.target.value)}
              placeholder='Quick Hinglish: "Rahul ko 5000 udhaar diya" ya "Suresh se 2000 liya"'
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-emerald-500/30 text-zinc-900 dark:text-sky-100"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
            >
              Add Fast
            </button>
          </form>

          <form onSubmit={handleManualUdhaarSubmit} className="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <input
              type="text"
              required
              value={uParty}
              onChange={(e) => setUParty(e.target.value)}
              placeholder="Party Naam"
              className="sm:col-span-3 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
            <input
              type="tel"
              value={uPhone}
              onChange={(e) => setUPhone(e.target.value)}
              placeholder="Phone (WhatsApp)"
              className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
            <input
              type="number"
              required
              min={1}
              value={uAmount}
              onChange={(e) => setUAmount(e.target.value)}
              placeholder="₹ Amount"
              className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
            <select
              value={uKind}
              onChange={(e) => setUKind(e.target.value as 'given' | 'taken')}
              className="sm:col-span-2 px-2 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            >
              <option value="given">Lene Hain (Diya)</option>
              <option value="taken">Dene Hain (Liya)</option>
            </select>
            <input
              type="text"
              value={uNote}
              onChange={(e) => setUNote(e.target.value)}
              placeholder="Note"
              className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-[#060B14] border border-zinc-200 dark:border-sky-500/25 text-zinc-900 dark:text-sky-100"
            />
            <button
              type="submit"
              className="sm:col-span-1 px-2 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center justify-center"
              title="Add Udhaar"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          {uToast && <p className="text-xs text-emerald-500 font-medium">{uToast}</p>}

          {udhaarEntries.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2 text-center">
              Abhi koi udhaar entry nahi hai.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {udhaarEntries.map((u) => {
                const digits = (u.phone || '').replace(/\D/g, '');
                const waNumber = digits.length === 10 ? `91${digits}` : digits;
                const waMsg = encodeURIComponent(
                  u.kind === 'given'
                    ? `Assalam-o-Alaikum / Namaste ${u.partyName} ji, yaad dilana tha ki ₹${u.amount.toLocaleString(
                        'en-IN'
                      )} (${u.note}) baki hai. Kripya suvidha anusar bhugtan kar dein. — Rehan (8738647315)`
                    : `Namaste ${u.partyName} ji, ₹${u.amount.toLocaleString('en-IN')} (${u.note}) ka hisab note hai. — Rehan`
                );
                return (
                  <div
                    key={u.id}
                    className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border ${
                      u.settled
                        ? 'bg-zinc-100/60 dark:bg-slate-900/40 border-zinc-200 dark:border-slate-800 opacity-65'
                        : 'bg-zinc-50 dark:bg-[#060B14] border-zinc-200/80 dark:border-sky-500/15'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-semibold text-zinc-900 dark:text-sky-100 ${u.settled ? 'line-through' : ''}`}>
                        {u.partyName}{' '}
                        <span
                          className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            u.kind === 'given'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {u.kind === 'given' ? 'Lene' : 'Dene'} ₹{u.amount.toLocaleString('en-IN')}
                        </span>
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {u.note} · {u.dateIso} {u.settled ? '· Settled' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!u.settled && (
                        <a
                          href={`https://wa.me/${waNumber}?text=${waMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WA
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updateUdhaar(
                            udhaarEntries.map((x) =>
                              x.id === u.id ? { ...x, settled: !x.settled } : x
                            )
                          )
                        }
                        className="px-2 py-1 rounded-md border border-sky-500/35 text-sky-700 dark:text-sky-300 text-[11px] font-medium"
                      >
                        {u.settled ? 'Undo' : 'Settle'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateUdhaar(udhaarEntries.filter((x) => x.id !== u.id))}
                        className="p-1 text-zinc-400 hover:text-rose-500"
                        aria-label="Delete udhaar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Category breakdown */}
        {monthTotals.categories.length > 0 && (
          <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-2.5">
            <h3 className="text-xs font-display uppercase tracking-wider text-zinc-500 dark:text-sky-300">
              Monthly Spending by Category
            </h3>
            <div className="space-y-2">
              {monthTotals.categories.map((cat) => {
                const pct =
                  monthTotals.spent > 0
                    ? Math.round((cat.total / monthTotals.spent) * 100)
                    : 0;
                return (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex justify-between text-xs text-zinc-700 dark:text-sky-100">
                      <span>{cat.name}</span>
                      <span className="tabular-nums">
                        ₹{cat.total.toLocaleString('en-IN')} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-[#060B14] overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full"
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Ledger */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#09101B] border border-zinc-200 dark:border-sky-500/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['today', 'month', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRangeFilter(r)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border capitalize ${
                    rangeFilter === r
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-700 dark:text-sky-200'
                      : 'border-zinc-200 dark:border-sky-500/15 text-zinc-500'
                  }`}
                >
                  {r}
                </button>
              ))}
              {(['all', 'expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border capitalize ${
                    typeFilter === t
                      ? 'bg-zinc-900 dark:bg-sky-500/20 border-zinc-900 dark:border-sky-400/40 text-white dark:text-sky-200'
                      : 'border-zinc-200 dark:border-sky-500/15 text-zinc-500'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="px-3 py-1 rounded-lg border border-zinc-200 dark:border-sky-500/25 text-xs text-zinc-700 dark:text-sky-200 flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">
              Koi entry nahi mili. Upar se add karein ya Jarvis ko bolkar save karwayein ("Aaj 200 rupaye kharch kiye").
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-sky-500/15">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 dark:text-sky-100 truncate">
                      {item.note || item.category}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.category} · {item.dateIso}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-sm font-display font-semibold tabular-nums ${
                        item.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-red-500'
                      }`}
                    >
                      {item.type === 'income' ? '+' : '-'}₹
                      {item.amount.toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(item.id)}
                      className="p-1.5 rounded-md text-zinc-400 hover:text-red-500"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
