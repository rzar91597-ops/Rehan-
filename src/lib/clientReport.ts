import { escapeHtml, formatInr } from './contractorCalc';
import type {
  ContractorBusinessProfile,
  ContractorSite,
  DailyWorkReportItem,
  HazriRecord,
  SiteExpenseItem,
  SitePhotoItem,
  SnagItem,
  ContractorWorker,
} from '../types/assistant';

export interface ClientReportData {
  site: ContractorSite;
  businessProfile: ContractorBusinessProfile;
  siteExpenses: SiteExpenseItem[];
  hazriRecords: HazriRecord[];
  workers: ContractorWorker[];
  dailyReports: DailyWorkReportItem[];
  snags: SnagItem[];
  photos: SitePhotoItem[];
}

export function buildClientReportSummary(data: ClientReportData) {
  const { site, siteExpenses, hazriRecords, workers, dailyReports, snags, photos } = data;
  const materialCost = siteExpenses
    .filter((e) => e.siteId === site.id)
    .reduce((s, e) => s + (e.amount || 0), 0);

  const workerMap = new Map(workers.map((w) => [w.id, w]));
  const labourCost = hazriRecords.reduce((s, r) => {
    const w = workerMap.get(r.workerId);
    if (!w) return s;
    const onSite = r.siteId === site.id || (!r.siteId && w.siteId === site.id);
    if (!onSite) return s;
    const mult = r.status === 'P' ? 1 : r.status === 'H' ? 0.5 : 0;
    return s + Math.round(mult * w.dailyRate);
  }, 0);

  const siteDprs = dailyReports
    .filter((r) => r.siteId === site.id)
    .slice(0, 5);
  const siteSnags = snags.filter((s) => s.siteId === site.id);
  const openSnags = siteSnags.filter((s) => !s.done);
  const doneSnags = siteSnags.filter((s) => s.done);
  const sitePhotos = photos.filter((p) => p.siteId === site.id).slice(0, 6);
  const pendingBalance = Math.max(0, (site.budget || 0) - (site.receivedAmount || 0));

  return {
    materialCost,
    labourCost,
    totalSpent: materialCost + labourCost,
    pendingBalance,
    siteDprs,
    openSnags,
    doneSnags,
    sitePhotos,
  };
}

export function buildClientReportWhatsAppText(data: ClientReportData): string {
  const { site, businessProfile } = data;
  const s = buildClientReportSummary(data);
  const latestWork = s.siteDprs[0]?.workDone
    ? `\n*Latest Site Work (${s.siteDprs[0].dateIso}):* ${s.siteDprs[0].workDone}`
    : '';
  const openSnagText =
    s.openSnags.length > 0
      ? `\n*Active Checklist (${s.openSnags.length} pending, ${s.doneSnags.length} resolved):*\n${s.openSnags
          .slice(0, 4)
          .map((x) => `• ${x.room}: ${x.issue}`)
          .join('\n')}`
      : `\n*Quality Check:* ${s.doneSnags.length > 0 ? `All ${s.doneSnags.length} snag points cleared.` : 'Work progressing smoothly on schedule.'}`;

  return [
    `*${businessProfile.companyName || 'Site Progress Report'}*`,
    `Namaste ${site.clientName} ji, aapki site *${site.projectName}* ka latest update:`,
    '',
    `• *Work Progress:* ${site.progressPct}% (${site.status.replace('_', ' ').toUpperCase()})`,
    `• *Total Budget:* ${formatInr(site.budget)}`,
    `• *Payment Received:* ${formatInr(site.receivedAmount)}`,
    `• *Pending Balance:* ${formatInr(s.pendingBalance)}`,
    latestWork,
    openSnagText,
    '',
    businessProfile.ownerName || businessProfile.phone
      ? `Regards, ${businessProfile.ownerName || ''} ${businessProfile.phone ? `(${businessProfile.phone})` : ''}`.trim()
      : 'Sent via JARVIS Contractor OS',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

export function printClientProgressReportPdf(data: ClientReportData): void {
  const { site, businessProfile } = data;
  const s = buildClientReportSummary(data);
  const today = new Date().toISOString().slice(0, 10);

  const dprHtml = s.siteDprs.length
    ? s.siteDprs
        .map(
          (d) => `
      <tr>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;white-space:nowrap;">${escapeHtml(d.dateIso)}</td>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${d.workerCount} workers</td>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${escapeHtml(d.workDone)}${d.materialNeededTomorrow ? `<div style="font-size:11px;color:#475569;">Next: ${escapeHtml(d.materialNeededTomorrow)}</div>` : ''}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="3" style="padding:10px;color:#64748b;text-align:center;">No DPR entries logged for this site yet.</td></tr>`;

  const snagHtml =
    s.openSnags.length > 0 || s.doneSnags.length > 0
      ? [...s.openSnags, ...s.doneSnags.slice(0, 6)]
          .slice(0, 10)
          .map(
            (sn) => `
        <div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed #e2e8f0;font-size:12px;">
          <span><strong>${escapeHtml(sn.room)}</strong>: ${escapeHtml(sn.issue)}</span>
          <span style="font-weight:bold;color:${sn.done ? '#16a34a' : '#d97706'};">${sn.done ? 'DONE' : sn.priority.toUpperCase()}</span>
        </div>`
          )
          .join('')
      : '<p style="font-size:12px;color:#64748b;">No open snags recorded.</p>';

  const photosHtml = s.sitePhotos.length
    ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px;">
        ${s.sitePhotos
          .map(
            (p) => `
          <div style="border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;">
            <img src="${p.dataUrl}" style="width:100%;height:110px;object-fit:cover;display:block;" />
            <div style="padding:4px 6px;font-size:10px;color:#334155;">
              <strong>${escapeHtml(p.stage.toUpperCase())}</strong> · ${escapeHtml(p.caption || p.dateIso)}
            </div>
          </div>`
          )
          .join('')}
      </div>`
    : '';

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Site Report - ${escapeHtml(site.projectName)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
  .card { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; }
  .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin:14px 0; }
  .bar-bg { width:100%; height:12px; background:#e2e8f0; border-radius:999px; overflow:hidden; margin-top:6px; }
  .bar-fill { height:100%; background:#0284c7; width:${Math.max(0, Math.min(100, site.progressPct))}%; }
  table { width:100%; border-collapse:collapse; font-size:12px; margin-top:8px; }
  th { background:#0f172a; color:#fff; text-align:left; padding:7px; }
</style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0284c7;padding-bottom:10px;">
    <div>
      <h1 style="margin:0;color:#0284c7;font-size:20px;">${escapeHtml(businessProfile.companyName || 'Interior Contracting')}</h1>
      <div style="font-size:12px;color:#475569;">${escapeHtml(businessProfile.ownerName || '')} ${businessProfile.phone ? `· ${escapeHtml(businessProfile.phone)}` : ''}</div>
    </div>
    <div style="text-align:right;font-size:12px;">
      <div style="font-weight:bold;font-size:14px;">CLIENT PROGRESS REPORT</div>
      <div>Date: ${today}</div>
    </div>
  </div>

  <div style="margin-top:12px;font-size:13px;">
    <strong>Project:</strong> ${escapeHtml(site.projectName)} &nbsp;|&nbsp;
    <strong>Client:</strong> ${escapeHtml(site.clientName)} ${site.clientPhone ? `(${escapeHtml(site.clientPhone)})` : ''}
    ${site.address ? `<br/><strong>Address:</strong> ${escapeHtml(site.address)}` : ''}
  </div>

  <div class="card" style="margin-top:12px;">
    <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:bold;">
      <span>Overall Site Completion</span>
      <span>${site.progressPct}% (${escapeHtml(site.status.replace('_', ' ').toUpperCase())})</span>
    </div>
    <div class="bar-bg"><div class="bar-fill"></div></div>
  </div>

  <div class="kpis">
    <div class="card"><div style="font-size:11px;color:#64748b;">Total Budget</div><div style="font-size:15px;font-weight:bold;">${escapeHtml(formatInr(site.budget))}</div></div>
    <div class="card"><div style="font-size:11px;color:#64748b;">Received</div><div style="font-size:15px;font-weight:bold;color:#16a34a;">${escapeHtml(formatInr(site.receivedAmount))}</div></div>
    <div class="card"><div style="font-size:11px;color:#64748b;">Balance Due</div><div style="font-size:15px;font-weight:bold;color:#d97706;">${escapeHtml(formatInr(s.pendingBalance))}</div></div>
    <div class="card"><div style="font-size:11px;color:#64748b;">Open Snags</div><div style="font-size:15px;font-weight:bold;">${s.openSnags.length}</div></div>
  </div>

  <h3 style="margin:14px 0 4px;font-size:13px;color:#0284c7;">Recent Daily Work Logs (DPR)</h3>
  <table>
    <thead><tr><th>Date</th><th>Team</th><th>Work Completed</th></tr></thead>
    <tbody>${dprHtml}</tbody>
  </table>

  <h3 style="margin:14px 0 4px;font-size:13px;color:#0284c7;">Inspection & Quality Checklist</h3>
  ${snagHtml}

  ${s.sitePhotos.length ? `<h3 style="margin:14px 0 4px;font-size:13px;color:#0284c7;">Site Photo Gallery</h3>${photosHtml}` : ''}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.srcdoc = html;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1500);
    }
  };
}
