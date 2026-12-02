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
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type {
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
  Updater,
} from '@tanstack/react-table'
import { useState } from 'react'

import { useDataTable } from '@/components/data-table'
import { requireServerSuccess } from '@/lib/server-error-message'

import { DEFAULT_PAGE_SIZE } from '../constants'
import type { ApiResponse, PageData, PageParams } from '../types'

export interface PagedTableFilters {
  columnFilters: ColumnFiltersState
  globalFilter: string
}

interface UsePagedTableOptions<TData> {
  /** Base query key; the page and filters are appended. */
  queryKey: readonly unknown[]
  fetchPage: (
    params: PageParams,
    filters: PagedTableFilters
  ) => Promise<ApiResponse<PageData<TData>>>
  columns: ColumnDef<TData, unknown>[]
  getRowId: (row: TData) => string
  initialColumnFilters?: ColumnFiltersState
}

/**
 * A server-paginated table whose page and filters live in local state, so
 * several tables can share one page (for example inside tabs) without
 * competing for URL search params. Changing a filter returns to the first page.
 */
export function usePagedTable<TData>(options: UsePagedTableOptions<TData>) {
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  })
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(
    options.initialColumnFilters ?? []
  )
  const [globalFilter, setGlobalFilter] = useState('')

  const resetPage = () =>
    setPagination((current) => ({ ...current, pageIndex: 0 }))

  const query = useQuery({
    queryKey: [
      ...options.queryKey,
      pagination.pageIndex,
      pagination.pageSize,
      columnFilters,
      globalFilter,
    ],
    queryFn: async () => {
      const response = requireServerSuccess(
        await options.fetchPage(
          { p: pagination.pageIndex + 1, page_size: pagination.pageSize },
          { columnFilters, globalFilter }
        )
      )
      return {
        items: response.data?.items ?? [],
        total: response.data?.total ?? 0,
      }
    },
    placeholderData: keepPreviousData,
  })

  const { table } = useDataTable({
    data: query.data?.items ?? [],
    columns: options.columns,
    getRowId: options.getRowId,
    pagination,
    onPaginationChange: setPagination,
    columnFilters,
    onColumnFiltersChange: (updater: Updater<ColumnFiltersState>) => {
      setColumnFilters(updater)
      resetPage()
    },
    globalFilter,
    onGlobalFilterChange: (updater: Updater<string>) => {
      setGlobalFilter(updater)
      resetPage()
    },
    manualPagination: true,
    manualFiltering: true,
    totalCount: query.data?.total ?? 0,
    ensurePageInRange: (pageCount) => {
      setPagination((current) =>
        pageCount > 0 && current.pageIndex >= pageCount
          ? { ...current, pageIndex: pageCount - 1 }
          : current
      )
    },
  })

  return {
    table,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    resetPage,
  }
}

/** The selected value of a single-select column filter, or '' when unset. */
export function singleFilterValue(
  columnFilters: ColumnFiltersState,
  columnId: string
): string {
  const value = columnFilters.find((filter) => filter.id === columnId)?.value
  if (Array.isArray(value)) return String(value[0] ?? '')
  return typeof value === 'string' ? value : ''
}

/** A positive integer ID typed into a search box, or undefined. */
export function parseIdFilter(value: string): number | undefined {
  const id = Number(value.trim())
  return Number.isInteger(id) && id > 0 ? id : undefined
}
