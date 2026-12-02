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
// tappo: 邀请返佣（二开），接口见 controller/tappo_rebate.go

export interface ApiResponse<T = unknown> {
  success: boolean
  message?: string
  data?: T
}

export interface PageData<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface PageParams {
  p: number
  page_size: number
}

export interface RebateOverview {
  aff_quota: number
  aff_history_quota: number
  /** Users who signed up with this inviter's link. */
  invitee_count: number
  pending_quota: number
  /** Unix seconds of the earliest pending rebate; 0 when nothing is pending. */
  next_release_at: number
  /** Effective rebate rate in basis points (1000 = 10%). */
  rate_bps: number
  alipay_name: string
  alipay_account: string
  has_pending_withdrawal: boolean
}

export interface RebateRules {
  pending_days: number
  early_release_percent: number
  valid_days: number
  withdraw_enabled: boolean
  min_withdraw_quota: number
  payment_compliance_confirmed: boolean
}

export interface RebateOverviewData {
  overview: RebateOverview
  rules: RebateRules
}

export type RebateStatus = 'pending' | 'released' | 'cancelled'

export interface Invitee {
  username: string
  created_at: number
  /** 0 when the invitee has not topped up yet. */
  first_top_up_at: number
  rebate_quota: number
}

export interface SelfRebate {
  id: number
  invitee_username: string
  rebate_quota: number
  rate_bps: number
  status: RebateStatus
  release_reason: string
  created_at: number
  release_at: number
  released_at: number
}

export type WithdrawalStatus = 'pending' | 'paid' | 'rejected'

export interface Withdrawal {
  id: number
  user_id: number
  quota: number
  method: string
  account_name: string
  account_no: string
  status: WithdrawalStatus
  remark: string
  admin_id: number
  created_at: number
  processed_at: number
}

export interface AdminWithdrawal extends Withdrawal {
  username: string
}

export interface AdminRebate {
  id: number
  top_up_id: number
  trade_no: string
  inviter_id: number
  invitee_id: number
  base_quota: number
  rate_bps: number
  rebate_quota: number
  status: RebateStatus
  release_at: number
  released_at: number
  release_reason: string
  cancelled_at: number
  cancel_reason: string
  created_at: number
  inviter_username: string
  invitee_username: string
}

export interface RateProfile {
  user_id: number
  username: string
  rate_bps: number | null
  updated_at: number
}

export interface RebateSetting {
  enabled: boolean
  rate_percent: number
  pending_days: number
  early_release_percent: number
  valid_days: number
  withdraw_enabled: boolean
  min_withdraw_quota: number
}

export interface AdminRebateFilter extends PageParams {
  inviter_id?: number
  invitee_id?: number
  status?: string
}

export interface AdminWithdrawalFilter extends PageParams {
  user_id?: number
  status?: string
}
