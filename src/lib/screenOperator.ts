export interface VisibleScreenControl {
  label: string;
  kind: 'button' | 'link' | 'input' | 'textarea' | 'select';
  xPct: number;
  yPct: number;
  valuePreview?: string;
}

export interface DomScreenActionResult {
  ok: boolean;
  summary: string;
  xPct?: number;
  yPct?: number;
  label?: string;
}

function isSecurityBlockedElement(el: HTMLElement): boolean {
  if (el.closest('[data-security-gate="true"]')) return true;
  if (el.closest('[data-screen-overlay="true"]')) return true;
  if (el instanceof HTMLInputElement && el.type === 'password') return true;
  return false;
}

function isElementVisible(el: HTMLElement): boolean {
  if (isSecurityBlockedElement(el)) return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    Number(style.opacity) === 0
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 4 && rect.height > 4 && rect.bottom >= 0 && rect.right >= 0;
}

function getElementLabel(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label')?.trim();
  const title = el.getAttribute('title')?.trim();
  const placeholder =
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el.placeholder?.trim()
      : '';
  const text = el.innerText?.replace(/\s+/g, ' ').trim() || '';
  return (aria || text || placeholder || title || '').slice(0, 80);
}

export function collectVisibleScreenElements(limit = 45): VisibleScreenControl[] {
  if (typeof document === 'undefined') return [];
  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);

  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled)'
    )
  );

  const items: VisibleScreenControl[] = [];
  const seen = new Set<string>();

  for (const el of candidates) {
    if (!isElementVisible(el)) continue;
    const label = getElementLabel(el);
    if (!label) continue;

    const rect = el.getBoundingClientRect();
    if (rect.top > vh || rect.left > vw) continue;

    const xPct = Math.round(((rect.left + rect.width / 2) / vw) * 100);
    const yPct = Math.round(((rect.top + rect.height / 2) / vh) * 100);
    const tag = el.tagName.toLowerCase();
    const kind: VisibleScreenControl['kind'] =
      tag === 'a'
        ? 'link'
        : tag === 'input'
          ? 'input'
          : tag === 'textarea'
            ? 'textarea'
            : tag === 'select'
              ? 'select'
              : 'button';

    const dedupeKey = `${kind}:${label.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    let valuePreview: string | undefined;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.value.trim()) {
        valuePreview = el.value.trim().slice(0, 40);
      }
    }

    items.push({ label, kind, xPct, yPct, valuePreview });
    if (items.length >= limit) break;
  }

  return items;
}

function findBestMatchingElement(
  target: string,
  selector: string
): HTMLElement | null {
  const query = target.trim().toLowerCase();
  if (!query) return null;

  const elements = Array.from(
    document.querySelectorAll<HTMLElement>(selector)
  ).filter(isElementVisible);

  let bestEl: HTMLElement | null = null;
  let bestScore = 0;

  for (const el of elements) {
    const candidates = [
      el.getAttribute('aria-label') || '',
      el.innerText || '',
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
        ? el.placeholder || ''
        : '',
      el.getAttribute('title') || '',
    ]
      .map((s) => s.replace(/\s+/g, ' ').trim().toLowerCase())
      .filter(Boolean);

    for (const candidate of candidates) {
      let score = 0;
      if (candidate === query) score = 100;
      else if (candidate.startsWith(query)) score = 80;
      else if (candidate.includes(query)) score = 60;
      else if (query.includes(candidate) && candidate.length >= 3) score = 40;

      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }
  }

  return bestEl;
}

function setReactInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function executeDomScreenAction(params: {
  action: 'click_element' | 'type_text' | 'scroll';
  target?: string;
  text?: string;
  submit?: boolean;
}): DomScreenActionResult {
  if (params.action === 'scroll') {
    const dir = (params.target || 'down').toLowerCase();
    const scrollContainers = Array.from(
      document.querySelectorAll<HTMLElement>('.overflow-y-auto')
    ).filter((el) => el.scrollHeight > el.clientHeight + 20 && isElementVisible(el));

    const container = scrollContainers[scrollContainers.length - 1] || null;
    const delta = Math.round(window.innerHeight * 0.65);

    if (container) {
      if (dir === 'top') container.scrollTo({ top: 0, behavior: 'smooth' });
      else if (dir === 'bottom')
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      else if (dir === 'up')
        container.scrollBy({ top: -delta, behavior: 'smooth' });
      else container.scrollBy({ top: delta, behavior: 'smooth' });
    } else {
      if (dir === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
      else if (dir === 'bottom')
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      else if (dir === 'up')
        window.scrollBy({ top: -delta, behavior: 'smooth' });
      else window.scrollBy({ top: delta, behavior: 'smooth' });
    }

    return {
      ok: true,
      summary: `Scrolled screen ${dir}`,
      xPct: 50,
      yPct: dir === 'up' || dir === 'top' ? 22 : 78,
      label: `Scroll ${dir}`,
    };
  }

  if (params.action === 'click_element') {
    const target = (params.target || '').trim();
    if (!target) {
      return { ok: false, summary: 'Specify which visible button or control to click.' };
    }

    const el = findBestMatchingElement(
      target,
      'button:not(:disabled), a[href], [role="button"], input[type="checkbox"], input[type="radio"]'
    );
    if (!el) {
      return {
        ok: false,
        summary: `No visible clickable element matching "${target}" found on the active screen.`,
      };
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const rect = el.getBoundingClientRect();
    const xPct = Math.round(
      ((rect.left + rect.width / 2) / Math.max(1, window.innerWidth)) * 100
    );
    const yPct = Math.round(
      ((rect.top + rect.height / 2) / Math.max(1, window.innerHeight)) * 100
    );
    const label = getElementLabel(el) || target;
    el.click();

    return {
      ok: true,
      summary: `Clicked "${label}"`,
      xPct,
      yPct,
      label: `Clicked: ${label}`,
    };
  }

  if (params.action === 'type_text') {
    const target = (params.target || '').trim();
    const text = params.text ?? '';
    const selector = 'textarea:not(:disabled), input:not(:disabled):not([type="checkbox"]):not([type="radio"]):not([type="file"])';
    let inputEl = target ? findBestMatchingElement(target, selector) : null;

    if (!inputEl) {
      const visibleInputs = Array.from(
        document.querySelectorAll<HTMLElement>(selector)
      ).filter(isElementVisible);
      inputEl = visibleInputs[visibleInputs.length - 1] || null;
    }

    if (
      !inputEl ||
      !(
        inputEl instanceof HTMLInputElement ||
        inputEl instanceof HTMLTextAreaElement
      )
    ) {
      return {
        ok: false,
        summary: `No visible text field matching "${target || 'input'}" found on screen.`,
      };
    }

    inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inputEl.focus();
    setReactInputValue(inputEl, text);

    const rect = inputEl.getBoundingClientRect();
    const xPct = Math.round(
      ((rect.left + rect.width / 2) / Math.max(1, window.innerWidth)) * 100
    );
    const yPct = Math.round(
      ((rect.top + rect.height / 2) / Math.max(1, window.innerHeight)) * 100
    );
    const label = getElementLabel(inputEl) || target || 'Input';

    if (params.submit) {
      const form = inputEl.closest('form');
      if (form) {
        form.requestSubmit();
      } else {
        inputEl.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
        );
      }
    }

    return {
      ok: true,
      summary: `Typed into "${label}"${params.submit ? ' & submitted' : ''}`,
      xPct,
      yPct,
      label: `Typed: ${label}`,
    };
  }

  return { ok: false, summary: 'Unsupported screen action.' };
}
