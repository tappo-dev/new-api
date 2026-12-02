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

import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTablePage } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { toIntlLocale } from '@/i18n/languages'
import { formatTimestampToDate } from '@/lib/format'
import {
  getServerMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'

import { getRateProfiles, updateUserRate } from '../../api'
import { TAPPO_REBATE_QUERY_KEYS } from '../../constants'
import { usePagedTable } from '../../hooks/use-paged-table'
import { formatRateBps } from '../../lib/reward-rules'
import type { RateProfile } from '../../types'
import { type RateTarget, SetRateDialog } from './set-rate-dialog'

export function MemberRatesTable() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<{ target: RateTarget | null } | null>(
    null
  )
  const [clearing, setClearing] = useState<RateProfile | null>(null)

  const columns = useMemo<ColumnDef<RateProfile, unknown>[]>(
    () => [
      {
        id: 'user',
        header: t('User'),
        meta: { mobileTitle: true },
        cell: ({ row }) => (
          <div className='flex flex-col'>
            <span className='font-medium'>{row.original.username || '-'}</span>
            <span className='text-muted-foreground font-mono text-xs'>
              #{row.original.user_id}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'rate_bps',
        header: t('Member rate'),
        cell: ({ row }) => (
          <span className='font-mono font-medium tabular-nums'>
            {formatRateBps(row.original.rate_bps ?? 0, locale)}
          </span>
        ),
      },
      {
        accessorKey: 'updated_at',
        header: t('Updated at'),
        cell: ({ row }) => formatTimestampToDate(row.original.updated_at),
      },
      {
        id: 'actions',
        header: t('Actions'),
        meta: { pinned: 'right' },
        cell: ({ row }) => (
          <div className='flex gap-2'>
            <Button
              size='sm'
              variant='outline'
              onClick={() =>
                setEditing({
                  target: {
                    userId: row.original.user_id,
                    username: row.original.username,
                    rateBps: row.original.rate_bps,
                  },
                })
              }
            >
              {t('Edit')}
            </Button>
            <Button
              size='sm'
              variant='ghost'
              onClick={() => setClearing(row.original)}
            >
              {t('Use global rate')}
            </Button>
          </div>
        ),
      },
    ],
    [t, locale]
  )

  const paged = usePagedTable({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.admin, 'rates'],
    fetchPage: getRateProfiles,
    columns,
    getRowId: (row) => String(row.user_id),
  })

  const clearMutation = useMutation({
    mutationFn: async (userId: number) =>
      requireServerSuccess(await updateUserRate(userId, null)),
    onSuccess: async (response) => {
      toast.success(getServerMessage(response) || t('Saved successfully'))
      setClearing(null)
      await queryClient.invalidateQueries({
        queryKey: TAPPO_REBATE_QUERY_KEYS.admin,
      })
    },
  })

  return (
    <>
      <DataTablePage
        table={paged.table}
        columns={columns}
        isLoading={paged.isLoading}
        isFetching={paged.isFetching}
        paginationInFooter={false}
        toolbar={
          <div className='flex justify-end'>
            <Button onClick={() => setEditing({ target: null })}>
              {t('Set member rate')}
            </Button>
          </div>
        }
        emptyTitle={t('No member rates')}
        emptyDescription={t(
          'All inviters use the global rate. Set a member rate to override it.'
        )}
        skeletonKeyPrefix='tappo-admin-rates-skeleton'
      />

      <SetRateDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        target={editing?.target ?? null}
      />

      <ConfirmDialog
        open={clearing !== null}
        onOpenChange={(open) => {
          if (!open) setClearing(null)
        }}
        title={t('Use global rate')}
        desc={t(
          'Remove the member rate of {{user}}? New rebates will use the global rate.',
          { user: clearing?.username ?? '' }
        )}
        confirmText={t('Confirm')}
        isLoading={clearMutation.isPending}
        handleConfirm={() => {
          if (clearing) clearMutation.mutate(clearing.user_id)
        }}
      />
    </>
  )
}
