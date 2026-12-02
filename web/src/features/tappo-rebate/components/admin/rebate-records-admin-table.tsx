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
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { DataTablePage } from '@/components/data-table'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toIntlLocale } from '@/i18n/languages'
import { formatQuota, formatTimestampToDate } from '@/lib/format'
import {
  getServerMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'

import { cancelRebate, getAdminRebates } from '../../api'
import {
  REBATE_STATUSES,
  RELEASE_REASON_LABELS,
  TAPPO_REBATE_QUERY_KEYS,
} from '../../constants'
import {
  parseIdFilter,
  singleFilterValue,
  usePagedTable,
} from '../../hooks/use-paged-table'
import { formatRateBps } from '../../lib/reward-rules'
import type { AdminRebate, RebateStatus } from '../../types'
import { RemarkConfirmDialog } from './remark-confirm-dialog'

function UserCell(props: { username: string; id: number }) {
  return (
    <div className='flex flex-col'>
      <span className='font-medium'>{props.username || '-'}</span>
      <span className='text-muted-foreground font-mono text-xs'>
        #{props.id}
      </span>
    </div>
  )
}

export function RebateRecordsAdminTable() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const queryClient = useQueryClient()
  const [inviteeFilter, setInviteeFilter] = useState('')
  const [cancelling, setCancelling] = useState<AdminRebate | null>(null)

  const columns = useMemo<ColumnDef<AdminRebate, unknown>[]>(
    () => [
      {
        id: 'inviter',
        size: 130,
        header: t('Inviter'),
        meta: { mobileTitle: true },
        cell: ({ row }) => (
          <UserCell
            username={row.original.inviter_username}
            id={row.original.inviter_id}
          />
        ),
      },
      {
        id: 'invitee',
        size: 130,
        header: t('Invitee'),
        cell: ({ row }) => (
          <UserCell
            username={row.original.invitee_username}
            id={row.original.invitee_id}
          />
        ),
      },
      {
        accessorKey: 'trade_no',
        size: 160,
        header: t('Order number'),
        cell: ({ row }) => (
          <span className='font-mono text-xs break-all'>
            {row.original.trade_no}
          </span>
        ),
      },
      {
        accessorKey: 'base_quota',
        size: 110,
        header: t('Top-up quota'),
        cell: ({ row }) => formatQuota(row.original.base_quota),
      },
      {
        accessorKey: 'rate_bps',
        size: 90,
        header: t('Rebate rate'),
        cell: ({ row }) => formatRateBps(row.original.rate_bps, locale),
      },
      {
        accessorKey: 'rebate_quota',
        size: 110,
        header: t('Rebate amount'),
        cell: ({ row }) => (
          <span className='font-mono font-medium tabular-nums'>
            {formatQuota(row.original.rebate_quota)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        size: 100,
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
        size: 160,
        header: t('Earned at'),
        cell: ({ row }) => formatTimestampToDate(row.original.created_at),
      },
      {
        id: 'settlement',
        size: 170,
        header: t('Credited at'),
        cell: ({ row }) => {
          const rebate = row.original
          if (rebate.status === 'released') {
            const reason = RELEASE_REASON_LABELS[rebate.release_reason]
            return (
              <div className='flex flex-col'>
                <span>{formatTimestampToDate(rebate.released_at)}</span>
                {reason && (
                  <span className='text-muted-foreground text-xs'>
                    {t(reason)}
                  </span>
                )}
              </div>
            )
          }
          if (rebate.status === 'cancelled') {
            return (
              <div className='flex flex-col'>
                <span>{formatTimestampToDate(rebate.cancelled_at)}</span>
                <span className='text-muted-foreground text-xs break-all'>
                  {rebate.cancel_reason || '-'}
                </span>
              </div>
            )
          }
          return (
            <span className='text-muted-foreground'>
              {t('Expected {{date}}', {
                date: formatTimestampToDate(rebate.release_at),
              })}
            </span>
          )
        },
      },
      {
        id: 'actions',
        size: 110,
        header: t('Actions'),
        meta: { pinned: 'right' },
        cell: ({ row }) =>
          row.original.status === 'pending' ? (
            <Button
              size='sm'
              variant='outline'
              onClick={() => setCancelling(row.original)}
            >
              {t('Cancel rebate')}
            </Button>
          ) : null,
      },
    ],
    [t, locale]
  )

  const paged = usePagedTable({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.admin, 'records', inviteeFilter],
    fetchPage: (params, filters) =>
      getAdminRebates({
        ...params,
        status: singleFilterValue(filters.columnFilters, 'status'),
        inviter_id: parseIdFilter(filters.globalFilter),
        invitee_id: parseIdFilter(inviteeFilter),
      }),
    columns,
    getRowId: (row) => String(row.id),
  })

  const mutation = useMutation({
    mutationFn: async (input: { id: number; remark: string }) =>
      requireServerSuccess(await cancelRebate(input.id, input.remark)),
    onSuccess: async (response) => {
      toast.success(getServerMessage(response) || t('Operation successful'))
      setCancelling(null)
      await queryClient.invalidateQueries({
        queryKey: TAPPO_REBATE_QUERY_KEYS.admin,
      })
    },
  })

  const statusOptions = (Object.keys(REBATE_STATUSES) as RebateStatus[]).map(
    (status) => ({
      label: t(REBATE_STATUSES[status].labelKey),
      value: status,
    })
  )

  return (
    <>
      <DataTablePage
        table={paged.table}
        columns={columns}
        isLoading={paged.isLoading}
        isFetching={paged.isFetching}
        paginationInFooter={false}
        applyHeaderSize
        toolbarProps={{
          searchPlaceholder: t('Inviter ID'),
          searchDebounceMs: 500,
          additionalSearch: (
            <Input
              value={inviteeFilter}
              onChange={(event) => {
                setInviteeFilter(event.target.value)
                paged.resetPage()
              }}
              placeholder={t('Invitee ID')}
              aria-label={t('Invitee ID')}
              inputMode='numeric'
              className='h-8 w-full sm:w-[140px]'
            />
          ),
          hasAdditionalFilters: inviteeFilter !== '',
          onReset: () => setInviteeFilter(''),
          filters: [
            {
              columnId: 'status',
              title: t('Status'),
              options: statusOptions,
              singleSelect: true,
            },
          ],
        }}
        emptyTitle={t('No rebates yet')}
        emptyDescription={t('Rebates appear here after invited users top up.')}
        skeletonKeyPrefix='tappo-admin-records-skeleton'
      />

      <RemarkConfirmDialog
        open={cancelling !== null}
        onOpenChange={(open) => {
          if (!open) setCancelling(null)
        }}
        title={t('Cancel rebate')}
        desc={t(
          'A cancelled rebate will never be released to the inviter. This cannot be undone.'
        )}
        confirmText={t('Cancel rebate')}
        remarkLabel={t('Reason')}
        destructive
        isLoading={mutation.isPending}
        onConfirm={(remark) => {
          if (cancelling) mutation.mutate({ id: cancelling.id, remark })
        }}
      />
    </>
  )
}
