export interface StoredFoundItem {
  id: string;
  itemName: string;
  locationText: string;
  updatedAt: number;
}

export const ITEM_FINDER_KEY = 'jarvis_found_items_v1';
export const ITEM_FINDER_EVENT = 'jarvis_found_items_updated';

function emitItemsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ITEM_FINDER_EVENT));
  }
}

export function loadFoundItems(): StoredFoundItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ITEM_FINDER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFoundItems(items: StoredFoundItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ITEM_FINDER_KEY, JSON.stringify(items));
    emitItemsUpdated();
  } catch {
    // Ignore storage quota
  }
}

export function upsertFoundItem(itemName: string, locationText: string): StoredFoundItem {
  const cleanName = itemName.trim();
  const cleanLoc = locationText.trim();
  const list = loadFoundItems();
  const key = cleanName.toLowerCase();
  const existingIdx = list.findIndex((x) => x.itemName.toLowerCase() === key);
  const entry: StoredFoundItem = {
    id: existingIdx >= 0 ? list[existingIdx].id : `itm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    itemName: cleanName,
    locationText: cleanLoc,
    updatedAt: Date.now(),
  };
  const next =
    existingIdx >= 0
      ? [entry, ...list.filter((_, i) => i !== existingIdx)]
      : [entry, ...list];
  saveFoundItems(next);
  return entry;
}

export function deleteFoundItem(id: string): void {
  saveFoundItems(loadFoundItems().filter((x) => x.id !== id));
}

/**
 * Handles natural Hinglish/English voice & chat commands like:
 * - "Mera passport red almari me hai"
 * - "Duplicate key scooter ki diggi me rakha hai"
 * - "Mera passport kahan hai?"
 * - "Kya kya save hai item list"
 */
export function tryHandleItemFinderCommand(rawText: string): string | null {
  const text = rawText.trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // Query ALL saved items
  if (
    /\b(saman|items|cheez|cheezein)\b.*\b(list|dikhao|batao|save)\b/i.test(lower) &&
    !/(kaha|kahan)/i.test(lower)
  ) {
    const items = loadFoundItems();
    if (!items.length) return null;
    const lines = items.slice(0, 15).map((x, i) => `${i + 1}. **${x.itemName}** → ${x.locationText}`);
    return `**Aapki Saved Items Memory (${items.length}):**\n${lines.join('\n')}`;
  }

  // Ask WHERE an item is ("mera passport kahan hai?" / "charger kaha rakha hai?")
  const askMatch = text.match(
    /^(?:mera|meri|mere|my)?\s*([a-zA-Z0-9\s]{2,35}?)\s+(?:kaha+|kahan|kidhar|where)\s*(?:hai|rakha\s*hai|rakhi\s*hai|pada\s*hai|is|are)?\??$/i
  );
  if (askMatch) {
    const query = askMatch[1].trim().toLowerCase();
    // Skip personal/location/general questions
    const skip = ['mai', 'main', 'me', 'aap', 'tu', 'tum', 'abhi', 'location', 'shop', 'ghar', 'bike', 'car', 'gaadi', 'scooty'];
    if (!skip.includes(query)) {
      const items = loadFoundItems();
      const found = items.find(
        (x) =>
          x.itemName.toLowerCase().includes(query) ||
          query.includes(x.itemName.toLowerCase())
      );
      if (found) {
        return `**${found.itemName}** yahan rakha hai: **${found.locationText}** 📍`;
      }
    }
  }

  // Save WHERE an item is ("Passport red almari me hai" / "Meri chabi table par rakhi hai")
  const saveMatch = text.match(
    /^(?:yaad\s*rakhna\s*(?:ki)?\s*|save\s*karo\s*)?(?:mera|meri|mere|my)?\s*([a-zA-Z0-9\s]{2,30}?)\s+([a-zA-Z0-9\s,\-]{3,80}?\s+(?:me|mein|par|pe|ke\s+andar|ke\s+upar|ke\s+neeche|ke\s+paas|in|on|under|inside))\s+(?:rakha\s*hai|rakhi\s*hai|rakhe\s*hain|hai|h|padi\s*hai|pada\s*hai|kept)\.?$/i
  );
  if (saveMatch) {
    const itemName = saveMatch[1].trim();
    const loc = saveMatch[2].trim();
    const lowerItem = itemName.toLowerCase();
    const badItems = ['mai', 'main', 'aaj', 'kal', 'abhi', 'woh', 'wo', 'ye', 'yeh', 'kya', 'kahan', 'kaha', 'mera naam', 'naam', 'number', 'phone number'];
    if (
      itemName.length >= 2 &&
      loc.length >= 4 &&
      !badItems.some((b) => lowerItem === b || lowerItem.startsWith(b + ' '))
    ) {
      upsertFoundItem(itemName, loc);
      return `Yaad rakh liya! **${itemName}** → **${loc}** me save kar diya hai. Jab bhi poochhenge, main turant bata dunga. ✅`;
    }
  }

  return null;
}

/**
 * Parking Spot Saver helpers
 */
export interface ParkingSpot {
  lat: number;
  lng: number;
  note: string;
  label: string;
  googleMapsUrl: string;
  savedAt: number;
}

export const PARKING_SPOT_KEY = 'jarvis_parking_spot_v1';

export function loadParkingSpot(): ParkingSpot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PARKING_SPOT_KEY);
    return raw ? (JSON.parse(raw) as ParkingSpot) : null;
  } catch {
    return null;
  }
}

export function saveParkingSpot(spot: ParkingSpot | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!spot) {
      window.localStorage.removeItem(PARKING_SPOT_KEY);
    } else {
      window.localStorage.setItem(PARKING_SPOT_KEY, JSON.stringify(spot));
    }
  } catch {
    // Ignore
  }
}

export function bearingDegrees(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}
