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
import { cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { useSidebarData } from '@/hooks/use-sidebar-data'

afterEach(() => {
  cleanup()
})

function navItemUrls(status: Record<string, unknown>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], status)
  function Wrapper(props: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        {props.children}
      </QueryClientProvider>
    )
  }
  const { result } = renderHook(() => useSidebarData(), { wrapper: Wrapper })
  const urlsOf = (groupId: string) =>
    result.current.navGroups
      .find((group) => group.id === groupId)
      ?.items.map((item) => ('url' in item ? String(item.url) : ''))
  return { personal: urlsOf('personal'), admin: urlsOf('admin') }
}

describe('invitation rebate sidebar entries', () => {
  it('shows the user pages only when rebates are enabled', () => {
    expect(navItemUrls({ tappo_rebate_enabled: true }).personal).toEqual(
      expect.arrayContaining(['/tappo-rewards', '/tappo-withdrawals'])
    )
    expect(navItemUrls({ tappo_rebate_enabled: false }).personal).not.toEqual(
      expect.arrayContaining(['/tappo-rewards'])
    )
    expect(navItemUrls({}).personal).not.toEqual(
      expect.arrayContaining(['/tappo-withdrawals'])
    )
  })

  it('always lists rebate management for administrators to turn it on', () => {
    expect(navItemUrls({ tappo_rebate_enabled: false }).admin).toContain(
      '/tappo-rebate-admin'
    )
  })
})
