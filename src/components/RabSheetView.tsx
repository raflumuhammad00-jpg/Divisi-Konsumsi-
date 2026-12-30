import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Check, Download, FolderPlus, Plus, Search, Trash2, X } from 'lucide-react';
import type { RabCategory, RabDocument, RabItem } from '../types';
import {
  exportRabCsv,
  extractLeadingQuantity,
  formatNumber,
  formatRupiah,
  generateId,
  parseNumericInput,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

type RabFilter = 'all' | 'pending' | 'fulfilled' | 'donation' | 'paid';

interface RabSheetViewProps {
  rab: RabDocument;
  onChange: (next: RabDocument) => void;
  addTrigger: number;
  onNotify: (message: string) => void;
}

export function RabSheetView({
  rab,
  onChange,
  addTrigger,
  onNotify,
}: RabSheetViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RabFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [deleteTarget, setDeleteTarget] = useState<{
    categoryId: string;
    item: RabItem;
  } | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<RabCategory | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showAddCategory, setShowAddCategory] = useState(false);
  const lastHandledTriggerRef = useRef(addTrigger);
  const rabRef = useRef(rab);
  const onChangeRef = useRef(onChange);
  const categoryFilterRef = useRef(categoryFilter);
  rabRef.current = rab;
  onChangeRef.current = onChange;
  categoryFilterRef.current = categoryFilter;

  const addItemToCategory = (categoryId: string) => {
    const newItem: RabItem = {
      id: generateId('rab'),
      nama: '',
      satuan: '1 pcs',
      harga: null,
      jumlah: 0,
      donasi: false,
      terpenuhi: false,
      catatan: '',
    };
    setFilter('all');
    setSearch('');
    onChange({
      ...rab,
      categories: rab.categories.map((cat) =>
        cat.id === categoryId ? { ...cat, items: [...cat.items, newItem] } : cat
      ),
    });
    onNotify('Item RAB baru ditambahkan');
    setTimeout(() => {
      const el = document.getElementById(`rab-nama-${newItem.id}`);
      el?.focus();
    }, 60);
  };

  useEffect(() => {
    if (addTrigger === lastHandledTriggerRef.current) return;
    lastHandledTriggerRef.current = addTrigger;
    const currentRab = rabRef.current;
    const activeCat = categoryFilterRef.current;
    const targetCatId =
      activeCat !== 'all' ? activeCat : currentRab.categories[0]?.id;
    if (!targetCatId) return;
    const newItem: RabItem = {
      id: generateId('rab'),
      nama: '',
      satuan: '1 pcs',
      harga: null,
      jumlah: 0,
      donasi: false,
      terpenuhi: false,
      catatan: '',
    };
    setFilter('all');
    setSearch('');
    onChangeRef.current({
      ...currentRab,
      categories: currentRab.categories.map((cat) =>
        cat.id === targetCatId ? { ...cat, items: [...cat.items, newItem] } : cat
      ),
    });
    setTimeout(() => {
      const el = document.getElementById(`rab-nama-${newItem.id}`);
      el?.focus();
    }, 60);
  }, [addTrigger]);

  const updateMeta = <K extends keyof RabDocument>(field: K, value: RabDocument[K]) => {
    onChange({ ...rab, [field]: value });
  };

  const updateCategoryName = (categoryId: string, nama: string) => {
    onChange({
      ...rab,
      categories: rab.categories.map((cat) =>
        cat.id === categoryId ? { ...cat, nama } : cat
      ),
    });
  };

  const updateItem = (categoryId: string, itemId: string, patch: Partial<RabItem>) => {
    onChange({
      ...rab,
      categories: rab.categories.map((cat) =>
        cat.id === categoryId
          ? {
              ...cat,
              items: cat.items.map((item) =>
                item.id === itemId ? { ...item, ...patch } : item
              ),
            }
          : cat
      ),
    });
  };

  const handleAutoCalc = (categoryId: string, item: RabItem) => {
    const qty = extractLeadingQuantity(item.satuan);
    if (!qty || item.harga === null) {
      onNotify('Isi angka satuan dan harga terlebih dahulu');
      return;
    }
    const computed = Math.round(qty * item.harga);
    updateItem(categoryId, item.id, { jumlah: computed, donasi: false });
    onNotify(`Subtotal dihitung: ${formatRupiah(computed)}`);
  };

  const handleCreateCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    const cat: RabCategory = {
      id: generateId('cat'),
      nama: trimmed,
      items: [],
    };
    onChange({ ...rab, categories: [...rab.categories, cat] });
    setNewCategoryName('');
    setShowAddCategory(false);
    setCategoryFilter('all');
    onNotify(`Kategori "${trimmed}" ditambahkan`);
  };

  const handleConfirmDeleteItem = () => {
    if (!deleteTarget) return;
    onChange({
      ...rab,
      categories: rab.categories.map((cat) =>
        cat.id === deleteTarget.categoryId
          ? {
              ...cat,
              items: cat.items.filter((item) => item.id !== deleteTarget.item.id),
            }
          : cat
      ),
    });
    onNotify(`"${deleteTarget.item.nama || 'Item'}" dihapus`);
    setDeleteTarget(null);
  };

  const handleConfirmDeleteCategory = () => {
    if (!deleteCategoryTarget) return;
    onChange({
      ...rab,
      categories: rab.categories.filter((cat) => cat.id !== deleteCategoryTarget.id),
    });
    if (categoryFilter === deleteCategoryTarget.id) {
      setCategoryFilter('all');
    }
    onNotify(`Kategori "${deleteCategoryTarget.nama}" dihapus`);
    setDeleteCategoryTarget(null);
  };

  const totals = useMemo(() => {
    let totalCount = 0;
    let fulfilledCount = 0;
    let donationCount = 0;
    let paidTotal = 0;
    let paidFulfilled = 0;
    for (const cat of rab.categories) {
      for (const item of cat.items) {
        totalCount++;
        if (item.terpenuhi) fulfilledCount++;
        if (item.donasi) {
          donationCount++;
        } else {
          paidTotal += item.jumlah;
          if (item.terpenuhi) paidFulfilled += item.jumlah;
        }
      }
    }
    return {
      totalCount,
      fulfilledCount,
      pendingCount: totalCount - fulfilledCount,
      donationCount,
      paidCount: totalCount - donationCount,
      paidTotal,
      paidFulfilled,
      paidRemaining: Math.max(0, paidTotal - paidFulfilled),
    };
  }, [rab.categories]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rab.categories
      .filter((cat) => categoryFilter === 'all' || cat.id === categoryFilter)
      .map((cat) => {
        const items = cat.items.filter((item) => {
          if (filter === 'pending' && item.terpenuhi) return false;
          if (filter === 'fulfilled' && !item.terpenuhi) return false;
          if (filter === 'donation' && !item.donasi) return false;
          if (filter === 'paid' && item.donasi) return false;
          if (q) {
            const hay = `${cat.nama} ${item.nama} ${item.satuan} ${item.catatan}`.toLowerCase();
            return hay.includes(q);
          }
          return true;
        });
        const subtotal = cat.items.reduce(
          (sum, it) => sum + (it.donasi ? 0 : it.jumlah),
          0
        );
        const visibleSubtotal = items.reduce(
          (sum, it) => sum + (it.donasi ? 0 : it.jumlah),
          0
        );
        return { category: cat, items, subtotal, visibleSubtotal };
      })
      .filter((group) => group.items.length > 0 || (!q && filter === 'all'));
  }, [rab.categories, categoryFilter, filter, search]);

  return (
    <div className="space-y-5">
      {/* Compact Live Budget Summary Strip */}
      <div className="no-print grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-4 lg:divide-y-0 lg:divide-x">
        <div className="px-4 py-3.5 border-r border-slate-200 lg:border-r-0">
          <div className="text-[11px] font-medium text-slate-500">Total RAB Berbayar</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[#0F2540] tabular-nums">
            {formatRupiah(totals.paidTotal)}
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">Sisa Belum Terpenuhi</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatRupiah(totals.paidRemaining)}
          </div>
        </div>
        <div className="px-4 py-3.5 border-r border-slate-200 lg:border-r-0">
          <div className="text-[11px] font-medium text-slate-500">Terpenuhi (Hijau)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
            {totals.fulfilledCount}/{totals.totalCount} item
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">Item Donasi</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {totals.donationCount} item
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="no-print flex flex-col gap-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-1">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari bahan, snack, atau minuman..."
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

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter kategori RAB"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0F2540] focus:outline-none"
            >
              <option value="all">Semua Kategori ({rab.categories.length})</option>
              {rab.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nama} ({cat.items.length})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddCategory((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Kategori Baru
            </button>
            <button
              type="button"
              onClick={() => {
                exportRabCsv(rab);
                onNotify('Berkas CSV RAB Konsumsi diunduh');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV
            </button>
          </div>
        </div>

        {/* Status segmented tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center overflow-x-auto rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'all', label: `Semua (${totals.totalCount})` },
                { id: 'pending', label: `Belum (${totals.pendingCount})` },
                { id: 'fulfilled', label: `Terpenuhi (${totals.fulfilledCount})` },
                { id: 'donation', label: `Donasi (${totals.donationCount})` },
                { id: 'paid', label: `Berbayar (${totals.paidCount})` },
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

          <span className="text-xs text-slate-500">
            Klik kotak centang untuk memberi tanda stabilo hijau (sudah terpenuhi)
          </span>
        </div>

        {showAddCategory && (
          <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateCategory();
              }}
              placeholder="Nama kategori baru (mis. Perlengkapan Dapur)"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#0F2540] focus:outline-none"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCreateCategory}
                className="rounded-lg bg-[#0F2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#193659]"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddCategory(false);
                  setNewCategoryName('');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Editable RAB Document Sheet */}
      <article className="print-sheet rounded-xl border border-slate-200 bg-white p-5 sm:p-8">
        {/* Header mirroring the original PDF */}
        <header className="flex flex-col gap-4 border-b-2 border-[#0F2540] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <input
              type="text"
              value={rab.judul}
              onChange={(e) => updateMeta('judul', e.target.value)}
              aria-label="Judul dokumen RAB"
              className="cell-input -ml-2 text-2xl font-bold tracking-tight text-slate-900"
            />
            <div className="flex items-center gap-2">
              <span className="inline-block h-3 w-5 rounded-xs bg-[#86EFAC] border border-emerald-500/40 shrink-0" />
              <input
                type="text"
                value={rab.keteranganHijau}
                onChange={(e) => updateMeta('keteranganHijau', e.target.value)}
                aria-label="Keterangan warna hijau"
                className="cell-input -ml-1 text-xs font-medium text-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-[64px_1fr] items-center gap-x-3 gap-y-2 sm:w-64 shrink-0">
            <label htmlFor="rab-tanggal" className="text-xs font-medium text-slate-600 sm:text-right">
              Tanggal:
            </label>
            <input
              id="rab-tanggal"
              type="text"
              value={rab.tanggal}
              onChange={(e) => updateMeta('tanggal', e.target.value)}
              placeholder="30 Des 2026"
              className="border-b border-slate-300 bg-transparent px-1 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2540] focus:outline-none"
            />
            <label htmlFor="rab-acara" className="text-xs font-medium text-slate-600 sm:text-right">
              Acara:
            </label>
            <input
              id="rab-acara"
              type="text"
              value={rab.acara}
              onChange={(e) => updateMeta('acara', e.target.value)}
              placeholder="Nama acara"
              className="border-b border-slate-300 bg-transparent px-1 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2540] focus:outline-none"
            />
          </div>
        </header>

        {/* Desktop Table */}
        <div className="mt-5 hidden md:block overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 text-left text-xs font-semibold text-slate-800 border-b border-slate-200">
                <th className="w-12 px-2 py-2.5 text-center">No.</th>
                <th className="w-12 px-2 py-2.5 text-center">✓</th>
                <th className="px-3 py-2.5">Nama</th>
                <th className="w-36 px-3 py-2.5">Satuan</th>
                <th className="w-32 px-3 py-2.5 text-right">Harga</th>
                <th className="w-40 px-3 py-2.5 text-right">Jumlah</th>
                <th className="no-print w-20 px-2 py-2.5 text-center">Donasi</th>
                <th className="no-print w-16 px-2 py-2.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    Tidak ada item RAB yang sesuai dengan filter atau pencarian.
                  </td>
                </tr>
              ) : (
                filteredCategories.map(({ category, items, subtotal }) => (
                  <Fragment key={category.id}>
                    {/* Category Header Row */}
                    <tr className="bg-[#EAF2E3] border-y border-slate-300/70">
                      <td colSpan={5} className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={category.nama}
                            onChange={(e) => updateCategoryName(category.id, e.target.value)}
                            aria-label={`Nama kategori ${category.nama}`}
                            className="cell-input max-w-xs font-semibold text-slate-900"
                          />
                          <span className="text-xs text-slate-600 tabular-nums whitespace-nowrap shrink-0">
                            {category.items.length} item
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(subtotal)}
                      </td>
                      <td colSpan={2} className="no-print px-2 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => addItemToCategory(category.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-white hover:text-[#0F2540] whitespace-nowrap shrink-0"
                            title={`Tambah item ke ${category.nama}`}
                          >
                            <Plus className="h-3 w-3" />
                            Item
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteCategoryTarget(category)}
                            className="rounded-md p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            title={`Hapus kategori ${category.nama}`}
                            aria-label={`Hapus kategori ${category.nama}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-4 text-center text-xs text-slate-500">
                          Belum ada item di kategori ini. Klik &ldquo;+ Item&rdquo; untuk menambahkan.
                        </td>
                      </tr>
                    ) : (
                      items.map((item, idx) => (
                        <tr
                          key={item.id}
                          className={`transition-colors ${
                            item.terpenuhi
                              ? 'rab-fulfilled-row bg-[#DCFCE7]/85 hover:bg-[#DCFCE7]'
                              : 'bg-white hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="px-2 py-1.5 text-center font-mono text-xs text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(category.id, item.id, {
                                  terpenuhi: !item.terpenuhi,
                                })
                              }
                              aria-pressed={item.terpenuhi}
                              aria-label={`Tandai ${item.nama || 'item'} sudah terpenuhi`}
                              title={
                                item.terpenuhi
                                  ? 'Sudah terpenuhi (Stabilo Hijau)'
                                  : 'Tandai sudah terpenuhi'
                              }
                              className={`mx-auto flex h-6 w-6 items-center justify-center rounded border transition-colors ${
                                item.terpenuhi
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : 'border-slate-300 bg-white text-transparent hover:border-emerald-700'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              id={`rab-nama-${item.id}`}
                              type="text"
                              value={item.nama}
                              onChange={(e) =>
                                updateItem(category.id, item.id, { nama: e.target.value })
                              }
                              placeholder="Nama barang..."
                              className="cell-input font-medium text-slate-900"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={item.satuan}
                              onChange={(e) =>
                                updateItem(category.id, item.id, { satuan: e.target.value })
                              }
                              placeholder="1 pcs"
                              className="cell-input text-xs text-slate-800 tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={item.harga === null ? '' : formatNumber(item.harga)}
                              onChange={(e) =>
                                updateItem(category.id, item.id, {
                                  harga: parseNumericInput(e.target.value),
                                })
                              }
                              placeholder="-"
                              className="cell-input text-right font-mono text-xs text-slate-800 tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            {item.donasi ? (
                              <div className="px-2 py-1 text-right text-xs font-semibold text-emerald-900">
                                Donasi
                              </div>
                            ) : (
                              <input
                                type="text"
                                inputMode="numeric"
                                value={formatNumber(item.jumlah)}
                                onChange={(e) =>
                                  updateItem(category.id, item.id, {
                                    jumlah: parseNumericInput(e.target.value) ?? 0,
                                  })
                                }
                                placeholder="0"
                                className="cell-input text-right font-mono text-xs font-semibold text-slate-900 tabular-nums"
                              />
                            )}
                          </td>
                          <td className="no-print px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(category.id, item.id, {
                                  donasi: !item.donasi,
                                  terpenuhi: !item.donasi ? true : item.terpenuhi,
                                })
                              }
                              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                item.donasi
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {item.donasi ? 'Donasi' : 'Beli'}
                            </button>
                          </td>
                          <td className="no-print px-1.5 py-1.5">
                            <div className="flex items-center justify-center gap-0.5">
                              {!item.donasi && item.harga !== null && (
                                <button
                                  type="button"
                                  onClick={() => handleAutoCalc(category.id, item)}
                                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-[#0F2540]"
                                  title="Hitung otomatis (Satuan × Harga)"
                                  aria-label={`Hitung otomatis ${item.nama}`}
                                >
                                  <Calculator className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({ categoryId: category.id, item })
                                }
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                title="Hapus item"
                                aria-label={`Hapus ${item.nama || 'item'}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-[#F6E2A3] border-t-2 border-slate-400">
                <td colSpan={5} className="px-4 py-3 text-right text-sm font-bold text-slate-900">
                  Total:
                </td>
                <td className="px-3 py-3 text-right font-mono text-base font-bold text-slate-900 tabular-nums">
                  {formatRupiah(totals.paidTotal)}
                </td>
                <td colSpan={2} className="no-print" />
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="mt-5 space-y-5 md:hidden">
          {filteredCategories.length === 0 ? (
            <div className="rounded-lg border border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              Tidak ada item RAB yang sesuai dengan filter atau pencarian.
            </div>
          ) : (
            filteredCategories.map(({ category, items, subtotal }) => (
              <section key={category.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-[#EAF2E3] px-3 py-2.5 border border-slate-200">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {category.nama}
                    </div>
                    <div className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                      {formatRupiah(subtotal)} · {category.items.length} item
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => addItemToCategory(category.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Item
                  </button>
                </div>

                <div className="space-y-2">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-lg border border-slate-200 p-3.5 space-y-2.5 ${
                        item.terpenuhi ? 'bg-[#DCFCE7]/80' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(category.id, item.id, {
                              terpenuhi: !item.terpenuhi,
                            })
                          }
                          aria-pressed={item.terpenuhi}
                          aria-label={`Tandai ${item.nama} terpenuhi`}
                          className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                            item.terpenuhi
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-slate-300 bg-white text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="text"
                          value={item.nama}
                          onChange={(e) =>
                            updateItem(category.id, item.id, { nama: e.target.value })
                          }
                          placeholder="Nama item..."
                          className="cell-input text-sm font-semibold text-slate-900 flex-1"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ categoryId: category.id, item })
                          }
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                          aria-label={`Hapus ${item.nama}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="block">
                          <span className="text-[11px] font-medium text-slate-500">Satuan</span>
                          <input
                            type="text"
                            value={item.satuan}
                            onChange={(e) =>
                              updateItem(category.id, item.id, { satuan: e.target.value })
                            }
                            className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-slate-500">Harga</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={item.harga === null ? '' : formatNumber(item.harga)}
                            onChange={(e) =>
                              updateItem(category.id, item.id, {
                                harga: parseNumericInput(e.target.value),
                              })
                            }
                            placeholder="-"
                            className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-slate-500">Jumlah</span>
                          {item.donasi ? (
                            <div className="mt-1 flex h-[30px] items-center justify-end rounded-md border border-emerald-200 bg-emerald-100/70 px-2 text-xs font-semibold text-emerald-900">
                              Donasi
                            </div>
                          ) : (
                            <input
                              type="text"
                              inputMode="numeric"
                              value={formatNumber(item.jumlah)}
                              onChange={(e) =>
                                updateItem(category.id, item.id, {
                                  jumlah: parseNumericInput(e.target.value) ?? 0,
                                })
                              }
                              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums"
                            />
                          )}
                        </label>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(category.id, item.id, {
                              donasi: !item.donasi,
                              terpenuhi: !item.donasi ? true : item.terpenuhi,
                            })
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            item.donasi
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {item.donasi ? 'Status: Donasi' : 'Status: Berbayar'}
                        </button>
                        {!item.donasi && item.harga !== null && (
                          <button
                            type="button"
                            onClick={() => handleAutoCalc(category.id, item)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                          >
                            <Calculator className="h-3.5 w-3.5" />
                            Hitung
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}

          {/* Mobile Grand Total */}
          <div className="flex items-center justify-between rounded-lg bg-[#F6E2A3] border border-slate-300 px-4 py-3">
            <span className="text-sm font-bold text-slate-900">Total Berbayar</span>
            <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {formatRupiah(totals.paidTotal)}
            </span>
          </div>
        </div>
      </article>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Hapus Item RAB?"
        description={`"${deleteTarget?.item.nama || 'Item ini'}" akan dihapus dari anggaran RAB. Total akan otomatis dihitung ulang.`}
        confirmLabel="Hapus"
        destructive
        onConfirm={handleConfirmDeleteItem}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={deleteCategoryTarget !== null}
        title="Hapus Kategori RAB?"
        description={`Kategori "${deleteCategoryTarget?.nama}" beserta ${deleteCategoryTarget?.items.length ?? 0} item di dalamnya akan dihapus.`}
        confirmLabel="Hapus Kategori"
        destructive
        onConfirm={handleConfirmDeleteCategory}
        onCancel={() => setDeleteCategoryTarget(null)}
      />
    </div>
  );
}
