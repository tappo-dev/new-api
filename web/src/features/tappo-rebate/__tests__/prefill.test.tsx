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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { RebateSettingsForm } from '../components/admin/rebate-settings-form'
import { WithdrawAccountDialog } from '../components/dialogs/withdraw-account-dialog'

function withQueryClient(children: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('forms prefilled from saved values', () => {
  it('shows the saved rebate settings once they load', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        success: true,
        data: {
          enabled: true,
          rate_percent: 12.5,
          pending_days: 30,
          early_release_percent: 60,
          valid_days: 7,
          withdraw_enabled: true,
          min_withdraw_quota: 50_000_000,
        },
      },
    })
    render(withQueryClient(<RebateSettingsForm />))

    expect(await screen.findByLabelText('Global rebate rate (%)')).toHaveValue(
      12.5
    )
    expect(screen.getByLabelText('Pending days')).toHaveValue(30)
    expect(screen.getByLabelText('Rebate validity (days)')).toHaveValue(7)
    // 50,000,000 quota at the default 500,000 quota per USD.
    expect(screen.getByLabelText('Minimum withdrawal amount')).toHaveValue(100)
    expect(
      screen.getByRole('switch', { name: 'Enable invitation rebates' })
    ).toBeChecked()
  })

  it('opens the withdrawal account dialog with the account loaded after mount', () => {
    // The rewards page mounts the dialog closed before the overview loads,
    // then opens it with the saved account.
    const { rerender } = render(
      withQueryClient(
        <WithdrawAccountDialog
          open={false}
          onOpenChange={vi.fn()}
          defaultValues={{ alipay_name: '', alipay_account: '' }}
        />
      )
    )
    rerender(
      withQueryClient(
        <WithdrawAccountDialog
          open
          onOpenChange={vi.fn()}
          defaultValues={{ alipay_name: '张三', alipay_account: '13800000000' }}
        />
      )
    )

    expect(screen.getByLabelText('Real name')).toHaveValue('张三')
    expect(screen.getByLabelText('Alipay account')).toHaveValue('13800000000')
  })
})
