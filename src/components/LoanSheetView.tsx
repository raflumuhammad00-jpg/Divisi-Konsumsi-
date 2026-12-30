import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Plus, Search, Trash2, X } from 'lucide-react';
import type { LoanDocument, LoanItem } from '../types';
import { exportLoanCsv, generateId } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

type LoanFilter = 'all' | 'pending' | 'received' | 'returned';

interface LoanSheetViewProps {
  loan: LoanDocument;
  onChange: (next: LoanDocument) => void;
  addTrigger: number;
  onNotify: (message: string) => void;
}

export function LoanSheetView({
  loan,
  onChange,
  addTrigger,
  onNotify,
}: LoanSheetViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LoanFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<LoanItem | null>(null);
  const lastHandledTriggerRef = useRef(addTrigger);
  const loanRef = useRef(loan);
  const onChangeRef = useRef(onChange);
  loanRef.current = loan;
  onChangeRef.current = onChange;

  useEffect(() => {
    if (addTrigger === lastHandledTriggerRef.current) return;
    lastHandledTriggerRef.current = addTrigger;
    const newItem: LoanItem = {
      id: generateId('loan'),
      nama: '',
      jumlah: '1 buah',
      pemilik: '',
      diterima: false,
      diterimaCatatan: '',
      dikembalikan: false,
      dikembalikanCatatan: '',
    };
    setFilter('all');
    setSearch('');
    const current = loanRef.current;
    onChangeRef.current({ ...current, items: [...current.items, newItem] });
    setTimeout(() => {
      const el = document.getElementById(`loan-nama-${newItem.id}`);
      el?.focus();
    }, 60);
  }, [addTrigger]);

  const updateMeta = <K extends keyof LoanDocument>(field: K, value: LoanDocument[K]) => {
    onChange({ ...loan, [field]: value });
  };

  const updateItem = (id: string, patch: Partial<LoanItem>) => {
    onChange({
      ...loan,
      items: loan.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const handleAddRow = () => {
    const newItem: LoanItem = {
      id: generateId('loan'),
      nama: '',
      jumlah: '1 buah',
      pemilik: '',
      diterima: false,
      diterimaCatatan: '',
      dikembalikan: false,
      dikembalikanCatatan: '',
    };
    setFilter('all');
    setSearch('');
    onChange({ ...loan, items: [...loan.items, newItem] });
    onNotify('Baris barang baru ditambahkan');
    setTimeout(() => {
      const el = document.getElementById(`loan-nama-${newItem.id}`);
      el?.focus();
    }, 60);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    onChange({
      ...loan,
      items: loan.items.filter((item) => item.id !== deleteTarget.id),
    });
    onNotify(`"${deleteTarget.nama || 'Barang'}" dihapus`);
    setDeleteTarget(null);
  };

  const stats = useMemo(() => {
    const total = loan.items.length;
    const received = loan.items.filter((i) => i.diterima).length;
    const returned = loan.items.filter((i) => i.dikembalikan).length;
    const pending = loan.items.filter((i) => !i.diterima).length;
    return { total, received, returned, pending };
  }, [loan.items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loan.items
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        if (filter === 'pending' && item.diterima) return false;
        if (filter === 'received' && !item.diterima) return false;
        if (filter === 'returned' && !item.dikembalikan) return false;
        if (q) {
          const hay = `${item.nama} ${item.jumlah} ${item.pemilik} ${item.diterimaCatatan} ${item.dikembalikanCatatan}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      });
  }, [loan.items, search, filter]);

  return (
    <div className="space-y-5">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-1">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang atau pemilik..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F2540] focus:outline-none focus:ring-2 focus:ring-[#0F2540]/10"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex items-center overflow-x-auto rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'all', label: `Semua (${stats.total})` },
                { id: 'pending', label: `Belum (${stats.pending})` },
                { id: 'received', label: `Diterima (${stats.received})` },
                { id: 'returned', label: `Kembali (${stats.returned})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              exportLoanCsv(loan);
              onNotify('Berkas CSV daftar barang diunduh');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#193659] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Baris
          </button>
        </div>
      </div>

      {/* Document Sheet */}
      <article className="print-sheet rounded-xl border border-slate-200 bg-white p-5 sm:p-8">
        {/* Editable Document Header mirroring the PDF */}
        <header className="flex flex-col gap-5 border-b-2 border-[#0F2540] pb-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <input
              type="text"
              value={loan.judul}
              onChange={(e) => updateMeta('judul', e.target.value)}
              aria-label="Judul dokumen"
              className="cell-input -ml-2 text-2xl font-bold tracking-tight text-[#0F2540]"
            />
            <input
              type="text"
              value={loan.subjudul}
              onChange={(e) => updateMeta('subjudul', e.target.value)}
              aria-label="Subjudul dokumen"
              className="cell-input -ml-2 text-sm text-slate-600"
            />
          </div>

          <div className="grid grid-cols-[72px_1fr] items-center gap-x-3 gap-y-2 md:w-72 shrink-0">
            <label htmlFor="loan-tanggal" className="text-xs font-medium text-slate-600 md:text-right">
              Tanggal:
            </label>
            <input
              id="loan-tanggal"
              type="text"
              value={loan.tanggal}
              onChange={(e) => updateMeta('tanggal', e.target.value)}
              placeholder="Contoh: 30 Des 2026"
              className="border-b border-slate-300 bg-transparent px-1 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F2540] focus:outline-none"
            />
            <label htmlFor="loan-acara" className="text-xs font-medium text-slate-600 md:text-right">
              Acara:
            </label>
            <input
              id="loan-acara"
              type="text"
              value={loan.acara}
              onChange={(e) => updateMeta('acara', e.target.value)}
              placeholder="Nama acara / kegiatan"
              className="border-b border-slate-300 bg-transparent px-1 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F2540] focus:outline-none"
            />
          </div>
        </header>

        {/* Quiet editing hint */}
        <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Klik langsung teks di dalam tabel untuk mengedit, atau centang kolom Diterima dan Dikembalikan.</span>
          <span className="tabular-nums">
            Menampilkan {filteredItems.length} dari {loan.items.length} barang
          </span>
        </div>

        {/* Desktop Table */}
        <div className="mt-4 hidden md:block overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="print-navy-header bg-[#0F2540] text-left text-xs font-semibold text-white">
                <th className="w-12 px-3 py-3 text-center">No.</th>
                <th className="px-3 py-3">Nama Barang</th>
                <th className="w-32 px-3 py-3 text-center">Jumlah</th>
                <th className="w-44 px-3 py-3">Pemilik</th>
                <th className="w-44 px-3 py-3 text-center">Diterima</th>
                <th className="w-44 px-3 py-3 text-center">Dikembalikan</th>
                <th className="no-print w-12 px-2 py-3 text-center">
                  <span className="sr-only">Hapus</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Tidak ada barang yang sesuai dengan filter atau pencarian.
                  </td>
                </tr>
              ) : (
                filteredItems.map(({ item, originalIndex }) => (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      item.dikembalikan
                        ? 'bg-emerald-50/60'
                        : item.diterima
                          ? 'bg-slate-50/80'
                          : 'bg-white hover:bg-slate-50/60'
                    }`}
                  >
                    <td className="px-3 py-2 text-center font-mono text-xs text-slate-500 tabular-nums">
                      {originalIndex + 1}
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        id={`loan-nama-${item.id}`}
                        type="text"
                        value={item.nama}
                        onChange={(e) => updateItem(item.id, { nama: e.target.value })}
                        placeholder="Nama barang..."
                        className="cell-input font-medium text-slate-900"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={item.jumlah}
                        onChange={(e) => updateItem(item.id, { jumlah: e.target.value })}
                        placeholder="0 buah"
                        className="cell-input text-center font-mono text-xs text-slate-800 tabular-nums"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={item.pemilik}
                        onChange={(e) => updateItem(item.id, { pemilik: e.target.value })}
                        placeholder="Isi pemilik..."
                        className="cell-input text-sm text-slate-800 placeholder:text-slate-400"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, { diterima: !item.diterima })}
                          aria-pressed={item.diterima}
                          aria-label={`Tandai ${item.nama || 'barang'} diterima`}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            item.diterima
                              ? 'border-[#0F2540] bg-[#0F2540] text-white'
                              : 'border-slate-300 bg-white text-transparent hover:border-[#0F2540]'
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <input
                          type="text"
                          value={item.diterimaCatatan}
                          onChange={(e) =>
                            updateItem(item.id, { diterimaCatatan: e.target.value })
                          }
                          placeholder="Paraf / catatan"
                          className="cell-input text-xs text-slate-700 placeholder:text-slate-400"
                        />
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.id, { dikembalikan: !item.dikembalikan })
                          }
                          aria-pressed={item.dikembalikan}
                          aria-label={`Tandai ${item.nama || 'barang'} dikembalikan`}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            item.dikembalikan
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-slate-300 bg-white text-transparent hover:border-emerald-700'
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <input
                          type="text"
                          value={item.dikembalikanCatatan}
                          onChange={(e) =>
                            updateItem(item.id, { dikembalikanCatatan: e.target.value })
                          }
                          placeholder="Paraf / catatan"
                          className="cell-input text-xs text-slate-700 placeholder:text-slate-400"
                        />
                      </div>
                    </td>
                    <td className="no-print px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        aria-label={`Hapus ${item.nama || 'barang'}`}
                        title="Hapus baris"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="mt-4 space-y-3 md:hidden">
          {filteredItems.length === 0 ? (
            <div className="rounded-lg border border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              Tidak ada barang yang sesuai dengan filter atau pencarian.
            </div>
          ) : (
            filteredItems.map(({ item, originalIndex }) => (
              <div
                key={item.id}
                className={`rounded-lg border border-slate-200 p-4 space-y-3 ${
                  item.dikembalikan
                    ? 'bg-emerald-50/60'
                    : item.diterima
                      ? 'bg-slate-50'
                      : 'bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {originalIndex + 1}.
                    </span>
                    <input
                      type="text"
                      value={item.nama}
                      onChange={(e) => updateItem(item.id, { nama: e.target.value })}
                      placeholder="Nama barang..."
                      className="cell-input text-sm font-semibold text-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                    aria-label={`Hapus ${item.nama || 'barang'}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-500">Jumlah</span>
                    <input
                      type="text"
                      value={item.jumlah}
                      onChange={(e) => updateItem(item.id, { jumlah: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-500">Pemilik</span>
                    <input
                      type="text"
                      value={item.pemilik}
                      onChange={(e) => updateItem(item.id, { pemilik: e.target.value })}
                      placeholder="Nama pemilik"
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateItem(item.id, { diterima: !item.diterima })}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      item.diterima
                        ? 'border-[#0F2540] bg-[#0F2540] text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {item.diterima ? 'Sudah Diterima' : 'Tandai Diterima'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateItem(item.id, { dikembalikan: !item.dikembalikan })}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      item.dikembalikan
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {item.dikembalikan ? 'Sudah Kembali' : 'Tandai Kembali'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={item.diterimaCatatan}
                    onChange={(e) => updateItem(item.id, { diterimaCatatan: e.target.value })}
                    placeholder="Paraf terima..."
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                  />
                  <input
                    type="text"
                    value={item.dikembalikanCatatan}
                    onChange={(e) => updateItem(item.id, { dikembalikanCatatan: e.target.value })}
                    placeholder="Paraf kembali..."
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Editable Note */}
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs font-semibold text-[#0F2540]">Catatan</div>
          <textarea
            value={loan.catatan}
            onChange={(e) => updateMeta('catatan', e.target.value)}
            rows={2}
            aria-label="Catatan dokumen"
            className="mt-1 w-full resize-y rounded-md border border-transparent bg-transparent px-1 py-1 text-xs leading-relaxed text-slate-700 focus:border-[#0F2540] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Editable Signature Block mirroring the original PDF */}
        <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2">
          <div className="flex flex-col items-center text-center">
            <input
              type="text"
              value={loan.pjLabel}
              onChange={(e) => updateMeta('pjLabel', e.target.value)}
              aria-label="Label penanggung jawab"
              className="cell-input text-center text-sm text-slate-700"
            />
            <div className="h-14" />
            <div className="flex w-56 items-center justify-center gap-1 border-t border-slate-800 pt-1.5 text-sm text-slate-800">
              <span>(</span>
              <input
                type="text"
                value={loan.pjNama}
                onChange={(e) => updateMeta('pjNama', e.target.value)}
                placeholder="Nama Penanggung Jawab"
                className="w-full bg-transparent text-center text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <span>)</span>
            </div>
          </div>

          <div className="flex flex-col items-center text-center">
            <input
              type="text"
              value={loan.koordinatorLabel}
              onChange={(e) => updateMeta('koordinatorLabel', e.target.value)}
              aria-label="Label koordinator"
              className="cell-input text-center text-sm text-slate-700"
            />
            <div className="h-14" />
            <div className="flex w-56 items-center justify-center gap-1 border-t border-slate-800 pt-1.5 text-sm text-slate-800">
              <span>(</span>
              <input
                type="text"
                value={loan.koordinatorNama}
                onChange={(e) => updateMeta('koordinatorNama', e.target.value)}
                placeholder="Nama Koordinator"
                className="w-full bg-transparent text-center text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <span>)</span>
            </div>
          </div>
        </div>
      </article>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Hapus Barang Pinjaman?"
        description={`"${deleteTarget?.nama || 'Baris ini'}" akan dihapus dari Daftar Barang yang Dipinjam.`}
        confirmLabel="Hapus"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
