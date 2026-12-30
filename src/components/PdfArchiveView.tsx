import { useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { ORIGINAL_PDFS } from '../data/initialData';

export function PdfArchiveView() {
  const [selectedId, setSelectedId] = useState<string>(ORIGINAL_PDFS[0].id);
  const selected = ORIGINAL_PDFS.find((p) => p.id === selectedId) ?? ORIGINAL_PDFS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Arsip PDF Asli
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Referensi berkas PDF asli yang dilampirkan. Seluruh isinya telah disalin ke lembar kerja interaktif agar mudah diedit.
          </p>
        </div>
      </div>

      {/* Selector tabs + actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
          {ORIGINAL_PDFS.map((pdf) => {
            const active = pdf.id === selected.id;
            return (
              <button
                key={pdf.id}
                type="button"
                onClick={() => setSelectedId(pdf.id)}
                className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {pdf.title}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <a
            href={selected.path}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka Tab Baru
          </a>
          <a
            href={selected.path}
            download={selected.filename}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#193659] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh PDF
          </a>
        </div>
      </div>

      {/* PDF embed viewer */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="h-4 w-4 text-slate-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 truncate">
                {selected.title}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {selected.subtitle} · {selected.pages}
              </div>
            </div>
          </div>
        </div>
        <div className="relative h-[72vh] min-h-[520px] w-full bg-slate-100">
          <object
            key={selected.path}
            data={selected.path}
            type="application/pdf"
            className="h-full w-full"
            aria-label={selected.title}
          >
            <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
              <FileText className="h-10 w-10 text-slate-400" />
              <div className="max-w-sm space-y-1">
                <p className="text-sm font-medium text-slate-900">
                  Pratinjau PDF tidak tersedia di browser ini
                </p>
                <p className="text-xs text-slate-500">
                  Gunakan tombol di bawah untuk mengunduh atau membuka berkas PDF secara langsung.
                </p>
              </div>
              <a
                href={selected.path}
                download={selected.filename}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2540] px-4 py-2 text-xs font-medium text-white hover:bg-[#193659]"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh {selected.title}
              </a>
            </div>
          </object>
        </div>
      </div>
    </div>
  );
}
