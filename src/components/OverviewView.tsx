import { ArrowRight, Check, FileText } from 'lucide-react';
import type { LoanDocument, RabDocument, ViewId } from '../types';
import { formatRupiah } from '../utils/format';

interface OverviewViewProps {
  loan: LoanDocument;
  rab: RabDocument;
  onNavigate: (view: ViewId) => void;
  onToggleRabFulfilled: (categoryId: string, itemId: string) => void;
  onToggleLoanReceived: (itemId: string) => void;
}

export function OverviewView({
  loan,
  rab,
  onNavigate,
  onToggleRabFulfilled,
  onToggleLoanReceived,
}: OverviewViewProps) {
  const totalLoan = loan.items.length;
  const receivedLoan = loan.items.filter((i) => i.diterima).length;
  const returnedLoan = loan.items.filter((i) => i.dikembalikan).length;

  const allRabItems = rab.categories.flatMap((cat) =>
    cat.items.map((item) => ({ ...item, categoryId: cat.id, categoryName: cat.nama }))
  );
  const totalRabCount = allRabItems.length;
  const fulfilledRabCount = allRabItems.filter((i) => i.terpenuhi).length;
  const donationRabCount = allRabItems.filter((i) => i.donasi).length;
  const paidRabTotal = allRabItems.reduce(
    (sum, item) => sum + (item.donasi ? 0 : item.jumlah),
    0
  );
  const paidRabFulfilled = allRabItems.reduce(
    (sum, item) => sum + (!item.donasi && item.terpenuhi ? item.jumlah : 0),
    0
  );
  const paidRabRemaining = Math.max(0, paidRabTotal - paidRabFulfilled);

  const categoryStats = rab.categories.map((cat) => {
    const subtotal = cat.items.reduce((s, it) => s + (it.donasi ? 0 : it.jumlah), 0);
    const terpenuhiCount = cat.items.filter((it) => it.terpenuhi).length;
    const pctBudget = paidRabTotal > 0 ? Math.round((subtotal / paidRabTotal) * 100) : 0;
    return {
      id: cat.id,
      nama: cat.nama,
      count: cat.items.length,
      terpenuhiCount,
      subtotal,
      pctBudget,
    };
  });

  const pendingRabItems = allRabItems.filter((i) => !i.terpenuhi).slice(0, 6);
  const pendingLoanItems = loan.items.filter((i) => !i.diterima).slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Intro heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl text-balance">
            Ringkasan Logistik &amp; Anggaran
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Kelola peminjaman peralatan dan realisasi RAB Divisi Konsumsi dalam satu ruang kerja yang dapat langsung diedit.
            {loan.acara || rab.acara ? ` · Acara: ${loan.acara || rab.acara}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0">
          <span>{totalLoan} barang pinjaman</span>
          <span aria-hidden="true">·</span>
          <span>{totalRabCount} item RAB</span>
        </div>
      </div>

      {/* 4-column flat summary strip (hairline separated, no nested card soup) */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5 sm:border-b sm:border-slate-200 sm:odd:border-r lg:border-b-0 lg:odd:border-r-0">
          <div className="text-xs font-medium text-slate-500">Total RAB Berbayar</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#0F2540] tabular-nums">
            {formatRupiah(paidRabTotal)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {donationRabCount} item donasi · {totalRabCount - donationRabCount} berbayar
          </div>
        </div>

        <div className="p-5 sm:border-b sm:border-slate-200 lg:border-b-0">
          <div className="text-xs font-medium text-slate-500">Sisa Anggaran Belum Terpenuhi</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatRupiah(paidRabRemaining)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Sudah terpenuhi: {formatRupiah(paidRabFulfilled)}
          </div>
        </div>

        <div className="p-5 sm:odd:border-r lg:odd:border-r-0">
          <div className="text-xs font-medium text-slate-500">Keterpenuhan Item RAB</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums">
            {fulfilledRabCount}/{totalRabCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {totalRabCount > 0 ? Math.round((fulfilledRabCount / totalRabCount) * 100) : 0}% ditandai stabilo hijau
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Status Barang Dipinjam</div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {receivedLoan}/{totalLoan}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Diterima: {receivedLoan} · Dikembalikan: {returnedLoan}
          </div>
        </div>
      </div>

      {/* Category breakdown + Quick Document Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Distribusi Anggaran per Kategori
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Ringkasan nilai rupiah berbayar dan progres item terpenuhi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('rab')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2540] hover:underline whitespace-nowrap shrink-0"
            >
              Buka RAB
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5 space-y-5 flex-1">
            {categoryStats.map((cat) => (
              <div key={cat.id}>
                <div className="flex items-baseline justify-between gap-4">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {cat.nama}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums shrink-0">
                      {cat.terpenuhiCount}/{cat.count} terpenuhi
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 shrink-0">
                    <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                      {formatRupiah(cat.subtotal)}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums w-9 text-right">
                      {cat.pctBudget}%
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#0F2540] transition-all duration-300"
                    style={{ width: `${Math.max(cat.pctBudget, cat.subtotal > 0 ? 2 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Berkas Aktif &amp; Arsip</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pilih lembar kerja yang ingin langsung diedit atau bandingkan dengan PDF asli.
            </p>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            <button
              type="button"
              onClick={() => onNavigate('loan')}
              className="group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:text-[#0F2540]"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 group-hover:text-[#0F2540]">
                  Daftar Barang yang Dipinjam
                </div>
                <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {totalLoan} jenis barang · {receivedLoan} diterima · {returnedLoan} kembali
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0F2540] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('rab')}
              className="group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:text-[#0F2540]"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 group-hover:text-[#0F2540]">
                  RAB Pegangan Divisi Konsumsi
                </div>
                <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {rab.categories.length} kategori · Total {formatRupiah(paidRabTotal)}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0F2540] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('archive')}
              className="group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:text-[#0F2540]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 group-hover:text-[#0F2540]">
                  <FileText className="h-4 w-4 text-slate-400" />
                  Arsip PDF Asli
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  2 berkas PDF terlampir untuk referensi &amp; unduhan
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0F2540] shrink-0" />
            </button>
          </div>
        </section>
      </div>

      {/* Quick Action Checklists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">
              Item RAB Belum Terpenuhi
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('rab')}
              className="text-xs font-medium text-[#0F2540] hover:underline whitespace-nowrap shrink-0"
            >
              Lihat semua ({allRabItems.length - fulfilledRabCount})
            </button>
          </div>
          {pendingRabItems.length === 0 ? (
            <div className="px-6 py-8 text-center text-sm text-slate-500">
              Seluruh item RAB sudah ditandai terpenuhi.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingRabItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-6 py-3 hover:bg-slate-50/70 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onToggleRabFulfilled(item.categoryId, item.id)}
                    className="flex items-center gap-3 min-w-0 text-left flex-1"
                    title="Tandai sudah terpenuhi"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-transparent transition-colors hover:border-emerald-600">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900 truncate">
                        {item.nama}
                      </span>
                      <span className="block text-xs text-slate-500 truncate">
                        {item.categoryName} · {item.satuan}
                      </span>
                    </span>
                  </button>
                  <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                    {item.donasi ? 'Donasi' : formatRupiah(item.jumlah)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">
              Barang Pinjaman Belum Diterima
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('loan')}
              className="text-xs font-medium text-[#0F2540] hover:underline whitespace-nowrap shrink-0"
            >
              Lihat semua ({totalLoan - receivedLoan})
            </button>
          </div>
          {pendingLoanItems.length === 0 ? (
            <div className="px-6 py-8 text-center text-sm text-slate-500">
              Seluruh barang pinjaman sudah diterima.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingLoanItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-6 py-3 hover:bg-slate-50/70 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onToggleLoanReceived(item.id)}
                    className="flex items-center gap-3 min-w-0 text-left flex-1"
                    title="Tandai sudah diterima"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-transparent transition-colors hover:border-[#0F2540]">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900 truncate">
                        {item.nama}
                      </span>
                      <span className="block text-xs text-slate-500 truncate">
                        {item.pemilik ? `Pemilik: ${item.pemilik}` : 'Pemilik belum diisi'}
                      </span>
                    </span>
                  </button>
                  <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
                    {item.jumlah}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
