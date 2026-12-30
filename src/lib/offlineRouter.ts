import type {
  AlarmItem,
  CallLogItem,
  ContactItem,
  DeviceSystemState,
  ExpenseItem,
  MemoryItem,
  NoteItem,
  TaskItem,
} from '../types/assistant';

export interface OfflineLocalContext {
  tasks?: TaskItem[];
  notes?: NoteItem[];
  memories?: MemoryItem[];
  expenses?: ExpenseItem[];
  alarms?: AlarmItem[];
  userName?: string;
}

export type OfflineCommandResult =
  | {
      kind: 'set_alarm';
      hour: number;
      minute: number;
      label: string;
      reply: string;
    }
  | {
      kind: 'set_timer';
      seconds: number;
      label: string;
      reply: string;
    }
  | {
      kind: 'torch';
      enabled: boolean;
      reply: string;
    }
  | {
      kind: 'volume';
      percent: number;
      reply: string;
    }
  | {
      kind: 'brightness';
      percent: number;
      reply: string;
    }
  | {
      kind: 'ringer';
      mode: 'normal' | 'vibrate' | 'silent';
      reply: string;
    }
  | {
      kind: 'battery';
      reply: string;
    }
  | {
      kind: 'time';
      reply: string;
    }
  | {
      kind: 'date';
      reply: string;
    }
  | {
      kind: 'expense';
      entryType: 'expense' | 'income';
      amount: number;
      title: string;
      category: string;
      reply: string;
    }
  | {
      kind: 'call';
      contactName: string;
      phoneNumber: string;
      reply: string;
    }
  | {
      kind: 'add_task';
      title: string;
      priority: 'low' | 'medium' | 'high';
      reply: string;
    }
  | {
      kind: 'add_note';
      title: string;
      content: string;
      reply: string;
    }
  | {
      kind: 'add_memory';
      fact: string;
      category: 'preference' | 'personal' | 'work' | 'goal';
      reply: string;
    }
  | {
      kind: 'info';
      reply: string;
    };

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function format12Hour(hour24: number, minute: number): string {
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${period}`;
}

function inferCategory(title: string): string {
  const s = title.toLowerCase();
  if (/chai|coffee|food|khana|lunch|dinner|breakfast|pizza|burger|swiggy|zomato|nashta/.test(s)) {
    return 'Food';
  }
  if (/auto|cab|uber|ola|petrol|diesel|fuel|bus|train|metro|ticket|travel/.test(s)) {
    return 'Travel';
  }
  if (/bill|recharge|wifi|electric|bijli|rent|kiraya|gas|mobile/.test(s)) {
    return 'Bills';
  }
  if (/shop|amazon|flipkart|kapda|clothes|shoes|market|sabzi|grocery/.test(s)) {
    return 'Shopping';
  }
  if (/salary|income|payment|mile|received/.test(s)) {
    return 'Salary';
  }
  return 'Other';
}

function matchContactOrLog(
  rawQuery: string,
  contacts: ContactItem[],
  callLogs: CallLogItem[]
): { name: string; phone: string } | null {
  const q = normalize(rawQuery).replace(/[^a-z0-9\s]/g, '').trim();
  if (!q) return null;

  // Direct phone number
  const digits = rawQuery.replace(/[^0-9+]/g, '');
  if (digits.replace(/\D/g, '').length >= 7) {
    return { name: digits, phone: digits };
  }

  for (const c of contacts) {
    const name = normalize(c.name);
    if (name === q || name.includes(q) || q.includes(name)) {
      if (c.phone) return { name: c.name, phone: c.phone };
    }
  }

  for (const log of callLogs) {
    const name = normalize(log.contactName || '');
    if (name && (name === q || name.includes(q) || q.includes(name))) {
      if (log.phone) return { name: log.contactName, phone: log.phone };
    }
  }

  return null;
}

function evaluateSafeArithmetic(rawInput: string): number | null {
  const cleaned = rawInput
    .replace(/\b(calculate|calc|hisab|kitna|hua|hoga|what is|equals|=)\b/gi, ' ')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '')
    .trim();

  // Handle "18% of 2500" or "2500 ka 18%"
  const pctOf = cleaned.match(/^(\d+(?:\.\d+)?)\s*%\s*(?:of|ka)\s*(\d+(?:\.\d+)?)$/i);
  if (pctOf) {
    return (Number(pctOf[1]) / 100) * Number(pctOf[2]);
  }
  const ofPct = cleaned.match(/^(\d+(?:\.\d+)?)\s*(?:ka|of)\s*(\d+(?:\.\d+)?)\s*%$/i);
  if (ofPct) {
    return (Number(ofPct[1]) * Number(ofPct[2])) / 100;
  }

  if (!/^[0-9+\-*/().\s]+$/.test(cleaned) || !/[+\-*/]/.test(cleaned)) {
    return null;
  }

  // Recursive-descent arithmetic parser (zero eval)
  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens || tokens.length === 0) return null;
  let pos = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };
  const parseTerm = (): number => {
    let val = parseFactor();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const rhs = parseFactor();
      if (op === '/' && rhs === 0) throw new Error('div0');
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  };
  const parseFactor = (): number => {
    const tok = tokens[pos];
    if (tok === '-') {
      pos++;
      return -parseFactor();
    }
    if (tok === '+') {
      pos++;
      return parseFactor();
    }
    if (tok === '(') {
      pos++;
      const inner = parseExpr();
      if (tokens[pos] !== ')') throw new Error('paren');
      pos++;
      return inner;
    }
    const num = Number(tok);
    if (!Number.isFinite(num)) throw new Error('nan');
    pos++;
    return num;
  };

  try {
    const res = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(res)) return null;
    return Math.round(res * 10000) / 10000;
  } catch {
    return null;
  }
}

export function tryParseOfflineCommand(
  input: string,
  contacts: ContactItem[] = [],
  callLogs: CallLogItem[] = [],
  deviceState?: DeviceSystemState,
  context?: OfflineLocalContext
): OfflineCommandResult | null {
  const raw = input.trim();
  const s = normalize(raw);
  if (!s) return null;

  // 1) Torch / Flashlight
  if (/\b(torch|flashlight|flash light|light)\b/.test(s)) {
    if (/\b(on|chalu|jala|jalao|open|start)\b/.test(s)) {
      return {
        kind: 'torch',
        enabled: true,
        reply: 'Offline mode: Flashlight ON karne ki koshish kar raha hu.',
      };
    }
    if (/\b(off|band|bujha|stop|close)\b/.test(s)) {
      return {
        kind: 'torch',
        enabled: false,
        reply: 'Offline mode: Flashlight OFF karne ki koshish kar raha hu.',
      };
    }
  }

  // 2) Volume
  const volMatch = s.match(/(?:volume|awaaz|sound)\D{0,12}(\d{1,3})\s*%?/i);
  if (volMatch) {
    const pct = Math.max(0, Math.min(100, Number(volMatch[1])));
    return {
      kind: 'volume',
      percent: pct,
      reply: `Offline mode: Volume ${pct}% set kar raha hu.`,
    };
  }
  if (/\b(volume|awaaz)\b/.test(s) && /\b(full|max|100)\b/.test(s)) {
    return {
      kind: 'volume',
      percent: 100,
      reply: 'Offline mode: Volume 100% set kar raha hu.',
    };
  }

  // 3) Brightness
  const brightMatch = s.match(/(?:brightness|roshni|light level)\D{0,12}(\d{1,3})\s*%?/i);
  if (brightMatch) {
    const pct = Math.max(5, Math.min(100, Number(brightMatch[1])));
    return {
      kind: 'brightness',
      percent: pct,
      reply: `Offline mode: Brightness ${pct}% set kar raha hu.`,
    };
  }

  // 4) Ringer mode
  if (/\b(silent|mute|dnd|chup)\b/.test(s) && /\b(phone|mode|ringer|sound|kar|karo|set)\b/.test(s)) {
    return {
      kind: 'ringer',
      mode: 'silent',
      reply: 'Offline mode: Phone Silent mode par set kar raha hu.',
    };
  }
  if (/\b(vibrate|vibration)\b/.test(s) && /\b(phone|mode|ringer|kar|karo|set|on)\b/.test(s)) {
    return {
      kind: 'ringer',
      mode: 'vibrate',
      reply: 'Offline mode: Phone Vibrate mode par set kar raha hu.',
    };
  }
  if (/\b(normal|ring|unmute)\b/.test(s) && /\b(phone|mode|ringer|sound|kar|karo|set)\b/.test(s)) {
    return {
      kind: 'ringer',
      mode: 'normal',
      reply: 'Offline mode: Phone Normal ring mode par set kar raha hu.',
    };
  }

  // 5) Battery
  if (/\b(battery|charge|charging)\b/.test(s) && !/\b(alarm|timer)\b/.test(s)) {
    if (deviceState && deviceState.batteryPct !== null) {
      const charging = deviceState.isCharging ? ' (charging chal rahi hai)' : '';
      return {
        kind: 'battery',
        reply: `Offline mode: Battery abhi ${deviceState.batteryPct}% hai${charging}.`,
      };
    }
    return {
      kind: 'battery',
      reply: 'Offline mode: Battery percentage check kar raha hu.',
    };
  }

  // 6) Time / Date
  if (/\b(time|samay|kitne baje|kya baja|baje hai)\b/.test(s) && !/\b(alarm|timer|set|laga|lagao)\b/.test(s)) {
    const now = new Date();
    return {
      kind: 'time',
      reply: `Abhi time hai ${format12Hour(now.getHours(), now.getMinutes())}.`,
    };
  }
  if (/\b(date|tareekh|tarikh|din|aaj kya din|today)\b/.test(s) && !/\b(alarm|timer|hisab|kharcha)\b/.test(s)) {
    const now = new Date();
    const formatted = now.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return {
      kind: 'date',
      reply: `Aaj ki date hai: ${formatted}.`,
    };
  }

  // 7) Timer
  if (/\b(timer|countdown)\b/.test(s) || /\b(\d+)\s*(min|minute|minutes|sec|second|seconds|ghanta|hr|hour)\s*(baad|ka|ki)?\s*(alarm|timer|yaad)\b/.test(s)) {
    const numMatch = s.match(/(\d+)\s*(sec|second|seconds|s|min|minute|minutes|m|hr|hour|hours|ghanta|ghante)/i);
    if (numMatch) {
      const value = Number(numMatch[1]);
      const unit = numMatch[2].toLowerCase();
      let seconds = value * 60;
      let labelUnit = `${value} min`;
      if (unit.startsWith('s')) {
        seconds = value;
        labelUnit = `${value} sec`;
      } else if (unit.startsWith('h') || unit.startsWith('g')) {
        seconds = value * 3600;
        labelUnit = `${value} hr`;
      }
      if (seconds > 0 && seconds <= 86400) {
        return {
          kind: 'set_timer',
          seconds,
          label: `${labelUnit} Timer`,
          reply: `Offline mode: ${labelUnit} ka timer set kar diya hai.`,
        };
      }
    }
  }

  // 8) Alarm
  if (/\b(alarm|uthana|jaga|jagao|wake me)\b/.test(s)) {
    const timeMatch = s.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|subah|shaam|sham|raat|dopahar|baje)?/i);
    if (timeMatch) {
      let hour = Number(timeMatch[1]);
      const minute = timeMatch[2] ? Number(timeMatch[2]) : 0;
      const hint = (timeMatch[3] || '').toLowerCase();
      if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
        if ((hint === 'pm' || hint === 'shaam' || hint === 'sham' || hint === 'raat' || hint === 'dopahar') && hour < 12) {
          hour += 12;
        } else if ((hint === 'am' || hint === 'subah') && hour === 12) {
          hour = 0;
        }
        const formatted = format12Hour(hour, minute);
        return {
          kind: 'set_alarm',
          hour,
          minute,
          label: `Alarm ${formatted}`,
          reply: `Offline mode: ${formatted} ka alarm set kar diya hai.`,
        };
      }
    }
  }

  // 9) Hisab (expense / income)
  const isIncome = /\b(mile|mila|aaye|aaya|received|income|salary|kamaya|kamai|jama)\b/.test(s);
  const isExpense = /\b(kharch|kharcha|spent|paid|diya|diye|buy|bought|liya|expense|hisab)\b/.test(s);
  if (isExpense || isIncome) {
    const amtMatch = raw.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d{1,2})?)\s*(?:rs|rupee|rupees|rupay|rupaye|₹)?/i);
    if (amtMatch) {
      const amount = Number(amtMatch[1]);
      if (Number.isFinite(amount) && amount > 0 && amount <= 10_000_000) {
        const cleanedTitle = raw
          .replace(/(?:rs\.?|inr|₹)?\s*\d+(?:\.\d{1,2})?\s*(?:rs|rupee|rupees|rupay|rupaye|₹)?/gi, '')
          .replace(/\b(hisab|me|mein|add|kar|karo|jodo|jod|do|laga|kharch|kharcha|spent|paid|diya|diye|mila|mile|aaya|aaye|received|income|expense|ka|ki|ke|for|on|par)\b/gi, '')
          .replace(/\s+/g, ' ')
          .trim();
        const title = cleanedTitle || (isIncome ? 'Income' : 'Expense');
        const entryType: 'expense' | 'income' = isIncome && !isExpense ? 'income' : 'expense';
        return {
          kind: 'expense',
          entryType,
          amount,
          title,
          category: inferCategory(title),
          reply: `Offline mode: ₹${amount} ${entryType === 'income' ? 'income' : 'expense'} (${title}) Hisab me save kar diya hai.`,
        };
      }
    }
  }

  // 10) Call from cached contacts / call log
  if (/\b(call|phone|dial)\b/.test(s)) {
    const targetMatch =
      raw.match(/(.+?)\s+ko\s+(?:call|phone|dial)/i) ||
      raw.match(/(?:call|phone|dial)\s+(?:to\s+)?(.+)/i);
    if (targetMatch) {
      const query = targetMatch[1]
        .replace(/\b(laga|lagao|karo|kar|do|please|plz|jarvis)\b/gi, '')
        .trim();
      const matched = matchContactOrLog(query, contacts, callLogs);
      if (matched) {
        return {
          kind: 'call',
          contactName: matched.name,
          phoneNumber: matched.phone,
          reply: `Offline mode: ${matched.name} (${matched.phone}) ko call laga raha hu.`,
        };
      }
    }
  }

  // 11) Add Task / Reminder offline
  const taskAddMatch =
    raw.match(/^(?:task|todo|reminder)\s*(?:add|jodo|likho|save|create)?\s*[:\-]?\s+(.+)/i) ||
    raw.match(/^(.+?)\s+(?:task|reminder)\s+(?:add|jod|likh|save)\s*(?:karo|kar\s*do|kar\s*de)?$/i);
  if (taskAddMatch && taskAddMatch[1].trim().length >= 2) {
    const title = taskAddMatch[1].trim().slice(0, 140);
    return {
      kind: 'add_task',
      title,
      priority: /\b(urgent|jaldi|zaroori|important|high)\b/i.test(raw) ? 'high' : 'medium',
      reply: `Offline mode: Task **"${title}"** save kar diya hai.`,
    };
  }

  // 12) Save Note offline
  const noteAddMatch = raw.match(
    /^(?:note|notes)\s*(?:add|likho|save|banao|likh\s*lo)?\s*[:\-]?\s+(.+)/i
  );
  if (noteAddMatch && noteAddMatch[1].trim().length >= 2 && !/\b(dikhao|show|list|batao|padho)\b/i.test(s)) {
    const content = noteAddMatch[1].trim();
    const title = content.split(/[.!?\n]/)[0].slice(0, 42) || 'Offline Note';
    return {
      kind: 'add_note',
      title,
      content,
      reply: `Offline mode: Note **"${title}"** save ho gaya.`,
    };
  }

  // 13) Save Memory offline
  const memMatch = raw.match(
    /^(?:yaad\s*rakh(?:o|na)|remember(?:\s+that)?)\s*[:\-]?\s+(.+)/i
  );
  if (memMatch && memMatch[1].trim().length >= 3) {
    const fact = memMatch[1].trim();
    return {
      kind: 'add_memory',
      fact,
      category: 'personal',
      reply: `Offline mode: Memory me save kar liya — *"${fact}"*`,
    };
  }

  // 14) Recall cached Tasks, Notes, Hisab, Alarms offline
  if (/\b(tasks?|kaam|todo)\b/.test(s) && /\b(dikhao|batao|list|show|kya|pending|meri|mere)\b/.test(s)) {
    const pending = (context?.tasks || []).filter((t) => !t.completed);
    if (pending.length === 0) {
      return {
        kind: 'info',
        reply: 'Offline mode: Abhi koi pending task nahi hai. Naya task jodne ke liye likhein: *"task add karo cement check karna hai"*',
      };
    }
    const list = pending
      .slice(0, 8)
      .map((t, i) => `${i + 1}. ${t.title}${t.dueLabel ? ` (${t.dueLabel})` : ''}`)
      .join('\n');
    return {
      kind: 'info',
      reply: `Offline mode — Aapke **${pending.length}** pending tasks:\n${list}`,
    };
  }

  if (/\b(notes?|likha)\b/.test(s) && /\b(dikhao|batao|list|show|mere|meri|saved)\b/.test(s)) {
    const saved = context?.notes || [];
    if (saved.length === 0) {
      return {
        kind: 'info',
        reply: 'Offline mode: Koi saved note nahi mila. Likhein: *"note save karo site measurement 14x18 ft"*',
      };
    }
    const list = saved
      .slice(0, 6)
      .map((n, i) => `${i + 1}. **${n.title}** — ${n.content.slice(0, 70)}`)
      .join('\n');
    return {
      kind: 'info',
      reply: `Offline mode — Saved Notes (${saved.length}):\n${list}`,
    };
  }

  if (/\b(hisab|kharcha|expense|balance|kamai|income)\b/.test(s) && /\b(dikhao|batao|total|kitna|summary|aaj|mera)\b/.test(s)) {
    const items = context?.expenses || [];
    const today = new Date().toISOString().slice(0, 10);
    let totalExp = 0;
    let totalInc = 0;
    let todayExp = 0;
    for (const e of items) {
      if (e.type === 'income') totalInc += e.amount;
      else {
        totalExp += e.amount;
        if (e.dateIso === today) todayExp += e.amount;
      }
    }
    return {
      kind: 'info',
      reply:
        items.length === 0
          ? 'Offline mode: Hisab me abhi koi entry nahi hai. Likhein: *"500 chai kharcha"*'
          : `Offline Hisab Summary:\n• Aaj ka kharcha: **₹${todayExp.toLocaleString('en-IN')}**\n• Total Kharcha: **₹${totalExp.toLocaleString('en-IN')}**\n• Total Income: **₹${totalInc.toLocaleString('en-IN')}**\n• Net Balance: **₹${(totalInc - totalExp).toLocaleString('en-IN')}**`,
    };
  }

  if (/\b(alarms?)\b/.test(s) && /\b(dikhao|batao|list|show|mere|kab)\b/.test(s)) {
    const activeAlarms = (context?.alarms || []).filter((a) => a.enabled);
    if (activeAlarms.length === 0) {
      return {
        kind: 'info',
        reply: 'Offline mode: Abhi koi active alarm nahi hai. Bolkar set karein: *"subah 6 baje ka alarm lagao"*',
      };
    }
    const list = activeAlarms
      .slice(0, 6)
      .map((a, i) => `${i + 1}. ${a.timeHHMM || 'Scheduled'} — ${a.label}`)
      .join('\n');
    return {
      kind: 'info',
      reply: `Offline mode — Active Alarms:\n${list}`,
    };
  }

  // 15) Offline Safe Calculator
  const mathAns = evaluateSafeArithmetic(raw);
  if (mathAns !== null) {
    return {
      kind: 'info',
      reply: `Offline Calculator: **${mathAns.toLocaleString('en-IN')}**`,
    };
  }

  // 16) Offline Greeting & Capabilities Help
  if (
    /^(hi|hii+|hello|hey|namaste|salam|assalam|good morning|good evening|jarvis|kya hal|kaise ho|help|offline.*)$/i.test(
      s
    ) ||
    /\b(offline me kya|bina net|kya kar sakte)\b/.test(s)
  ) {
    const who = context?.userName ? `, ${context.userName}` : '';
    return {
      kind: 'info',
      reply: `Ji${who}! Abhi internet band hai, lekin **Jarvis Offline Mode** me ye sab turant chalega:\n• **Voice & PIN Lock** (on-device voice match)\n• **Hisab & Udhaar** (e.g. *"500 kharch chai"*, *"Rahul ko 2000 udhaar diya"*)\n• **Tasks, Notes & Memory** (*"task add karo..."*, *"note save karo..."*)\n• **Alarms, Timers, Torch, Time/Date, Calculator** (*"18% of 2500"*)\n• **Tools & AI Studio (Offline Templates)** — Pocket Tools, Namaz/Qibla, Games, SOS, Password Vault sab offline khulenge!`,
    };
  }

  return null;
}

