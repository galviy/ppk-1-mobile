// Pemicu push event `tagihan_dibuat` (SRS-S4-02 / FR-S4-02.12): praktikan terlambat -> tagihan denda baru.
// Dibuat di berkas milik P2 agar tidak mengubah push-sender.ts (milik P4). Memakai utilitas publik
// `@/lib/push` yang sama dengan push-sender. Setelah P4 menyediakan helper resminya (FR-S4-04.5),
// pemanggil di praktikum.ts cukup diarahkan ke sana dan berkas ini dihapus.
import { doc, getDoc } from 'firebase/firestore';

import { db } from '@/config/firebase';
import { formatRupiah } from '@/lib/keterlambatan';
import { EXPO_PUSH_URL, buatPesanPush, tokenUnik } from '@/lib/push';

export type DataNotifikasiTagihan = {
  tagihanId: string;
  uid: string;
  sesiId: string;
  nominal: number;
  namaPraktikum?: string;
};

/** Best-effort: mengembalikan jumlah notifikasi terkirim (0 bila tanpa token / gagal). */
export async function kirimNotifikasiTagihanDibuat(tagihan: DataNotifikasiTagihan): Promise<number> {
  const profil = await getDoc(doc(db, 'users', tagihan.uid));
  const [token] = tokenUnik([profil.get('expoPushToken')]);
  if (!token) return 0; // pengguna tanpa token dilewati dengan aman

  const pesan = buatPesanPush(token, {
    title: 'Tagihan denda keterlambatan',
    body: `${tagihan.namaPraktikum ?? 'Praktikum'}: denda ${formatRupiah(tagihan.nominal)}. Ketuk untuk membayar.`,
    data: {
      event: 'tagihan_dibuat',
      tagihanId: tagihan.tagihanId,
      sesiId: tagihan.sesiId,
      nominal: String(tagihan.nominal),
    },
  });
  if (!pesan) return 0;

  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify([pesan]),
    });
    if (!res.ok) {
      console.warn(`[push] Expo Push API menolak notifikasi tagihan (${res.status}).`);
      return 0;
    }
    return 1;
  } catch (error) {
    console.warn('[push] Gagal mengirim notifikasi tagihan:', error);
    return 0;
  }
}
