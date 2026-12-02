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
import { createInstance } from 'i18next'
import { beforeEach, describe, expect, it } from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'

import { buildRewardRules, daysUntil, formatRateBps } from '../lib/reward-rules'
import type { RebateRules } from '../types'

const i18n = createInstance()

beforeEach(async () => {
  await i18n.init({
    lng: 'en',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en, zh },
    interpolation: { escapeValue: false },
  })
})

const defaultRules: RebateRules = {
  pending_days: 30,
  early_release_percent: 60,
  valid_days: 0,
  withdraw_enabled: true,
  min_withdraw_quota: 0,
  payment_compliance_confirmed: true,
}

describe('buildRewardRules', () => {
  it('describes the default settings with rate, pending period and early release', () => {
    expect(buildRewardRules(defaultRules, 1000, i18n.t)).toEqual([
      'Invite friends to sign up. Each time a friend tops up, you earn 10% of the top-up as a rebate',
      'Rebates stay pending first and become available within 30 days',
      'A rebate becomes available early once your friend spends 60% of that top-up',
      'Transfer rewards to your account balance at any time',
      'Withdraw rewards directly to Alipay',
      'The more friends you invite, the more rewards you earn',
    ])
  })

  it('adds the validity window when valid days are set', () => {
    const lines = buildRewardRules(
      { ...defaultRules, valid_days: 90 },
      1000,
      i18n.t
    )
    expect(lines).toContain(
      'Only top-ups made within 90 days after your friend signs up earn rebates'
    )
  })

  it('drops the early release line and the pending period when both are off', () => {
    const lines = buildRewardRules(
      { ...defaultRules, pending_days: 0, early_release_percent: 0 },
      1000,
      i18n.t
    )
    expect(lines).toContain(
      'Rebates become available shortly after your friend tops up'
    )
    expect(lines.some((line) => line.includes('early'))).toBe(false)
  })

  it('mentions the withdrawal minimum only when withdrawals are allowed', () => {
    const withMinimum = buildRewardRules(
      { ...defaultRules, min_withdraw_quota: 50_000_000 },
      1000,
      i18n.t
    )
    expect(
      withMinimum.some((line) =>
        line.startsWith('Withdraw rewards to Alipay, minimum ')
      )
    ).toBe(true)

    const withoutWithdrawal = buildRewardRules(
      { ...defaultRules, withdraw_enabled: false },
      1000,
      i18n.t
    )
    expect(withoutWithdrawal.some((line) => line.includes('Alipay'))).toBe(
      false
    )
  })

  it('follows the member rate and renders the configured wording in Chinese', async () => {
    await i18n.changeLanguage('zh')
    const lines = buildRewardRules(defaultRules, 1250, i18n.t)
    expect(lines[0]).toBe(
      '邀请好友注册，好友每次充值后您可获得充值金额 12.5% 的返佣'
    )
    expect(lines[1]).toBe(
      '好友充值后返佣先进入待到账，最晚 30 天后转入待使用收益'
    )
  })
})

describe('rate and countdown helpers', () => {
  it('formats basis points as a percentage without trailing zeros', () => {
    expect(formatRateBps(1000, 'en')).toBe('10%')
    expect(formatRateBps(1250, 'en')).toBe('12.5%')
    expect(formatRateBps(5, 'en')).toBe('0.05%')
  })

  it('rounds the remaining days up and never returns a negative count', () => {
    const now = 1_000_000
    expect(daysUntil(now + 1, now)).toBe(1)
    expect(daysUntil(now + 2 * 86400, now)).toBe(2)
    expect(daysUntil(now - 10, now)).toBe(0)
  })
})
