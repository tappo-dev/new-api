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
import { useTranslation } from 'react-i18next'

import { DataTablePage } from '@/components/data-table'

import { getSelfWithdrawals } from '../api'
import { TAPPO_REBATE_QUERY_KEYS } from '../constants'
import { usePagedTable } from '../hooks/use-paged-table'
import { useWithdrawalBaseColumns } from '../hooks/use-withdrawal-columns'
import type { Withdrawal } from '../types'

export function WithdrawalsTable() {
  const { t } = useTranslation()
  const columns = useWithdrawalBaseColumns<Withdrawal>()
  const paged = usePagedTable({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.all, 'withdrawals'],
    fetchPage: getSelfWithdrawals,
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
      emptyTitle={t('No withdrawal requests')}
      emptyDescription={t(
        'Withdraw your available rewards from the Invitation Rewards page.'
      )}
      skeletonKeyPrefix='tappo-withdrawals-skeleton'
    />
  )
}
