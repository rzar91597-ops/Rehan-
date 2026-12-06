export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  htmlLink?: string;
}

export interface GoogleEmailSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  unread: boolean;
}

export interface GoogleTaskEntry {
  id: string;
  title: string;
  notes?: string;
  due?: string;
  status: 'needsAction' | 'completed';
}

export interface GoogleWorkspaceSnapshot {
  connectedEmail?: string;
  events: GoogleCalendarEvent[];
  emails: GoogleEmailSummary[];
  tasks: GoogleTaskEntry[];
}

export async function fetchUpcomingCalendarEvents(
  accessToken: string,
  maxResults = 15
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(maxResults),
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Calendar API error (${res.status})`);
  }

  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((ev: Record<string, unknown>) => {
    const startObj = (ev.start as Record<string, string> | undefined) || {};
    const endObj = (ev.end as Record<string, string> | undefined) || {};
    return {
      id: String(ev.id || ''),
      summary: String(ev.summary || '(Untitled event)'),
      start: startObj.dateTime || startObj.date || '',
      end: endObj.dateTime || endObj.date || '',
      location: ev.location ? String(ev.location) : undefined,
      description: ev.description ? String(ev.description) : undefined,
      htmlLink: ev.htmlLink ? String(ev.htmlLink) : undefined,
    };
  });
}

export async function createCalendarEvent(
  accessToken: string,
  input: {
    summary: string;
    startIso: string;
    endIso: string;
    location?: string;
    description?: string;
  }
): Promise<GoogleCalendarEvent> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: input.summary,
        location: input.location || undefined,
        description: input.description || undefined,
        start: { dateTime: input.startIso, timeZone },
        end: { dateTime: input.endIso, timeZone },
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Could not create event (${res.status})`);
  }
  return {
    id: String(data.id || ''),
    summary: String(data.summary || input.summary),
    start: data.start?.dateTime || data.start?.date || input.startIso,
    end: data.end?.dateTime || data.end?.date || input.endIso,
    location: data.location,
    description: data.description,
    htmlLink: data.htmlLink,
  };
}

export async function fetchRecentEmails(
  accessToken: string,
  maxResults = 10
): Promise<GoogleEmailSummary[]> {
  const params = new URLSearchParams({
    maxResults: String(maxResults),
    labelIds: 'INBOX',
  });
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const listData = await listRes.json();
  if (!listRes.ok) {
    throw new Error(listData?.error?.message || `Gmail API error (${listRes.status})`);
  }

  const refs = Array.isArray(listData.messages) ? listData.messages : [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.slice(0, maxResults).map(async (ref: { id: string }) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!msgRes.ok) return null;
      const msg = await msgRes.json();
      const headers: Array<{ name: string; value: string }> =
        msg.payload?.headers || [];
      const findHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      return {
        id: String(msg.id || ref.id),
        threadId: String(msg.threadId || ''),
        subject: findHeader('Subject') || '(No subject)',
        from: findHeader('From') || 'Unknown sender',
        date: findHeader('Date') || '',
        snippet: String(msg.snippet || ''),
        unread: Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD'),
      } satisfies GoogleEmailSummary;
    })
  );

  return details.filter((d): d is GoogleEmailSummary => d !== null);
}

function encodeBase64UrlUtf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailMessage(
  accessToken: string,
  input: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const mime = [
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    '',
    input.body,
  ].join('\r\n');

  const raw = encodeBase64UrlUtf8(mime);

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gmail send failed (${res.status})`);
  }
  return { id: String(data.id || '') };
}

export async function fetchGoogleTasks(
  accessToken: string
): Promise<GoogleTaskEntry[]> {
  const res = await fetch(
    'https://tasks.googleapis.com/tasks/v1/lists/@me/tasks?showCompleted=false&maxResults=30',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Tasks API error (${res.status})`);
  }
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((t: Record<string, unknown>) => ({
    id: String(t.id || ''),
    title: String(t.title || ''),
    notes: t.notes ? String(t.notes) : undefined,
    due: t.due ? String(t.due) : undefined,
    status: t.status === 'completed' ? 'completed' : 'needsAction',
  }));
}

export async function createGoogleTask(
  accessToken: string,
  input: { title: string; notes?: string; dueIso?: string }
): Promise<GoogleTaskEntry> {
  const res = await fetch(
    'https://tasks.googleapis.com/tasks/v1/lists/@me/tasks',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: input.title,
        notes: input.notes || undefined,
        due: input.dueIso || undefined,
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Create Google Task failed (${res.status})`);
  }
  return {
    id: String(data.id || ''),
    title: String(data.title || input.title),
    notes: data.notes,
    due: data.due,
    status: 'needsAction',
  };
}

export async function completeGoogleTask(
  accessToken: string,
  taskId: string
): Promise<void> {
  const res = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/@me/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'completed' }),
    }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error?.message || `Complete Google Task failed (${res.status})`);
  }
}
