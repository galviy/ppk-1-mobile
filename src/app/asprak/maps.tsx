
import React from 'react';

import { ScreenShell } from '@/components/screen-shell';
import LabMapsContent from '@/components/maps/LabMapsContent';
import { useAuth } from '@/context/AuthContext';
import { useSesiAsprak } from '@/hooks/use-praktikum';

export default function AsprakMapsScreen() {
  return (
    <ScreenShell>
      {() => <Isi />}
    </ScreenShell>
  );
}

function Isi() {
  const { user } = useAuth();
  const asprak = useSesiAsprak(user?.uid ?? null);
  // FR-S4-02.2: Asprak tidak berwenang menambah/mengubah konfigurasi laboratorium global
  const sesi = { data: asprak.sesi, loading: asprak.loading, error: asprak.error, retry: asprak.retry };

  return (
    <LabMapsContent
      sesi={sesi.data}
      loadingSesi={sesi.loading}
      errorSesi={sesi.error}
      retrySesi={sesi.retry}
    />
  );
}
