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
import type { ColumnDef } from '@tanstack/react-table'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { StatusBadge } from '@/components/status-badge'
import { formatQuota, formatTimestampToDate } from '@/lib/format'

import { WITHDRAWAL_STATUSES } from '../constants'
import type { Withdrawal } from '../types'

/** Columns shared by the user's withdrawal list and the admin review list. */
export function useWithdrawalBaseColumns<T extends Withdrawal>(): ColumnDef<
  T,
  unknown
>[] {
  const { t } = useTranslation()
  return useMemo(
    () => [
      {
        accessorKey: 'quota',
        header: t('Amount'),
        meta: { mobileTitle: true },
        cell: ({ row }) => (
          <span className='font-mono font-medium tabular-nums'>
            {formatQuota(row.original.quota)}
          </span>
        ),
      },
      {
        id: 'account',
        header: t('Alipay account'),
        cell: ({ row }) => (
          <div className='flex flex-col'>
            <span>{row.original.account_name}</span>
            <span className='text-muted-foreground font-mono text-xs'>
              {row.original.account_no}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: t('Status'),
        meta: { mobileBadge: true },
        cell: ({ row }) => {
          const config = WITHDRAWAL_STATUSES[row.original.status]
          if (!config) return null
          return (
            <StatusBadge
              label={t(config.labelKey)}
              variant={config.variant}
              copyable={false}
            />
          )
        },
      },
      {
        accessorKey: 'created_at',
        header: t('Submitted at'),
        cell: ({ row }) => formatTimestampToDate(row.original.created_at),
      },
      {
        accessorKey: 'processed_at',
        header: t('Processed at'),
        cell: ({ row }) => formatTimestampToDate(row.original.processed_at),
      },
      {
        accessorKey: 'remark',
        header: t('Remark'),
        cell: ({ row }) => (
          <span className='text-muted-foreground line-clamp-2 max-w-[240px] text-xs break-all'>
            {row.original.remark || '-'}
          </span>
        ),
      },
    ],
    [t]
  )
}
