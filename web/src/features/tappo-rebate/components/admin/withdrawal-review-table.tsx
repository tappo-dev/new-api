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
import { Button } from '@/components/ui/button'
import {
  getServerMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'

import { getAdminWithdrawals, processWithdrawal } from '../../api'
import { TAPPO_REBATE_QUERY_KEYS, WITHDRAWAL_STATUSES } from '../../constants'
import {
  parseIdFilter,
  singleFilterValue,
  usePagedTable,
} from '../../hooks/use-paged-table'
import { useWithdrawalBaseColumns } from '../../hooks/use-withdrawal-columns'
import type { AdminWithdrawal, WithdrawalStatus } from '../../types'
import { RemarkConfirmDialog } from './remark-confirm-dialog'

type PendingAction = { action: 'pay' | 'reject'; row: AdminWithdrawal }

export function WithdrawalReviewTable() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<PendingAction | null>(null)
  const baseColumns = useWithdrawalBaseColumns<AdminWithdrawal>()

  const columns = useMemo<ColumnDef<AdminWithdrawal, unknown>[]>(
    () => [
      {
        accessorKey: 'id',
        header: t('ID'),
        meta: { mobileHidden: true },
      },
      {
        id: 'user',
        header: t('User'),
        cell: ({ row }) => (
          <div className='flex flex-col'>
            <span className='font-medium'>{row.original.username}</span>
            <span className='text-muted-foreground font-mono text-xs'>
              #{row.original.user_id}
            </span>
          </div>
        ),
      },
      ...baseColumns,
      {
        id: 'actions',
        header: t('Actions'),
        meta: { pinned: 'right' },
        cell: ({ row }) =>
          row.original.status === 'pending' ? (
            <div className='flex gap-2'>
              <Button
                size='sm'
                onClick={() => setPending({ action: 'pay', row: row.original })}
              >
                {t('Mark as paid')}
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() =>
                  setPending({ action: 'reject', row: row.original })
                }
              >
                {t('Reject')}
              </Button>
            </div>
          ) : null,
      },
    ],
    [t, baseColumns]
  )

  const paged = usePagedTable({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.admin, 'withdrawals'],
    fetchPage: (params, filters) =>
      getAdminWithdrawals({
        ...params,
        status: singleFilterValue(filters.columnFilters, 'status'),
        user_id: parseIdFilter(filters.globalFilter),
      }),
    columns,
    getRowId: (row) => String(row.id),
    initialColumnFilters: [{ id: 'status', value: ['pending'] }],
  })

  const mutation = useMutation({
    mutationFn: async (input: PendingAction & { remark: string }) =>
      requireServerSuccess(
        await processWithdrawal(input.row.id, input.action, input.remark)
      ),
    onSuccess: async (response) => {
      toast.success(getServerMessage(response) || t('Operation successful'))
      setPending(null)
      await queryClient.invalidateQueries({
        queryKey: TAPPO_REBATE_QUERY_KEYS.admin,
      })
    },
  })

  const statusOptions = (
    Object.keys(WITHDRAWAL_STATUSES) as WithdrawalStatus[]
  ).map((status) => ({
    label: t(WITHDRAWAL_STATUSES[status].labelKey),
    value: status,
  }))

  const isPay = pending?.action === 'pay'

  return (
    <>
      <DataTablePage
        table={paged.table}
        columns={columns}
        isLoading={paged.isLoading}
        isFetching={paged.isFetching}
        paginationInFooter={false}
        toolbarProps={{
          searchPlaceholder: t('Filter by user ID...'),
          searchDebounceMs: 500,
          filters: [
            {
              columnId: 'status',
              title: t('Status'),
              options: statusOptions,
              singleSelect: true,
            },
          ],
        }}
        emptyTitle={t('No withdrawal requests')}
        emptyDescription={t('Withdrawal requests from users appear here.')}
        skeletonKeyPrefix='tappo-admin-withdrawals-skeleton'
      />

      <RemarkConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title={isPay ? t('Mark as paid') : t('Reject withdrawal')}
        desc={
          isPay
            ? t(
                'Confirm that you have paid this request offline. This cannot be undone.'
              )
            : t(
                'The amount is returned to the available rewards of this user. This cannot be undone.'
              )
        }
        confirmText={isPay ? t('Mark as paid') : t('Reject')}
        remarkLabel={
          isPay ? t('Remark or transaction number') : t('Rejection reason')
        }
        remarkRequired={!isPay}
        destructive={!isPay}
        isLoading={mutation.isPending}
        onConfirm={(remark) => {
          if (pending) mutation.mutate({ ...pending, remark })
        }}
      />
    </>
  )
}
