import type { LoanDocument, RabDocument, WorkspaceData } from '../types';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function formatNumber(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return '';
  return Math.round(amount).toLocaleString('id-ID');
}

export function parseNumericInput(raw: string): number | null {
  const cleaned = raw.replace(/[^\d]/g, '');
  if (!cleaned) return null;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function extractLeadingQuantity(satuan: string): number | null {
  const trimmed = satuan.trim().toLowerCase();
  if (!trimmed) return null;
  // Support "1 1/2" or "1/2" or "2 pack" or "Setengah dus"
  if (trimmed.startsWith('setengah')) return 0.5;
  const mixedMatch = trimmed.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)/);
  if (mixedMatch) {
    const whole = Number.parseFloat(mixedMatch[1]);
    const num = Number.parseFloat(mixedMatch[2]);
    const den = Number.parseFloat(mixedMatch[3]);
    if (den > 0) return whole + num / den;
  }
  const fracMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)/);
  if (fracMatch) {
    const num = Number.parseFloat(fracMatch[1]);
    const den = Number.parseFloat(fracMatch[2]);
    if (den > 0) return num / den;
  }
  const numMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)/);
  if (numMatch) {
    const val = Number.parseFloat(numMatch[1].replace(',', '.'));
    return Number.isFinite(val) ? val : null;
  }
  return null;
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportLoanCsv(loan: LoanDocument): void {
  const headers = [
    'No',
    'Nama Barang',
    'Jumlah',
    'Pemilik',
    'Diterima',
    'Paraf/Catatan Diterima',
    'Dikembalikan',
    'Paraf/Catatan Dikembalikan',
  ];
  const rows = loan.items.map((item, idx) => [
    idx + 1,
    item.nama,
    item.jumlah,
    item.pemilik,
    item.diterima ? 'Ya' : 'Belum',
    item.diterimaCatatan,
    item.dikembalikan ? 'Ya' : 'Belum',
    item.dikembalikanCatatan,
  ]);
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
  downloadTextFile(
    `daftar-barang-dipinjam-${loan.tanggal || 'div-konsumsi'}.csv`,
    `\uFEFF${csv}`,
    'text/csv;charset=utf-8;'
  );
}

export function exportRabCsv(rab: RabDocument): void {
  const headers = [
    'No',
    'Kategori',
    'Nama',
    'Satuan',
    'Harga',
    'Jumlah',
    'Jenis',
    'Status Terpenuhi',
    'Catatan',
  ];
  const rows: (string | number)[][] = [];
  let counter = 1;
  for (const cat of rab.categories) {
    for (const item of cat.items) {
      rows.push([
        counter++,
        cat.nama,
        item.nama,
        item.satuan,
        item.harga ?? '',
        item.donasi ? 'Donasi' : item.jumlah,
        item.donasi ? 'Donasi' : 'Berbayar',
        item.terpenuhi ? 'Sudah Terpenuhi' : 'Belum Terpenuhi',
        item.catatan,
      ]);
    }
  }
  const grandTotal = rab.categories.reduce(
    (sum, cat) =>
      sum + cat.items.reduce((cs, it) => cs + (it.donasi ? 0 : it.jumlah), 0),
    0
  );
  rows.push(['', '', 'TOTAL ANGGARAN BERBAYAR', '', '', grandTotal, '', '', '']);
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
  downloadTextFile(
    `rab-divisi-konsumsi-${rab.tanggal || 'revisi'}.csv`,
    `\uFEFF${csv}`,
    'text/csv;charset=utf-8;'
  );
}

export function exportWorkspaceJson(data: WorkspaceData): void {
  const payload = JSON.stringify(data, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(
    `cadangan-divisi-konsumsi-${dateStamp}.json`,
    payload,
    'application/json;charset=utf-8;'
  );
}

export function formatShortTimestamp(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
