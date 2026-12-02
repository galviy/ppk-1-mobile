
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Href, useRouter } from 'expo-router';

import { useLaboratoriumList } from '@/hooks/use-laboratorium';
import { useCurrentLocation } from '@/hooks/use-location';
import { useTheme } from '@/hooks/use-theme';

import type { SesiAktivitas } from '@/lib/lab-activity';
import { getAktivitasLab } from '@/lib/lab-activity';

import LabMapView from '@/components/maps/LabMapView';

type LabMapsContentProps = {
  sesi: SesiAktivitas[];
  loadingSesi: boolean;
  errorSesi: string | null;
  retrySesi: () => void;
  canManageLabs?: boolean;
};

export default function LabMapsContent({
  sesi,
  loadingSesi,
  errorSesi,
  retrySesi,
  canManageLabs = false,
}: LabMapsContentProps) {
  const router = useRouter();
  const theme = useTheme();

  const {
    data: labs,
    loading: loadingLabs,
    error: errorLabs,
    retry: retryLabs,
  } = useLaboratoriumList();

  const {
    lokasi,
    statusIzin,
    gpsAktif,
    loading: loadingLokasi,
    error: errorLokasi,
    refresh,
  } = useCurrentLocation({ watch: true });

  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);

  useEffect(() => {
    if (labs.length === 0) {
      setSelectedLabId(null);
      return;
    }

    const pilihanMasihAda = labs.some(
      (lab) => lab.id === selectedLabId,
    );

    if (!pilihanMasihAda) {
      setSelectedLabId(labs[0].id);
    }
  }, [labs, selectedLabId]);

  const selectedLab = labs.find(
    (lab) => lab.id === selectedLabId,
  ) ?? null;

  const aktivitas = selectedLab
    ? getAktivitasLab(selectedLab.id, sesi)
    : { berlangsung: null, berikutnya: null };

  const userLocation = lokasi
    ? {
        latitude: lokasi.latitude,
        longitude: lokasi.longitude,
      }
    : null;

  const cardStyle = {
    backgroundColor: theme.backgroundElement,
    borderColor: theme.border,
  };

  const textStyle = {
    color: theme.text,
  };

  const infoStyle = {
    color: theme.textSecondary,
  };

  const buttonStyle = {
    backgroundColor: theme.primary,
  };

  return (
    <ScrollView
      style={{
        flex: 1,
        backgroundColor: theme.background,
      }}
      contentContainerStyle={[
        styles.container,
        { backgroundColor: theme.background },
      ]}
    >
      <Text style={[styles.title, textStyle]}>
        Peta Laboratorium
      </Text>

      <Text style={[styles.subtitle, infoStyle]}>
        Lihat lokasi laboratorium dan informasi aktivitas praktikum.
      </Text>

      {canManageLabs && (
        <Pressable
          style={[styles.secondaryButton, buttonStyle]}
          onPress={() => router.push('/aslab/laboratorium' as Href)}
        >
          <Text style={styles.buttonText}>
            Kelola Laboratorium
          </Text>
        </Pressable>
      )}

      {/* Informasi lokasi pengguna */}
      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.sectionTitle, textStyle]}>
          Lokasi Saya
        </Text>

        {loadingLokasi ? (
          <ActivityIndicator color={theme.primary} />
        ) : lokasi ? (
          <Text style={[styles.infoText, infoStyle]}>
            Lokasi berhasil diperoleh.
          </Text>
        ) : (
          <Text style={[styles.errorText, { color: theme.danger }]}>
            {statusIzin === 'ditolak' ||
            statusIzin === 'ditolak-permanen'
              ? 'Izin lokasi belum diberikan.'
              : gpsAktif === false
                ? 'GPS perangkat tidak aktif.'
                : errorLokasi ?? 'Lokasi belum tersedia.'}
          </Text>
        )}

        <Pressable
          style={[styles.secondaryButton, buttonStyle]}
          onPress={refresh}
        >
          <Text style={styles.buttonText}>
            Perbarui Lokasi
          </Text>
        </Pressable>
      </View>

      {/* Status pengambilan data laboratorium */}
      {loadingLabs && (
        <ActivityIndicator color={theme.primary} />
      )}

      {errorLabs && (
        <View style={[styles.card, cardStyle]}>
          <Text style={[styles.errorText, { color: theme.danger }]}>
            {errorLabs}
          </Text>

          <Pressable
            style={[styles.secondaryButton, buttonStyle]}
            onPress={retryLabs}
          >
            <Text style={styles.buttonText}>Coba Lagi</Text>
          </Pressable>
        </View>
      )}

      {!loadingLabs && !errorLabs && labs.length === 0 && (
        <View style={[styles.card, cardStyle]}>
          <Text style={[styles.infoText, infoStyle]}>
            Belum ada data laboratorium.
          </Text>
        </View>
      )}

      {/* Tampilan peta */}
      {!loadingLabs && !errorLabs && labs.length > 0 && (
        <>
          <LabMapView
            labs={labs}
            userLocation={userLocation}
            selectedLabId={selectedLabId}
            onSelectLab={(lab) => setSelectedLabId(lab.id)}
          />

          {/* Daftar laboratorium */}
          <View style={[styles.card, cardStyle]}>
            <Text style={[styles.sectionTitle, textStyle]}>
              Daftar Laboratorium
            </Text>

            <ScrollView
              style={styles.labList}
              contentContainerStyle={styles.labListContent}
              nestedScrollEnabled
              showsVerticalScrollIndicator
            >
              {labs.map((lab) => (
                <Pressable
                  key={lab.id}
                  style={[
                    styles.labItem,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                    selectedLabId === lab.id && {
                      borderColor: theme.primary,
                      backgroundColor: theme.backgroundSelected,
                    },
                  ]}
                  onPress={() => setSelectedLabId(lab.id)}
                >
                  <Text style={[styles.labName, textStyle]}>
                    {lab.nama}
                  </Text>

                  <Text style={[styles.infoText, infoStyle]}>
                    Kode: {lab.kode}
                  </Text>

                  <Text style={[styles.infoText, infoStyle]}>
                    Radius: {lab.radiusMeter} meter
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* Informasi aktivitas laboratorium */}
          {selectedLab && (
            <View style={[styles.card, cardStyle]}>
              <Text style={[styles.sectionTitle, textStyle]}>
                Aktivitas Laboratorium
              </Text>

              <Text style={[styles.labName, textStyle]}>
                {selectedLab.nama} ({selectedLab.kode})
              </Text>

              {loadingSesi ? (
                <ActivityIndicator color={theme.primary} />
              ) : errorSesi ? (
                <>
                  <Text style={[styles.errorText, { color: theme.danger }]}>
                    {errorSesi}
                  </Text>

                  <Pressable
                    style={[styles.secondaryButton, buttonStyle]}
                    onPress={retrySesi}
                  >
                    <Text style={styles.buttonText}>Coba Lagi</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.sectionSubtitle, textStyle]}>
                    Sedang Berlangsung
                  </Text>

                  {aktivitas.berlangsung ? (
                    <AktivitasItem
                      sesi={aktivitas.berlangsung}
                      theme={theme}
                    />
                  ) : (
                    <Text style={[styles.infoText, infoStyle]}>
                      Tidak ada praktikum yang sedang berlangsung.
                    </Text>
                  )}

                  <Text style={[styles.sectionSubtitle, textStyle]}>
                    Aktivitas Berikutnya
                  </Text>

                  {aktivitas.berikutnya ? (
                    <AktivitasItem
                      sesi={aktivitas.berikutnya}
                      theme={theme}
                    />
                  ) : (
                    <Text style={[styles.infoText, infoStyle]}>
                      Belum ada jadwal praktikum berikutnya.
                    </Text>
                  )}
                </>
              )}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

// Komponen untuk menampilkan informasi satu sesi.
function AktivitasItem({
  sesi,
  theme,
}: {
  sesi: SesiAktivitas;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View
      style={[
        styles.activityItem,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
        },
      ]}
    >
      <Text style={[styles.labName, { color: theme.text }]}>
        {sesi.namaPraktikum}
      </Text>

      <Text style={[styles.infoText, { color: theme.textSecondary }]}>
        Tanggal: {sesi.tanggal}
      </Text>

      <Text style={[styles.infoText, { color: theme.textSecondary }]}>
        Waktu: {sesi.jamMulai} - {sesi.jamSelesai}
      </Text>

      <Text style={[styles.infoText, { color: theme.textSecondary }]}>
        Ruang: {sesi.ruang}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: 32,
    gap: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 14,
  },
  card: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  sectionSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
  infoText: {
    fontSize: 14,
  },
  errorText: {
    fontSize: 14,
  },
  labItem: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    gap: 4,
  },
  labName: {
    fontSize: 16,
    fontWeight: '600',
  },
  activityItem: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 8,
    gap: 4,
  },
  secondaryButton: {
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  labList: {
    maxHeight: 220,
  },

  labListContent: {
    gap: 10,
  },
});