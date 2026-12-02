
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp();

const db = getFirestore();

export const tutupSesiOtomatis = onSchedule(
  {
    schedule: 'every 1 minutes',
    timeZone: 'Asia/Jakarta',
  },
  async () => {
    const sekarang = Date.now();

    const snapshot = await db
      .collection('sesi')
      .where('status', '==', 'dibuka')
      .get();

    const batch = db.batch();
    let jumlahDitutup = 0;

    snapshot.forEach((dokumen) => {
      const data = dokumen.data();

      if (
        typeof data.tanggal !== 'string' ||
        typeof data.jamSelesai !== 'string'
      ) {
        return;
      }

      const waktuSelesai = new Date(
        `${data.tanggal}T${data.jamSelesai}:00+07:00`
      ).getTime();

      if (!Number.isNaN(waktuSelesai) && sekarang >= waktuSelesai) {
        batch.update(dokumen.ref, {
          status: 'ditutup',
          ditutupPada: new Date(),
        });

        jumlahDitutup++;
      }
    });

    if (jumlahDitutup > 0) {
      await batch.commit();
      console.log(`${jumlahDitutup} sesi ditutup otomatis.`);
    }
  }
);
