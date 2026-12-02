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
import { z } from 'zod'

// Messages are i18n keys; FormMessage translates them.
export const withdrawAccountSchema = z.object({
  alipay_name: z
    .string()
    .trim()
    .min(1, 'Please enter the real name')
    .max(64, 'Real name or account is too long'),
  alipay_account: z
    .string()
    .trim()
    .min(1, 'Please enter the Alipay account')
    .max(128, 'Real name or account is too long'),
})

export type WithdrawAccountValues = z.infer<typeof withdrawAccountSchema>

// At most two decimals, matching the basis-point precision the server stores.
const percentField = (message: string) =>
  z.coerce
    .number(message)
    .min(0, message)
    .max(100, message)
    .refine(
      (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
      message
    )

const daysField = (max: number) =>
  z.coerce
    .number('Invalid number of days')
    .int('Invalid number of days')
    .min(0, 'Invalid number of days')
    .max(max, 'Invalid number of days')

export const rebateSettingsSchema = z.object({
  enabled: z.boolean(),
  rate_percent: percentField('Rebate rate must be between 0 and 100').refine(
    (value) => value > 0,
    'Rebate rate must be between 0 and 100'
  ),
  pending_days: daysField(3650),
  early_release_percent: percentField(
    'Early release percentage must be between 0 and 100'
  ),
  valid_days: daysField(36500),
  withdraw_enabled: z.boolean(),
  /** Display-currency amount; converted to quota on submit. */
  min_withdraw_amount: z.coerce
    .number('Invalid amount')
    .min(0, 'Invalid amount'),
})

export type RebateSettingsValues = z.infer<typeof rebateSettingsSchema>
