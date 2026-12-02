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
import { createFileRoute, redirect } from '@tanstack/react-router'

import { TappoWithdrawalsPage } from '@/features/tappo-rebate/withdrawals-page'
import { statusQueryOptions } from '@/lib/status-query'

// tappo: 邀请返佣「提现申请」页，返佣未启用时不可访问
export const Route = createFileRoute('/_authenticated/tappo-withdrawals/')({
  beforeLoad: async ({ context }) => {
    const status = await context.queryClient
      .fetchQuery(statusQueryOptions)
      .catch(() => null)
    if (status?.tappo_rebate_enabled !== true) {
      throw redirect({ to: '/wallet' })
    }
  },
  component: TappoWithdrawalsPage,
})
