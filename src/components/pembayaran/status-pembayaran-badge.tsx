import React from 'react';

import type { StatusPembayaran, StatusTransaksi } from '@/services/pembayaran';
import { StatusBadge } from '../ui/status-badge';

type Props = { status: StatusPembayaran | StatusTransaksi };

export function StatusPembayaranBadge({ status }: Props) {
  return <StatusBadge status={status} />;
}
