/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import type { StatusBadgeProps } from '@/components/status-badge'

import type { RebateStatus, WithdrawalStatus } from './types'

type StatusConfig = Pick<StatusBadgeProps, 'variant'> & { labelKey: string }

// labelKey values are i18n keys; render them with t(config.labelKey).
export const REBATE_STATUSES: Record<RebateStatus, StatusConfig> = {
  pending: { labelKey: 'Pending release', variant: 'warning' },
  released: { labelKey: 'Credited', variant: 'success' },
  cancelled: { labelKey: 'Cancelled', variant: 'neutral' },
}

export const WITHDRAWAL_STATUSES: Record<WithdrawalStatus, StatusConfig> = {
  pending: { labelKey: 'Under review', variant: 'warning' },
  paid: { labelKey: 'Paid out', variant: 'success' },
  rejected: { labelKey: 'Rejected', variant: 'danger' },
}

export const RELEASE_REASON_LABELS: Record<string, string> = {
  expired: 'Pending period ended',
  consumed: 'Friend spending reached the threshold',
}

export const TAPPO_REBATE_QUERY_KEYS = {
  all: ['tappo-rebate'] as const,
  overview: () => [...TAPPO_REBATE_QUERY_KEYS.all, 'overview'] as const,
  invitees: (page: number, pageSize: number) =>
    [...TAPPO_REBATE_QUERY_KEYS.all, 'invitees', page, pageSize] as const,
  records: (page: number, pageSize: number) =>
    [...TAPPO_REBATE_QUERY_KEYS.all, 'records', page, pageSize] as const,
  withdrawals: (page: number, pageSize: number) =>
    [...TAPPO_REBATE_QUERY_KEYS.all, 'withdrawals', page, pageSize] as const,
  admin: ['tappo-rebate-admin'] as const,
}

export const DEFAULT_PAGE_SIZE = 10
