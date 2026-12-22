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
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { Wallet } from '..'

afterEach(() => {
  vi.restoreAllMocks()
})

it('opens history when requested on an already loaded wallet', async () => {
  const client = new QueryClient()
  client.setQueryData(['status'], { tappo_rebate_enabled: true })
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: {
      success: true,
      data: url === '/api/user/self' ? { request_count: 317 } : null,
    },
  }))
  const view = render(<Wallet />, {
    wrapper: (props) => (
      <QueryClientProvider client={client}>
        {props.children}
      </QueryClientProvider>
    ),
  })
  expect(await screen.findByText('317')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
  view.rerender(<Wallet initialShowHistory />)
  expect(await screen.findByRole('dialog')).toBeVisible()
})
