import type {
  CallLogItem,
  ContactItem,
  DeviceSystemState,
} from '../types/assistant';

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

export function tryParseOfflineCommand(
  input: string,
  contacts: ContactItem[] = [],
  callLogs: CallLogItem[] = [],
  deviceState?: DeviceSystemState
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

  return null;
}
