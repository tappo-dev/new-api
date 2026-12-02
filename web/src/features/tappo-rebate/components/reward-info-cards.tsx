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
import { BadgePercent, ScrollText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Skeleton } from '@/components/ui/skeleton'
import { TitledCard } from '@/components/ui/titled-card'
import { toIntlLocale } from '@/i18n/languages'

import { buildRewardRules, formatRateBps } from '../lib/reward-rules'
import type { RebateRules } from '../types'

interface RewardInfoCardsProps {
  rateBps?: number
  rules?: RebateRules
  loading?: boolean
}

/** The inviter's current rebate rate and the rules built from the settings. */
export function RewardInfoCards(props: RewardInfoCardsProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const ready = !props.loading && props.rules && props.rateBps !== undefined

  return (
    <div className='flex flex-col gap-4'>
      <TitledCard
        title={t('Current rebate rate')}
        icon={<BadgePercent />}
        iconTone='success'
        disableHoverEffect
        contentClassName='p-3 sm:p-5'
      >
        {ready ? (
          <div className='font-mono text-3xl font-bold tabular-nums'>
            {formatRateBps(props.rateBps ?? 0, locale)}
          </div>
        ) : (
          <Skeleton className='h-9 w-24' />
        )}
      </TitledCard>

      <TitledCard
        title={t('Reward rules')}
        icon={<ScrollText />}
        iconTone='info'
        disableHoverEffect
        contentClassName='p-3 sm:p-5'
      >
        {ready && props.rules ? (
          <ol className='text-muted-foreground flex list-decimal flex-col gap-2 pl-5 text-sm'>
            {buildRewardRules(props.rules, props.rateBps ?? 0, t, locale).map(
              (line) => (
                <li key={line}>{line}</li>
              )
            )}
          </ol>
        ) : (
          <div className='flex flex-col gap-2'>
            <Skeleton className='h-4 w-full' />
            <Skeleton className='h-4 w-5/6' />
            <Skeleton className='h-4 w-2/3' />
          </div>
        )}
      </TitledCard>
    </div>
  )
}
