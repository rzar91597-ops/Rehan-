export interface ImportedContactInput {
  name: string;
  phone: string;
  relation: string;
  source: 'google' | 'device';
}

interface GooglePerson {
  names?: Array<{ displayName?: string }>;
  phoneNumbers?: Array<{
    value?: string;
    canonicalForm?: string;
    formattedType?: string;
    type?: string;
  }>;
  organizations?: Array<{ name?: string }>;
}

interface GoogleConnectionsResponse {
  connections?: GooglePerson[];
  nextPageToken?: string;
  error?: { message?: string; status?: string };
}

export async function fetchGoogleContacts(
  accessToken: string
): Promise<ImportedContactInput[]> {
  const results: ImportedContactInput[] = [];
  let pageToken: string | undefined;
  let pageCount = 0;

  do {
    const params = new URLSearchParams({
      personFields: 'names,phoneNumbers,organizations',
      pageSize: '1000',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await fetch(
      `https://people.googleapis.com/v1/people/me/connections?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    const data = (await res.json()) as GoogleConnectionsResponse;
    if (!res.ok) {
      const msg =
        data?.error?.message || `Google Contacts request failed (${res.status})`;
      throw new Error(msg);
    }

    const connections = data.connections || [];
    for (const person of connections) {
      const phones = person.phoneNumbers || [];
      if (phones.length === 0) continue;

      const baseName = person.names?.[0]?.displayName?.trim();
      const org = person.organizations?.[0]?.name?.trim();

      phones.forEach((phoneObj, index) => {
        const rawPhone = (phoneObj.canonicalForm || phoneObj.value || '').trim();
        if (!rawPhone) return;

        const phoneType =
          phoneObj.formattedType?.trim() || phoneObj.type?.trim() || 'Mobile';
        const displayName =
          baseName ||
          rawPhone;
        const entryName =
          phones.length > 1 && baseName
            ? `${baseName} (${phoneType || index + 1})`
            : displayName;

        results.push({
          name: entryName,
          phone: rawPhone,
          relation: org || phoneType || 'Google',
          source: 'google',
        });
      });
    }

    pageToken = data.nextPageToken;
    pageCount += 1;
  } while (pageToken && pageCount < 5);

  return results;
}

interface DeviceContactPickerRecord {
  name?: string[];
  tel?: string[];
}

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: string[],
      options?: { multiple?: boolean }
    ) => Promise<DeviceContactPickerRecord[]>;
  };
}

export function isContactPickerSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  return 'contacts' in navigator && 'ContactsManager' in window;
}

export async function pickDeviceContacts(): Promise<ImportedContactInput[]> {
  const nav = navigator as NavigatorWithContacts;
  if (!nav.contacts?.select) {
    throw new Error('Device Contact Picker is not supported on this browser.');
  }

  const picked = await nav.contacts.select(['name', 'tel'], {
    multiple: true,
  });

  const imported: ImportedContactInput[] = [];
  for (const item of picked) {
    const baseName = item.name?.[0]?.trim() || 'Unnamed Contact';
    const tels = item.tel || [];
    tels.forEach((rawTel, idx) => {
      const clean = rawTel.trim();
      if (!clean) return;
      imported.push({
        name: tels.length > 1 ? `${baseName} (${idx + 1})` : baseName,
        phone: clean,
        relation: 'Phone',
        source: 'device',
      });
    });
  }

  return imported;
}

export function parseVCardContacts(vcfText: string): ImportedContactInput[] {
  const imported: ImportedContactInput[] = [];
  // Unfold soft-wrapped lines per RFC 6350
  const unfolded = vcfText.replace(/\r?\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);

  for (const card of cards) {
    const lines = card.split(/\r?\n/);
    let fullName = '';
    const phones: Array<{ value: string; label: string }> = [];

    for (const line of lines) {
      const upper = line.toUpperCase();
      if (upper.startsWith('FN:') || upper.startsWith('FN;')) {
        const idx = line.indexOf(':');
        if (idx >= 0) {
          fullName = line.slice(idx + 1).trim();
        }
      } else if (!fullName && (upper.startsWith('N:') || upper.startsWith('N;'))) {
        const idx = line.indexOf(':');
        if (idx >= 0) {
          const parts = line
            .slice(idx + 1)
            .split(';')
            .map((p) => p.trim())
            .filter(Boolean);
          if (parts.length > 0) {
            fullName = parts.reverse().join(' ');
          }
        }
      } else if (upper.startsWith('TEL')) {
        const idx = line.indexOf(':');
        if (idx >= 0) {
          const value = line.slice(idx + 1).trim();
          if (value) {
            const meta = line.slice(0, idx).toUpperCase();
            const label = meta.includes('WORK')
              ? 'Work'
              : meta.includes('HOME')
                ? 'Home'
                : 'Phone';
            phones.push({ value, label });
          }
        }
      }
    }

    phones.forEach((p, idx) => {
      const name = fullName || p.value;
      imported.push({
        name: phones.length > 1 && fullName ? `${name} (${p.label || idx + 1})` : name,
        phone: p.value,
        relation: p.label,
        source: 'device',
      });
    });
  }

  return imported;
}
