import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  ClipboardList,
  Cloud,
  CloudUpload,
  Download,
  FileText,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Printer,
  RotateCcw,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { ConfirmModal } from './components/ConfirmModal';
import { LoanSheetView } from './components/LoanSheetView';
import { OverviewView } from './components/OverviewView';
import { PdfArchiveView } from './components/PdfArchiveView';
import { RabSheetView } from './components/RabSheetView';
import { createInitialWorkspaceData } from './data/initialData';
import { auth, googleProvider } from './firebase';
import {
  createLoanItemCloud,
  createRabCategoryCloud,
  createRabItemCloud,
  deleteLoanItemCloud,
  deleteRabCategoryCloud,
  deleteRabItemCloud,
  loadCloudWorkspace,
  replaceCloudWorkspace,
  saveLoanMetaCloud,
  saveRabMetaCloud,
  updateLoanItemCloud,
  updateRabCategoryCloud,
  updateRabItemCloud,
} from './services/firestoreSync';
import type { LoanDocument, RabDocument, ViewId, WorkspaceData } from './types';
import { exportWorkspaceJson, formatShortTimestamp } from './utils/format';

const STORAGE_KEY = 'divisi-konsumsi-workspace-v1';

function loadWorkspace(): WorkspaceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialWorkspaceData();
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    if (
      parsed &&
      parsed.loan &&
      Array.isArray(parsed.loan.items) &&
      parsed.rab &&
      Array.isArray(parsed.rab.categories)
    ) {
      return parsed as WorkspaceData;
    }
  } catch {
    // Fallback cleanly if storage is corrupted or unavailable
  }
  return createInitialWorkspaceData();
}

function loanMetaKey(loan: LoanDocument): string {
  return JSON.stringify([
    loan.judul,
    loan.subjudul,
    loan.tanggal,
    loan.acara,
    loan.catatan,
    loan.pjLabel,
    loan.pjNama,
    loan.koordinatorLabel,
    loan.koordinatorNama,
  ]);
}

function rabMetaKey(rab: RabDocument): string {
  return JSON.stringify([rab.judul, rab.keteranganHijau, rab.tanggal, rab.acara]);
}

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'loan', label: 'Barang Dipinjam', icon: ClipboardList },
  { id: 'rab', label: 'RAB Konsumsi', icon: Wallet },
  { id: 'archive', label: 'Arsip PDF Asli', icon: FileText },
];

const VIEW_LABELS: Record<ViewId, string> = {
  overview: 'Ringkasan',
  loan: 'Barang Dipinjam',
  rab: 'RAB Konsumsi',
  archive: 'Arsip PDF Asli',
};

type CloudStatus = 'signed-out' | 'loading' | 'needs-seed' | 'synced' | 'saving' | 'error';

export default function App() {
  const [data, setData] = useState<WorkspaceData>(() => loadWorkspace());
  const [activeView, setActiveView] = useState<ViewId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [loanAddTrigger, setLoanAddTrigger] = useState(0);
  const [rabAddTrigger, setRabAddTrigger] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Firebase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>('signed-out');
  const [authBusy, setAuthBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const syncedSnapshotRef = useRef<WorkspaceData | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const skipNextDiffRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  // Persist local backup cache whenever data changes
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [data]);

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        syncedSnapshotRef.current = null;
        setCloudStatus('signed-out');
        return;
      }

      setCloudStatus('loading');
      try {
        const cloudData = await loadCloudWorkspace(nextUser.uid);
        if (cloudData) {
          skipNextDiffRef.current = true;
          syncedSnapshotRef.current = cloudData;
          setData(cloudData);
          setCloudStatus('synced');
        } else {
          syncedSnapshotRef.current = null;
          setCloudStatus('needs-seed');
        }
      } catch (err) {
        console.error('Gagal memuat data cloud:', err);
        setCloudStatus('error');
        showToast('Gagal memuat data dari cloud');
      }
    });

    return () => unsubscribe();
  }, [showToast]);

  // Debounced targeted diff sync to Firestore (>= 1.2s) for quota efficiency
  const isCloudWorkspaceReady = cloudStatus === 'synced' || cloudStatus === 'saving';
  useEffect(() => {
    if (!authReady || !user || !isCloudWorkspaceReady) return;
    if (skipNextDiffRef.current) {
      skipNextDiffRef.current = false;
      return;
    }
    const prev = syncedSnapshotRef.current;
    if (!prev) return;

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }

    const latestData = data;
    const uid = user.uid;

    syncTimerRef.current = window.setTimeout(async () => {
      const promises: Promise<void>[] = [];

      // 1. Metadata diffs
      if (loanMetaKey(prev.loan) !== loanMetaKey(latestData.loan)) {
        promises.push(saveLoanMetaCloud(uid, latestData.loan));
      }
      if (rabMetaKey(prev.rab) !== rabMetaKey(latestData.rab)) {
        promises.push(saveRabMetaCloud(uid, latestData.rab));
      }

      // 2. Loan items diff
      const prevLoanMap = new Map(prev.loan.items.map((it, idx) => [it.id, { item: it, order: idx }]));
      const nextLoanMap = new Map(latestData.loan.items.map((it, idx) => [it.id, { item: it, order: idx }]));

      for (const [id, entry] of nextLoanMap) {
        const old = prevLoanMap.get(id);
        if (!old) {
          promises.push(createLoanItemCloud(uid, entry.item, entry.order));
        } else if (
          old.order !== entry.order ||
          JSON.stringify(old.item) !== JSON.stringify(entry.item)
        ) {
          promises.push(updateLoanItemCloud(uid, entry.item, entry.order));
        }
      }
      for (const id of prevLoanMap.keys()) {
        if (!nextLoanMap.has(id)) {
          promises.push(deleteLoanItemCloud(uid, id));
        }
      }

      // 3. RAB categories diff
      const prevCatMap = new Map(
        prev.rab.categories.map((cat, idx) => [cat.id, { cat, order: idx }])
      );
      const nextCatMap = new Map(
        latestData.rab.categories.map((cat, idx) => [cat.id, { cat, order: idx }])
      );
      const deletedCatIds = new Set<string>();

      const catCreatePromises: Promise<void>[] = [];
      for (const [catId, entry] of nextCatMap) {
        const old = prevCatMap.get(catId);
        if (!old) {
          catCreatePromises.push(createRabCategoryCloud(uid, entry.cat, entry.order));
        } else if (old.order !== entry.order || old.cat.nama !== entry.cat.nama) {
          promises.push(updateRabCategoryCloud(uid, catId, entry.cat.nama, entry.order));
        }
      }

      // Ensure newly created categories exist before creating their items
      if (catCreatePromises.length > 0) {
        setCloudStatus('saving');
        try {
          await Promise.all(catCreatePromises);
        } catch (err) {
          console.error('Gagal menyimpan kategori ke cloud:', err);
          setCloudStatus('error');
          showToast('Gagal menyimpan perubahan ke cloud');
          return;
        }
      }

      // 4. RAB items diff
      const prevRabMap = new Map<string, { categoryId: string; item: WorkspaceData['rab']['categories'][number]['items'][number]; order: number }>();
      for (const cat of prev.rab.categories) {
        cat.items.forEach((item, order) => {
          prevRabMap.set(item.id, { categoryId: cat.id, item, order });
        });
      }
      const nextRabMap = new Map<string, { categoryId: string; item: WorkspaceData['rab']['categories'][number]['items'][number]; order: number }>();
      for (const cat of latestData.rab.categories) {
        cat.items.forEach((item, order) => {
          nextRabMap.set(item.id, { categoryId: cat.id, item, order });
        });
      }

      for (const [id, entry] of nextRabMap) {
        const old = prevRabMap.get(id);
        if (!old) {
          promises.push(createRabItemCloud(uid, entry.categoryId, entry.item, entry.order));
        } else if (
          old.order !== entry.order ||
          JSON.stringify(old.item) !== JSON.stringify(entry.item)
        ) {
          promises.push(updateRabItemCloud(uid, entry.item, entry.order));
        }
      }

      for (const [catId, entry] of prevCatMap) {
        if (!nextCatMap.has(catId)) {
          deletedCatIds.add(catId);
          const itemIds = entry.cat.items.map((it) => it.id);
          promises.push(deleteRabCategoryCloud(uid, catId, itemIds));
        }
      }

      for (const [id, old] of prevRabMap) {
        if (!nextRabMap.has(id) && !deletedCatIds.has(old.categoryId)) {
          promises.push(deleteRabItemCloud(uid, id));
        }
      }

      if (promises.length === 0) {
        return;
      }

      setCloudStatus('saving');
      try {
        await Promise.all(promises);
        syncedSnapshotRef.current = latestData;
        setCloudStatus('synced');
      } catch (err) {
        console.error('Gagal menyinkronkan perubahan:', err);
        setCloudStatus('error');
        showToast('Gagal menyinkronkan perubahan ke cloud');
      }
    }, 1200);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [data, authReady, user, isCloudWorkspaceReady, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Berhasil masuk dengan akun Google');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        showToast('Gagal masuk dengan Google. Coba lagi.');
        console.error('Auth error:', err);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      showToast('Berhasil keluar dari akun Google');
    } catch (err) {
      console.error('Sign out error:', err);
      showToast('Gagal keluar dari akun');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSeedToCloud = async () => {
    if (!user) return;
    setCloudStatus('saving');
    try {
      await replaceCloudWorkspace(user.uid, data);
      syncedSnapshotRef.current = data;
      setCloudStatus('synced');
      showToast('Seluruh data berhasil disimpan ke Firebase Cloud');
    } catch (err) {
      console.error('Seed cloud error:', err);
      setCloudStatus('error');
      showToast('Gagal mengunggah data ke cloud');
    }
  };

  const handleLoanChange = (nextLoan: LoanDocument) => {
    setData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      loan: nextLoan,
    }));
  };

  const handleRabChange = (nextRab: RabDocument) => {
    setData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      rab: nextRab,
    }));
  };

  const handleToggleRabFulfilled = (categoryId: string, itemId: string) => {
    setData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      rab: {
        ...prev.rab,
        categories: prev.rab.categories.map((cat) =>
          cat.id === categoryId
            ? {
                ...cat,
                items: cat.items.map((item) =>
                  item.id === itemId
                    ? { ...item, terpenuhi: !item.terpenuhi }
                    : item
                ),
              }
            : cat
        ),
      },
    }));
    showToast('Status item RAB diperbarui');
  };

  const handleToggleLoanReceived = (itemId: string) => {
    setData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      loan: {
        ...prev.loan,
        items: prev.loan.items.map((item) =>
          item.id === itemId ? { ...item, diterima: !item.diterima } : item
        ),
      },
    }));
    showToast('Status barang pinjaman diperbarui');
  };

  const handleNavigate = (view: ViewId) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImportJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<WorkspaceData>;
        if (
          !parsed ||
          !parsed.loan ||
          !Array.isArray(parsed.loan.items) ||
          !parsed.rab ||
          !Array.isArray(parsed.rab.categories)
        ) {
          showToast('Format berkas cadangan tidak valid');
          return;
        }
        const restored: WorkspaceData = {
          version: 1,
          updatedAt: new Date().toISOString(),
          loan: parsed.loan,
          rab: parsed.rab,
        };
        if (user && cloudStatus === 'synced') {
          setCloudStatus('saving');
          await replaceCloudWorkspace(user.uid, restored);
          skipNextDiffRef.current = true;
          syncedSnapshotRef.current = restored;
          setCloudStatus('synced');
        }
        setData(restored);
        showToast('Data berhasil dipulihkan dari cadangan');
      } catch (err) {
        console.error('Import error:', err);
        if (user) setCloudStatus('error');
        showToast('Gagal memulihkan berkas JSON');
      }
    };
    reader.readAsText(file);
  };

  const handleReset = async () => {
    const fresh = createInitialWorkspaceData();
    setResetOpen(false);
    if (user && cloudStatus === 'synced') {
      setCloudStatus('saving');
      try {
        await replaceCloudWorkspace(user.uid, fresh);
        skipNextDiffRef.current = true;
        syncedSnapshotRef.current = fresh;
        setCloudStatus('synced');
      } catch (err) {
        console.error('Reset cloud error:', err);
        setCloudStatus('error');
        showToast('Gagal mereset data di cloud');
        return;
      }
    }
    setData(fresh);
    showToast('Data dikembalikan sesuai isi PDF asli');
  };

  const handlePrint = () => {
    if (activeView === 'overview' || activeView === 'archive') {
      setActiveView('rab');
      setTimeout(() => window.print(), 150);
      return;
    }
    window.print();
  };

  const totalLoan = data.loan.items.length;
  const receivedLoan = data.loan.items.filter((i) => i.diterima).length;
  const totalRab = data.rab.categories.reduce((s, c) => s + c.items.length, 0);
  const fulfilledRab = data.rab.categories.reduce(
    (s, c) => s + c.items.filter((i) => i.terpenuhi).length,
    0
  );

  const cloudStatusText =
    cloudStatus === 'synced'
      ? 'Cloud tersinkron'
      : cloudStatus === 'saving'
        ? 'Menyimpan ke cloud...'
        : cloudStatus === 'loading'
          ? 'Memuat data cloud...'
          : cloudStatus === 'needs-seed'
            ? 'Belum diunggah ke cloud'
            : cloudStatus === 'error'
              ? 'Sinkronisasi tertunda'
              : `Lokal · ${formatShortTimestamp(data.updatedAt)}`;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="text-base font-bold tracking-tight text-[#0F2540] whitespace-nowrap shrink-0"
          >
            Divisi Konsumsi
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="space-y-1 p-3" aria-label="Menu utama">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            const meta =
              id === 'loan'
                ? `${receivedLoan}/${totalLoan}`
                : id === 'rab'
                  ? `${fulfilledRab}/${totalRab}`
                  : null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F2540] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                  <span className="truncate">{label}</span>
                </span>
                {meta && (
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 ${
                      active ? 'text-white/80' : 'text-slate-500'
                    }`}
                  >
                    {meta}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Account + Backup Footer */}
      <div className="border-t border-slate-200 p-3 space-y-3">
        {/* Firebase Account Block */}
        <div className="space-y-2 px-1">
          <div className="px-2 text-[11px] font-medium text-slate-400">
            Sinkronisasi Cloud
          </div>
          {!authReady ? (
            <div className="px-2 py-1 text-xs text-slate-500">Memeriksa sesi...</div>
          ) : user ? (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {user.displayName || 'Akun Google'}
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {user.email}
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                <Cloud className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">{cloudStatusText}</span>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignIn}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5 text-[#0F2540]" />
              Masuk dengan Google
            </button>
          )}
        </div>

        <div className="border-t border-slate-100 pt-2 space-y-1">
          <div className="px-3 pb-0.5 text-[11px] font-medium text-slate-400">
            Cadangan &amp; Reset
          </div>
          <button
            type="button"
            onClick={() => {
              exportWorkspaceJson(data);
              showToast('Cadangan JSON berhasil diunduh');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Cadangkan Data (JSON)
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" />
            Pulihkan Data (JSON)
          </button>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset ke PDF Asli
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJson}
            className="hidden"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[82vw] border-r border-slate-200 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Layout */}
      <div className="lg:pl-64 print:pl-0">
        {/* Top Bar Contract */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden text-slate-500 sm:inline whitespace-nowrap shrink-0">
                Divisi Konsumsi
              </span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {VIEW_LABELS[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden text-xs text-slate-500 xl:inline whitespace-nowrap">
              {cloudStatusText}
            </span>

            {(activeView === 'loan' || activeView === 'rab') && (
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Cetak / PDF</span>
              </button>
            )}

            {activeView === 'loan' ? (
              <button
                type="button"
                onClick={() => setLoanAddTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#193659] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tambah Barang</span>
                <span className="sm:hidden">Tambah</span>
              </button>
            ) : activeView === 'rab' ? (
              <button
                type="button"
                onClick={() => setRabAddTrigger((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#193659] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tambah Item</span>
                <span className="sm:hidden">Tambah</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('rab')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2540] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#193659] whitespace-nowrap shrink-0"
              >
                Edit RAB
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
          {/* First-time cloud upload prompt when signed in with no cloud workspace yet */}
          {user && cloudStatus === 'needs-seed' && (
            <div className="no-print mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5 min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  Simpan data Anda ke Firebase Cloud
                </div>
                <p className="text-xs text-slate-600">
                  Akun Anda belum memiliki data di cloud. Unggah {totalLoan} barang pinjaman dan {totalRab} item RAB saat ini agar tersinkron di semua perangkat.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedToCloud}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2540] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#193659] whitespace-nowrap shrink-0"
              >
                <CloudUpload className="h-4 w-4" />
                Unggah ke Cloud
              </button>
            </div>
          )}

          {activeView === 'overview' && (
            <OverviewView
              loan={data.loan}
              rab={data.rab}
              onNavigate={handleNavigate}
              onToggleRabFulfilled={handleToggleRabFulfilled}
              onToggleLoanReceived={handleToggleLoanReceived}
            />
          )}

          {activeView === 'loan' && (
            <LoanSheetView
              loan={data.loan}
              onChange={handleLoanChange}
              addTrigger={loanAddTrigger}
              onNotify={showToast}
            />
          )}

          {activeView === 'rab' && (
            <RabSheetView
              rab={data.rab}
              onChange={handleRabChange}
              addTrigger={rabAddTrigger}
              onNotify={showToast}
            />
          )}

          {activeView === 'archive' && <PdfArchiveView />}
        </main>
      </div>

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          className="no-print fixed bottom-5 right-5 z-50 rounded-lg bg-[#0F2540] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
          role="status"
          aria-live="polite"
        >
          {toast}
        </div>
      )}

      <ConfirmModal
        open={resetOpen}
        title="Reset ke Data PDF Asli?"
        description="Seluruh perubahan akan diganti kembali ke isi awal dari dua berkas PDF asli (21 barang pinjaman dan 70 item RAB). Jika sedang masuk ke akun cloud, data di cloud juga akan diperbarui."
        confirmLabel="Reset Data"
        destructive
        onConfirm={handleReset}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
