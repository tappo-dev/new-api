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
import type { TFunction } from 'i18next'

import { formatNumber, formatQuota } from '@/lib/format'

import type { RebateRules } from '../types'

const SECONDS_PER_DAY = 24 * 60 * 60

/** Formats a rate in basis points (1000 = 10%) as a percentage string. */
export function formatRateBps(bps: number, locale?: string): string {
  return `${formatNumber(bps / 100, locale)}%`
}

/** Whole days until a unix timestamp, rounded up and never negative. */
export function daysUntil(timestamp: number, nowSeconds: number): number {
  return Math.max(0, Math.ceil((timestamp - nowSeconds) / SECONDS_PER_DAY))
}

/**
 * The reward rules shown to inviters. They follow the administrator's rebate
 * settings, so the text changes whenever the settings change.
 */
export function buildRewardRules(
  rules: RebateRules,
  rateBps: number,
  t: TFunction,
  locale?: string
): string[] {
  const lines = [
    t(
      'Invite friends to sign up. Each time a friend tops up, you earn {{rate}} of the top-up as a rebate',
      { rate: formatRateBps(rateBps, locale) }
    ),
  ]
  if (rules.valid_days > 0) {
    lines.push(
      t(
        'Only top-ups made within {{days}} days after your friend signs up earn rebates',
        { days: rules.valid_days }
      )
    )
  }
  if (rules.pending_days > 0) {
    lines.push(
      t(
        'Rebates stay pending first and become available within {{days}} days',
        { days: rules.pending_days }
      )
    )
  } else {
    lines.push(t('Rebates become available shortly after your friend tops up'))
  }
  if (rules.early_release_percent > 0) {
    lines.push(
      t(
        'A rebate becomes available early once your friend spends {{percent}} of that top-up',
        { percent: `${formatNumber(rules.early_release_percent, locale)}%` }
      )
    )
  }
  lines.push(t('Transfer rewards to your account balance at any time'))
  if (rules.withdraw_enabled) {
    lines.push(
      rules.min_withdraw_quota > 0
        ? t('Withdraw rewards to Alipay, minimum {{amount}} per withdrawal', {
            amount: formatQuota(rules.min_withdraw_quota),
          })
        : t('Withdraw rewards directly to Alipay')
    )
  }
  lines.push(t('The more friends you invite, the more rewards you earn'))
  return lines
}
