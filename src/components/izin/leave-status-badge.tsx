import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { STATUS_IZIN_LABEL, type StatusIzin } from '@/data/izin-types';
import { useTheme } from '../../hooks/use-theme';

export function LeaveStatusBadge({ status }: { status: StatusIzin }) {
  const theme = useTheme();
  const palette: Record<StatusIzin, { bg: string; border: string; fg: string }> = {
    menunggu: { bg: theme.warningBg, border: theme.warningBorder, fg: theme.warningText },
    diterima: { bg: theme.successBg, border: theme.successBorder, fg: theme.successText },
    ditolak: { bg: theme.dangerBg, border: theme.dangerBorder, fg: theme.dangerText },
  };
  const c = palette[status];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }]}>
      <View style={[styles.dot, { backgroundColor: c.fg }]} />
      <Text style={[styles.text, { color: c.fg }]}>{STATUS_IZIN_LABEL[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 12, fontWeight: '600' },
});
