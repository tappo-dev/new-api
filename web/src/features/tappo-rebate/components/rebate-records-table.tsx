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

import { DataTablePage } from '@/components/data-table'
import { StatusBadge } from '@/components/status-badge'
import { formatQuota, formatTimestampToDate } from '@/lib/format'

import { getSelfRebates } from '../api'
import { REBATE_STATUSES, TAPPO_REBATE_QUERY_KEYS } from '../constants'
import { usePagedTable } from '../hooks/use-paged-table'
import type { SelfRebate } from '../types'

function useRebateRecordColumns(): ColumnDef<SelfRebate, unknown>[] {
  const { t } = useTranslation()
  return useMemo(
    () => [
      {
        accessorKey: 'invitee_username',
        header: t('Source user'),
        meta: { mobileTitle: true },
        cell: ({ row }) => (
          <span className='font-mono'>{row.original.invitee_username}</span>
        ),
      },
      {
        accessorKey: 'rebate_quota',
        header: t('Rebate amount'),
        cell: ({ row }) => (
          <span className='font-mono tabular-nums'>
            {formatQuota(row.original.rebate_quota)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('Status'),
        meta: { mobileBadge: true },
        cell: ({ row }) => {
          const config = REBATE_STATUSES[row.original.status]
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
        header: t('Earned at'),
        cell: ({ row }) => formatTimestampToDate(row.original.created_at),
      },
      {
        id: 'released_at',
        header: t('Credited at'),
        cell: ({ row }) => {
          if (row.original.status === 'released') {
            return formatTimestampToDate(row.original.released_at)
          }
          if (row.original.status === 'pending') {
            return (
              <span className='text-muted-foreground'>
                {t('Expected {{date}}', {
                  date: formatTimestampToDate(row.original.release_at),
                })}
              </span>
            )
          }
          return '-'
        },
      },
    ],
    [t]
  )
}

export function RebateRecordsTable() {
  const { t } = useTranslation()
  const columns = useRebateRecordColumns()
  const paged = usePagedTable({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.all, 'records'],
    fetchPage: getSelfRebates,
    columns,
    getRowId: (row) => String(row.id),
  })

  return (
    <DataTablePage
      table={paged.table}
      columns={columns}
      isLoading={paged.isLoading}
      isFetching={paged.isFetching}
      toolbarProps={null}
      paginationInFooter={false}
      emptyTitle={t('No rebates yet')}
      emptyDescription={t(
        'Rebates appear here after your invited friends top up.'
      )}
      skeletonKeyPrefix='tappo-records-skeleton'
    />
  )
}
