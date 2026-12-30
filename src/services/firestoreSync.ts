import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  LoanDocument,
  LoanItem,
  RabCategory,
  RabDocument,
  RabItem,
  WorkspaceData,
} from '../types';

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_BATCH_OPS = 400;

function safeStr(val: string | undefined, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function safeInt(val: number | null | undefined, min = 0, max = 1_000_000_000): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 0;
  return Math.min(max, Math.max(min, n));
}

function safeId(val: string, fallbackPrefix: string): string {
  const trimmed = String(val ?? '').slice(0, 128);
  if (trimmed && ID_REGEX.test(trimmed)) return trimmed;
  return `${fallbackPrefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildLoanMeta(loan: LoanDocument) {
  return {
    judul: safeStr(loan.judul, 150),
    subjudul: safeStr(loan.subjudul, 200),
    tanggal: safeStr(loan.tanggal, 60),
    acara: safeStr(loan.acara, 150),
    catatan: safeStr(loan.catatan, 1000),
    pjLabel: safeStr(loan.pjLabel, 120),
    pjNama: safeStr(loan.pjNama, 120),
    koordinatorLabel: safeStr(loan.koordinatorLabel, 120),
    koordinatorNama: safeStr(loan.koordinatorNama, 120),
  };
}

function buildRabMeta(rab: RabDocument) {
  return {
    judul: safeStr(rab.judul, 150),
    keteranganHijau: safeStr(rab.keteranganHijau, 200),
    tanggal: safeStr(rab.tanggal, 60),
    acara: safeStr(rab.acara, 150),
  };
}

export async function loadCloudWorkspace(uid: string): Promise<WorkspaceData | null> {
  const workspacePath = `workspaces/${uid}`;
  let workspaceSnap;
  try {
    workspaceSnap = await getDoc(doc(db, 'workspaces', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }

  if (!workspaceSnap.exists()) {
    return null;
  }

  const wsData = workspaceSnap.data();

  const loanPath = `workspaces/${uid}/loanItems`;
  const catPath = `workspaces/${uid}/rabCategories`;
  const rabPath = `workspaces/${uid}/rabItems`;

  let loanSnap;
  let catSnap;
  let rabSnap;

  try {
    loanSnap = await getDocs(
      query(collection(db, loanPath), where('ownerId', '==', uid), limit(500))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, loanPath);
  }

  try {
    catSnap = await getDocs(
      query(collection(db, catPath), where('ownerId', '==', uid), limit(100))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, catPath);
  }

  try {
    rabSnap = await getDocs(
      query(collection(db, rabPath), where('ownerId', '==', uid), limit(500))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, rabPath);
  }

  const loanItems: LoanItem[] = loanSnap.docs
    .map((d) => ({
      id: d.id,
      order: Number(d.data().order ?? 0),
      nama: String(d.data().nama ?? ''),
      jumlah: String(d.data().jumlah ?? ''),
      pemilik: String(d.data().pemilik ?? ''),
      diterima: Boolean(d.data().diterima),
      diterimaCatatan: String(d.data().diterimaCatatan ?? ''),
      dikembalikan: Boolean(d.data().dikembalikan),
      dikembalikanCatatan: String(d.data().dikembalikanCatatan ?? ''),
    }))
    .sort((a, b) => a.order - b.order)
    .map(({ order: _order, ...rest }) => rest);

  const itemsByCat = new Map<string, (RabItem & { order: number })[]>();
  for (const d of rabSnap.docs) {
    const raw = d.data();
    const catId = String(raw.categoryId ?? '');
    const list = itemsByCat.get(catId) ?? [];
    list.push({
      id: d.id,
      order: Number(raw.order ?? 0),
      nama: String(raw.nama ?? ''),
      satuan: String(raw.satuan ?? ''),
      harga: raw.harga === null || raw.harga === undefined ? null : Number(raw.harga),
      jumlah: Number(raw.jumlah ?? 0),
      donasi: Boolean(raw.donasi),
      terpenuhi: Boolean(raw.terpenuhi),
      catatan: String(raw.catatan ?? ''),
    });
    itemsByCat.set(catId, list);
  }

  const categories: RabCategory[] = catSnap.docs
    .map((d) => ({
      id: d.id,
      order: Number(d.data().order ?? 0),
      nama: String(d.data().nama ?? 'Kategori'),
    }))
    .sort((a, b) => a.order - b.order)
    .map((cat) => ({
      id: cat.id,
      nama: cat.nama,
      items: (itemsByCat.get(cat.id) ?? [])
        .sort((a, b) => a.order - b.order)
        .map(({ order: _order, ...rest }) => rest),
    }));

  const loanMeta = (wsData.loanMeta ?? {}) as Partial<LoanDocument>;
  const rabMeta = (wsData.rabMeta ?? {}) as Partial<RabDocument>;
  const updatedAtRaw = wsData.updatedAt;
  const updatedAt =
    updatedAtRaw && typeof updatedAtRaw.toDate === 'function'
      ? updatedAtRaw.toDate().toISOString()
      : new Date().toISOString();

  return {
    version: 1,
    updatedAt,
    loan: {
      judul: String(loanMeta.judul ?? 'Daftar Barang yang Dipinjam'),
      subjudul: String(loanMeta.subjudul ?? 'Divisi Konsumsi — Inventaris & Logistik Peminjaman'),
      tanggal: String(loanMeta.tanggal ?? ''),
      acara: String(loanMeta.acara ?? ''),
      catatan: String(loanMeta.catatan ?? ''),
      pjLabel: String(loanMeta.pjLabel ?? 'Penanggung Jawab Div. Konsumsi,'),
      pjNama: String(loanMeta.pjNama ?? ''),
      koordinatorLabel: String(loanMeta.koordinatorLabel ?? 'Koordinator / Mengetahui,'),
      koordinatorNama: String(loanMeta.koordinatorNama ?? ''),
      items: loanItems,
    },
    rab: {
      judul: String(rabMeta.judul ?? 'RAB Pegangan Divisi Konsumsi'),
      keteranganHijau: String(rabMeta.keteranganHijau ?? 'Stabilo Hijau: sudah terpenuhi'),
      tanggal: String(rabMeta.tanggal ?? ''),
      acara: String(rabMeta.acara ?? ''),
      categories,
    },
  };
}

export async function replaceCloudWorkspace(
  uid: string,
  data: WorkspaceData
): Promise<void> {
  const wsRef = doc(db, 'workspaces', uid);
  const existingWs = await getDoc(wsRef).catch((error) =>
    handleFirestoreError(error, OperationType.GET, `workspaces/${uid}`)
  );

  // If replacing an existing cloud workspace, delete old subcollection docs first
  if (existingWs.exists()) {
    const oldPaths = [
      `workspaces/${uid}/loanItems`,
      `workspaces/${uid}/rabItems`,
      `workspaces/${uid}/rabCategories`,
    ];
    for (const colPath of oldPaths) {
      const snap = await getDocs(
        query(collection(db, colPath), where('ownerId', '==', uid), limit(500))
      ).catch((error) => handleFirestoreError(error, OperationType.LIST, colPath));
      if (snap.docs.length > 0) {
        for (let i = 0; i < snap.docs.length; i += MAX_BATCH_OPS) {
          const delBatch = writeBatch(db);
          for (const d of snap.docs.slice(i, i + MAX_BATCH_OPS)) {
            delBatch.delete(d.ref);
          }
          await delBatch
            .commit()
            .catch((error) => handleFirestoreError(error, OperationType.DELETE, colPath));
        }
      }
    }
  }

  // First commit workspace + categories + loan items + rab items atomically (chunked if > 400 ops)
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  if (existingWs.exists()) {
    ops.push((b) =>
      b.update(wsRef, {
        title: 'Divisi Konsumsi',
        loanMeta: buildLoanMeta(data.loan),
        rabMeta: buildRabMeta(data.rab),
        updatedAt: serverTimestamp(),
      })
    );
  } else {
    ops.push((b) =>
      b.set(wsRef, {
        ownerId: uid,
        title: 'Divisi Konsumsi',
        loanMeta: buildLoanMeta(data.loan),
        rabMeta: buildRabMeta(data.rab),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  data.loan.items.forEach((item, idx) => {
    const itemId = safeId(item.id, 'loan');
    const ref = doc(db, 'workspaces', uid, 'loanItems', itemId);
    ops.push((b) =>
      b.set(ref, {
        ownerId: uid,
        workspaceId: uid,
        order: safeInt(idx, 0, 10000),
        nama: safeStr(item.nama, 150),
        jumlah: safeStr(item.jumlah, 60),
        pemilik: safeStr(item.pemilik, 120),
        diterima: Boolean(item.diterima),
        diterimaCatatan: safeStr(item.diterimaCatatan, 150),
        dikembalikan: Boolean(item.dikembalikan),
        dikembalikanCatatan: safeStr(item.dikembalikanCatatan, 150),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  data.rab.categories.forEach((cat, catIdx) => {
    const catId = safeId(cat.id, 'cat');
    const catRef = doc(db, 'workspaces', uid, 'rabCategories', catId);
    ops.push((b) =>
      b.set(catRef, {
        ownerId: uid,
        workspaceId: uid,
        order: safeInt(catIdx, 0, 1000),
        nama: safeStr(cat.nama.trim() || 'Kategori', 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  data.rab.categories.forEach((cat) => {
    const catId = safeId(cat.id, 'cat');
    cat.items.forEach((item, itemIdx) => {
      const itemId = safeId(item.id, 'rab');
      const itemRef = doc(db, 'workspaces', uid, 'rabItems', itemId);
      ops.push((b) =>
        b.set(itemRef, {
          ownerId: uid,
          workspaceId: uid,
          categoryId: catId,
          order: safeInt(itemIdx, 0, 10000),
          nama: safeStr(item.nama, 150),
          satuan: safeStr(item.satuan, 80),
          harga: item.harga === null ? null : safeInt(item.harga),
          jumlah: safeInt(item.jumlah),
          donasi: Boolean(item.donasi),
          terpenuhi: Boolean(item.terpenuhi),
          catatan: safeStr(item.catatan, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
  });

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const batch = writeBatch(db);
    for (const apply of ops.slice(i, i + MAX_BATCH_OPS)) {
      apply(batch);
    }
    await batch
      .commit()
      .catch((error) => handleFirestoreError(error, OperationType.WRITE, `workspaces/${uid}`));
  }
}

export async function saveLoanMetaCloud(uid: string, loan: LoanDocument): Promise<void> {
  const path = `workspaces/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid), {
      loanMeta: buildLoanMeta(loan),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveRabMetaCloud(uid: string, rab: RabDocument): Promise<void> {
  const path = `workspaces/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid), {
      rabMeta: buildRabMeta(rab),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createLoanItemCloud(
  uid: string,
  item: LoanItem,
  order: number
): Promise<void> {
  const path = `workspaces/${uid}/loanItems/${item.id}`;
  try {
    await setDoc(doc(db, 'workspaces', uid, 'loanItems', item.id), {
      ownerId: uid,
      workspaceId: uid,
      order: safeInt(order, 0, 10000),
      nama: safeStr(item.nama, 150),
      jumlah: safeStr(item.jumlah, 60),
      pemilik: safeStr(item.pemilik, 120),
      diterima: Boolean(item.diterima),
      diterimaCatatan: safeStr(item.diterimaCatatan, 150),
      dikembalikan: Boolean(item.dikembalikan),
      dikembalikanCatatan: safeStr(item.dikembalikanCatatan, 150),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLoanItemCloud(
  uid: string,
  item: LoanItem,
  order: number
): Promise<void> {
  const path = `workspaces/${uid}/loanItems/${item.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'loanItems', item.id), {
      order: safeInt(order, 0, 10000),
      nama: safeStr(item.nama, 150),
      jumlah: safeStr(item.jumlah, 60),
      pemilik: safeStr(item.pemilik, 120),
      diterima: Boolean(item.diterima),
      diterimaCatatan: safeStr(item.diterimaCatatan, 150),
      dikembalikan: Boolean(item.dikembalikan),
      dikembalikanCatatan: safeStr(item.dikembalikanCatatan, 150),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLoanItemCloud(uid: string, itemId: string): Promise<void> {
  const path = `workspaces/${uid}/loanItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'loanItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createRabCategoryCloud(
  uid: string,
  category: RabCategory,
  order: number
): Promise<void> {
  const path = `workspaces/${uid}/rabCategories/${category.id}`;
  try {
    await setDoc(doc(db, 'workspaces', uid, 'rabCategories', category.id), {
      ownerId: uid,
      workspaceId: uid,
      order: safeInt(order, 0, 1000),
      nama: safeStr(category.nama.trim() || 'Kategori', 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRabCategoryCloud(
  uid: string,
  categoryId: string,
  nama: string,
  order: number
): Promise<void> {
  const path = `workspaces/${uid}/rabCategories/${categoryId}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'rabCategories', categoryId), {
      nama: safeStr(nama.trim() || 'Kategori', 100),
      order: safeInt(order, 0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRabCategoryCloud(
  uid: string,
  categoryId: string,
  itemIds: string[]
): Promise<void> {
  const path = `workspaces/${uid}/rabCategories/${categoryId}`;
  try {
    const batch = writeBatch(db);
    for (const itemId of itemIds) {
      batch.delete(doc(db, 'workspaces', uid, 'rabItems', itemId));
    }
    batch.delete(doc(db, 'workspaces', uid, 'rabCategories', categoryId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createRabItemCloud(
  uid: string,
  categoryId: string,
  item: RabItem,
  order: number
): Promise<void> {
  const path = `workspaces/${uid}/rabItems/${item.id}`;
  try {
    await setDoc(doc(db, 'workspaces', uid, 'rabItems', item.id), {
      ownerId: uid,
      workspaceId: uid,
      categoryId: safeId(categoryId, 'cat'),
      order: safeInt(order, 0, 10000),
      nama: safeStr(item.nama, 150),
      satuan: safeStr(item.satuan, 80),
      harga: item.harga === null ? null : safeInt(item.harga),
      jumlah: safeInt(item.jumlah),
      donasi: Boolean(item.donasi),
      terpenuhi: Boolean(item.terpenuhi),
      catatan: safeStr(item.catatan, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRabItemCloud(
  uid: string,
  item: RabItem,
  order: number
): Promise<void> {
  const path = `workspaces/${uid}/rabItems/${item.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'rabItems', item.id), {
      order: safeInt(order, 0, 10000),
      nama: safeStr(item.nama, 150),
      satuan: safeStr(item.satuan, 80),
      harga: item.harga === null ? null : safeInt(item.harga),
      jumlah: safeInt(item.jumlah),
      donasi: Boolean(item.donasi),
      terpenuhi: Boolean(item.terpenuhi),
      catatan: safeStr(item.catatan, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRabItemCloud(uid: string, itemId: string): Promise<void> {
  const path = `workspaces/${uid}/rabItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'rabItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
