// Banner umpan balik singkat (sukses/gagal) + indikator error/loading daftar.
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '../hooks/use-theme';

export type NoticeData = { tipe: 'ok' | 'err'; teks: string } | null;

export function Notice({
  data,
  onRetry,
}: {
  data: NoticeData;
  onRetry?: () => void;
}) {
  const theme = useTheme();
  if (!data) return null;
  const ok = data.tipe === 'ok';
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: ok ? theme.successBg : theme.dangerBg,
          borderColor: ok ? theme.successBorder : theme.dangerBorder,
        },
      ]}>
      <ThemedText
        type="small"
        style={[styles.text, { color: ok ? theme.successText : theme.dangerText }]}>
        {data.teks}
      </ThemedText>
      {!ok && onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.retryBtn,
            { backgroundColor: theme.danger },
            pressed && { opacity: 0.7 },
          ]}>
          <Text style={[styles.retryText, { color: theme.onPrimary }]}>Coba lagi</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadingRow({ label = 'Memuat data…' }: { label?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.primary} />
      <ThemedText themeColor="textSecondary">{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  text: { flex: 1 },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  retryText: { fontSize: 12, fontWeight: '600' },
  loading: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
