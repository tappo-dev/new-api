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

import { getInvitees } from '../api'
import { TAPPO_REBATE_QUERY_KEYS } from '../constants'
import { usePagedTable } from '../hooks/use-paged-table'
import type { Invitee } from '../types'

function useInviteeColumns(): ColumnDef<Invitee, unknown>[] {
  const { t } = useTranslation()
  return useMemo(
    () => [
      {
        accessorKey: 'username',
        header: t('User'),
        meta: { mobileTitle: true },
        cell: ({ row }) => (
          <span className='font-mono'>{row.original.username}</span>
        ),
      },
      {
        accessorKey: 'created_at',
        header: t('Registered at'),
        cell: ({ row }) => formatTimestampToDate(row.original.created_at),
      },
      {
        accessorKey: 'first_top_up_at',
        header: t('First top-up'),
        cell: ({ row }) => formatTimestampToDate(row.original.first_top_up_at),
      },
      {
        id: 'status',
        header: t('Status'),
        meta: { mobileBadge: true },
        cell: ({ row }) =>
          row.original.first_top_up_at > 0 ? (
            <StatusBadge
              label={t('Topped up')}
              variant='success'
              copyable={false}
            />
          ) : (
            <StatusBadge
              label={t('Not topped up')}
              variant='neutral'
              copyable={false}
            />
          ),
      },
      {
        accessorKey: 'rebate_quota',
        header: t('Rebates contributed'),
        cell: ({ row }) => (
          <span className='font-mono tabular-nums'>
            {formatQuota(row.original.rebate_quota)}
          </span>
        ),
      },
    ],
    [t]
  )
}

export function InviteesTable() {
  const { t } = useTranslation()
  const columns = useInviteeColumns()
  const paged = usePagedTable({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.all, 'invitees'],
    fetchPage: getInvitees,
    columns,
    getRowId: (row) => `${row.username}-${row.created_at}`,
  })

  return (
    <DataTablePage
      table={paged.table}
      columns={columns}
      isLoading={paged.isLoading}
      isFetching={paged.isFetching}
      toolbarProps={null}
      paginationInFooter={false}
      emptyTitle={t('No invited friends yet')}
      emptyDescription={t(
        'Share your invitation link to start earning rewards.'
      )}
      skeletonKeyPrefix='tappo-invitees-skeleton'
    />
  )
}
