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
import { api } from '@/lib/api'

import type {
  AdminRebate,
  AdminRebateFilter,
  AdminWithdrawal,
  AdminWithdrawalFilter,
  ApiResponse,
  Invitee,
  PageData,
  PageParams,
  RateProfile,
  RebateOverviewData,
  RebateSetting,
  SelfRebate,
  Withdrawal,
} from './types'

const BASE = '/api/tappo/rebate'

// ============================================================================
// User APIs
// ============================================================================

export async function getRebateOverview(): Promise<
  ApiResponse<RebateOverviewData>
> {
  const res = await api.get(`${BASE}/overview`)
  return res.data
}

export async function getInvitees(
  params: PageParams
): Promise<ApiResponse<PageData<Invitee>>> {
  const res = await api.get(`${BASE}/invitees`, { params })
  return res.data
}

export async function getSelfRebates(
  params: PageParams
): Promise<ApiResponse<PageData<SelfRebate>>> {
  const res = await api.get(`${BASE}/records`, { params })
  return res.data
}

export async function getSelfWithdrawals(
  params: PageParams
): Promise<ApiResponse<PageData<Withdrawal>>> {
  const res = await api.get(`${BASE}/withdrawals`, { params })
  return res.data
}

export async function updateWithdrawAccount(body: {
  alipay_name: string
  alipay_account: string
}): Promise<ApiResponse> {
  const res = await api.put(`${BASE}/withdraw_account`, body)
  return res.data
}

export async function createWithdrawal(body: {
  quota: number
}): Promise<ApiResponse<Withdrawal>> {
  const res = await api.post(`${BASE}/withdrawals`, body)
  return res.data
}

// ============================================================================
// Admin APIs
// ============================================================================

export async function getRebateSetting(): Promise<ApiResponse<RebateSetting>> {
  const res = await api.get(`${BASE}/admin/setting`)
  return res.data
}

export async function updateRebateSetting(
  body: RebateSetting
): Promise<ApiResponse<RebateSetting>> {
  const res = await api.put(`${BASE}/admin/setting`, body)
  return res.data
}

export async function getAdminRebates(
  params: AdminRebateFilter
): Promise<ApiResponse<PageData<AdminRebate>>> {
  const res = await api.get(`${BASE}/admin/records`, { params })
  return res.data
}

export async function cancelRebate(
  id: number,
  remark: string
): Promise<ApiResponse> {
  const res = await api.post(`${BASE}/admin/records/${id}/cancel`, { remark })
  return res.data
}

export async function getAdminWithdrawals(
  params: AdminWithdrawalFilter
): Promise<ApiResponse<PageData<AdminWithdrawal>>> {
  const res = await api.get(`${BASE}/admin/withdrawals`, { params })
  return res.data
}

export async function processWithdrawal(
  id: number,
  action: 'pay' | 'reject',
  remark: string
): Promise<ApiResponse> {
  const res = await api.post(`${BASE}/admin/withdrawals/${id}/${action}`, {
    remark,
  })
  return res.data
}

export async function getRateProfiles(
  params: PageParams
): Promise<ApiResponse<PageData<RateProfile>>> {
  const res = await api.get(`${BASE}/admin/rates`, { params })
  return res.data
}

export async function updateUserRate(
  userId: number,
  ratePercent: number | null
): Promise<ApiResponse> {
  const res = await api.put(`${BASE}/admin/rates/${userId}`, {
    rate_percent: ratePercent,
  })
  return res.data
}
