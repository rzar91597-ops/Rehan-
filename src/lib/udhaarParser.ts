import type { UdhaarEntry } from '../types/assistant';

export interface ParsedUdhaarCommand {
  partyName: string;
  amount: number;
  kind: 'given' | 'taken';
  note: string;
}

/**
 * Parses natural Hindi/Hinglish Udhaar Khata sentences such as:
 * - "Rahul ko 5000 udhaar diya" -> given ₹5000 to Rahul (lene hain)
 * - "Suresh se 2000 mila" / "Suresh ne 2000 diye" -> taken ₹2000 (dene hain / settle note)
 * - "Mohan 1500 baki" -> given ₹1500
 */
export function parseUdhaarSentence(input: string): ParsedUdhaarCommand | null {
  const clean = input.trim().replace(/[₹,]/g, '');
  if (!clean) return null;

  // Must mention an udhaar/khata/baki/loan/diya/liya/mila keyword or explicit ko/se pattern
  const lower = clean.toLowerCase();
  const hasKeyword =
    /(udhaar|udhar|khata|baki|baaki|loan|diya|diye|dene|lena|lene|mila|mile|liya|liye|paid|borrowed|lent|advance)/i.test(
      lower
    );
  if (!hasKeyword) return null;

  const amountMatch = clean.match(/(\d+(?:\.\d{1,2})?)/);
  if (!amountMatch) return null;
  const amount = Number(amountMatch[1]);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) return null;

  // Determine direction:
  // given = I gave money (Lene hain / party owes me)
  // taken = I took/received money (Dene hain / I owe party or received back)
  let kind: 'given' | 'taken' = 'given';
  if (/(se\s+.*(liya|liye|mila|mile|aya|aaya)|borrowed|mujhe\s+dene|maine\s+liye|taken|ne\s+diya|ne\s+diye)/i.test(lower)) {
    kind = 'taken';
  } else if (/(ko\s+.*(diya|diye|udhaar|udhar|advance|bheja|lent)|given|mujhe\s+lene|baki|baaki)/i.test(lower)) {
    kind = 'given';
  } else if (/\b(liya|liye|mila|mile)\b/i.test(lower)) {
    kind = 'taken';
  }

  // Extract party name before ko/se/ne/ko
  let partyName = '';
  const nameBeforeMarker = clean.match(
    /^([a-zA-Z\u0900-\u097F][a-zA-Z\u0900-\u097F.\s]{1,30}?)\s+(?:ko|se|ne|ki|ka)\b/i
  );
  if (nameBeforeMarker) {
    partyName = nameBeforeMarker[1].trim();
  } else {
    // Fallback: remove numbers and keywords
    const stripped = clean
      .replace(/(\d+(?:\.\d{1,2})?)/g, '')
      .replace(
        /\b(rs|rupaye|rupees|inr|udhaar|udhar|khata|mein|me|add|save|likh|likho|kar|karo|diya|diye|liya|liye|mila|mile|baki|baaki|ko|se|ne|dene|lene|hai|hain|maine|mujhe|aaj|kal|for|to|from|loan|advance|entry|daal|daalo)\b/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped.length >= 2) {
      partyName = stripped.split(' ').slice(0, 3).join(' ');
    }
  }

  // Strip common prefix verbs like "likho", "save", "add"
  partyName = partyName
    .replace(/^(jarvis|please|add|save|likh|likho|entry|udhaar|udhar|khata)\s+/i, '')
    .trim();
  if (!partyName || partyName.length < 2) {
    partyName = 'Party';
  }

  return {
    partyName: partyName.charAt(0).toUpperCase() + partyName.slice(1),
    amount: Math.round(amount * 100) / 100,
    kind,
    note: clean.slice(0, 140),
  };
}

export function loadUdhaarEntries(): UdhaarEntry[] {
  try {
    const raw = localStorage.getItem('jarvis_udhaar_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUdhaarEntries(entries: UdhaarEntry[]): void {
  try {
    localStorage.setItem('jarvis_udhaar_v1', JSON.stringify(entries.slice(0, 500)));
    window.dispatchEvent(new CustomEvent('jarvis_udhaar_updated'));
  } catch {
    // Ignore storage quota errors
  }
}
