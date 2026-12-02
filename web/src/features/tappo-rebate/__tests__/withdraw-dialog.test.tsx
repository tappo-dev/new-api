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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { WithdrawDialog } from '../components/dialogs/withdraw-dialog'

// The default currency config displays quota in USD at 500,000 quota per $1.
const QUOTA_PER_USD = 500_000

function renderDialog(onOpenChange = vi.fn(), onSubmitted = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <WithdrawDialog
        open
        onOpenChange={onOpenChange}
        availableQuota={150 * QUOTA_PER_USD}
        minQuota={100 * QUOTA_PER_USD}
        accountName='张三'
        accountNo='13800000000'
        onEditAccount={vi.fn()}
        onSubmitted={onSubmitted}
      />
    </QueryClientProvider>
  )
  return { onOpenChange, onSubmitted }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('WithdrawDialog', () => {
  it('prefills the available rewards and shows the payout account', () => {
    renderDialog()
    expect(screen.getByLabelText('Withdrawal amount')).toHaveValue(150)
    expect(screen.getByText('张三')).toBeVisible()
    expect(screen.getByText('13800000000')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Submit request' })).toBeEnabled()
  })

  it.each([
    { amount: '50', message: /^Minimum withdrawal amount is/ },
    { amount: '200', message: /^Invitation quota is insufficient!$/ },
  ])('blocks submitting $amount and explains why', async (testCase) => {
    const user = userEvent.setup()
    renderDialog()
    const input = screen.getByLabelText('Withdrawal amount')
    await user.clear(input)
    await user.type(input, testCase.amount)

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText(testCase.message)).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Submit request' })
    ).toBeDisabled()
  })

  it('submits the amount as quota, closes and reports success after the server accepts it', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({
      data: { success: true, message: 'Withdrawal request submitted' },
    })
    const user = userEvent.setup()
    const { onOpenChange, onSubmitted } = renderDialog()
    const input = screen.getByLabelText('Withdrawal amount')
    await user.clear(input)
    await user.type(input, '120')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(onSubmitted).toHaveBeenCalledOnce()
    expect(post).toHaveBeenCalledWith('/api/tappo/rebate/withdrawals', {
      quota: 120 * QUOTA_PER_USD,
    })
  })

  it('stays open when the server rejects the request', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({
      data: {
        success: false,
        message: 'You already have a withdrawal request under review',
      },
    })
    const user = userEvent.setup()
    const { onOpenChange, onSubmitted } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Submit request' })
      ).toBeEnabled()
    )
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    expect(onSubmitted).not.toHaveBeenCalled()
  })
})
