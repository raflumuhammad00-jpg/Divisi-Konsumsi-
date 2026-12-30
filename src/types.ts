export type ViewId = 'overview' | 'loan' | 'rab' | 'archive';

export interface LoanItem {
  id: string;
  nama: string;
  jumlah: string;
  pemilik: string;
  diterima: boolean;
  diterimaCatatan: string;
  dikembalikan: boolean;
  dikembalikanCatatan: string;
}

export interface LoanDocument {
  judul: string;
  subjudul: string;
  tanggal: string;
  acara: string;
  catatan: string;
  pjLabel: string;
  pjNama: string;
  koordinatorLabel: string;
  koordinatorNama: string;
  items: LoanItem[];
}

export interface RabItem {
  id: string;
  nama: string;
  satuan: string;
  harga: number | null;
  jumlah: number;
  donasi: boolean;
  terpenuhi: boolean;
  catatan: string;
}

export interface RabCategory {
  id: string;
  nama: string;
  items: RabItem[];
}

export interface RabDocument {
  judul: string;
  keteranganHijau: string;
  tanggal: string;
  acara: string;
  categories: RabCategory[];
}

export interface WorkspaceData {
  version: number;
  updatedAt: string;
  loan: LoanDocument;
  rab: RabDocument;
}
