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
import { Clock, Gift, PiggyBank, TrendingUp, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatQuota } from '@/lib/format'

import { daysUntil } from '../lib/reward-rules'
import type { RebateOverview } from '../types'

interface RewardsStatsProps {
  overview?: RebateOverview
  updatedAt: number
  loading?: boolean
  withdrawEnabled: boolean
  complianceConfirmed: boolean
  onWithdraw: () => void
  onTransfer: () => void
}

export function RewardsStats(props: RewardsStatsProps) {
  const { t } = useTranslation()
  const overview = props.overview
  const availableQuota = overview?.aff_quota ?? 0

  let pendingHint = t('Nothing pending')
  if (overview && overview.next_release_at > 0) {
    const days = daysUntil(overview.next_release_at, props.updatedAt / 1000)
    pendingHint =
      days > 0
        ? t('Next credit in {{days}} days', { days })
        : t('Crediting soon')
  }

  const stats: {
    label: string
    value: string
    hint: string
    icon: typeof Gift
    tone: IconBadgeTone
  }[] = [
    {
      label: t('Available rewards'),
      value: formatQuota(availableQuota),
      hint: t('Can be withdrawn or transferred'),
      icon: PiggyBank,
      tone: 'success',
    },
    {
      label: t('Pending release'),
      value: formatQuota(overview?.pending_quota ?? 0),
      hint: pendingHint,
      icon: Clock,
      tone: 'warning',
    },
    {
      label: t('Total earnings'),
      value: formatQuota(overview?.aff_history_quota ?? 0),
      hint: t('All rewards earned so far'),
      icon: TrendingUp,
      tone: 'info',
    },
    {
      label: t('Invited friends'),
      value: String(overview?.invitee_count ?? 0),
      hint: t('Friends who signed up with your link'),
      icon: Users,
      tone: 'chart-4',
    },
  ]

  return (
    <Card data-card-hover='false' className='py-0'>
      <CardContent className='flex flex-col gap-4 p-4 sm:p-5'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex min-w-0 items-center gap-2.5'>
            <IconBadge tone='chart-3'>
              <Gift />
            </IconBadge>
            <div className='min-w-0'>
              <h2 className='truncate text-sm font-semibold'>
                {t('Invitation Rewards')}
              </h2>
              <p className='text-muted-foreground text-xs'>
                {t('Invite friends to earn extra rewards')}
              </p>
            </div>
          </div>
          <div className='grid grid-cols-2 gap-2 sm:flex'>
            {props.withdrawEnabled && (
              <Button
                variant='outline'
                onClick={props.onWithdraw}
                disabled={props.loading || !props.complianceConfirmed}
              >
                {t('Withdraw')}
              </Button>
            )}
            <Button
              onClick={props.onTransfer}
              disabled={
                props.loading ||
                !props.complianceConfirmed ||
                availableQuota <= 0
              }
            >
              {t('Transfer to Balance')}
            </Button>
          </div>
        </div>

        <div className='grid grid-cols-2 rounded-lg border md:grid-cols-4 md:divide-x'>
          {stats.map((item) => (
            <div key={item.label} className='min-w-0 px-3 py-3 sm:px-5 sm:py-4'>
              <div className='flex items-center gap-2'>
                <IconBadge tone={item.tone} size='stat'>
                  <item.icon />
                </IconBadge>
                <div className='text-muted-foreground truncate text-xs font-medium tracking-wider uppercase'>
                  {item.label}
                </div>
              </div>
              {props.loading ? (
                <Skeleton className='mt-2 h-7 w-24' />
              ) : (
                <div className='text-foreground mt-2 font-mono text-lg font-bold tracking-tight break-all tabular-nums sm:text-2xl'>
                  {item.value}
                </div>
              )}
              <div className='text-muted-foreground mt-1 text-xs'>
                {item.hint}
              </div>
            </div>
          ))}
        </div>

        {!props.complianceConfirmed && (
          <p className='text-muted-foreground text-xs'>
            {t(
              'Referral reward transfer is disabled until the administrator confirms compliance terms.'
            )}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
