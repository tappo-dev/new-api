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
import { Link2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { TitledCard } from '@/components/ui/titled-card'

interface InviteLinkCardProps {
  link: string
  loading?: boolean
}

export function InviteLinkCard(props: InviteLinkCardProps) {
  const { t } = useTranslation()
  return (
    <TitledCard
      title={t('Invitation link')}
      description={t(
        'Share this link. Friends who sign up through it become your invitees.'
      )}
      icon={<Link2 />}
      iconTone='primary'
      disableHoverEffect
      contentClassName='p-3 sm:p-5'
    >
      {props.loading ? (
        <Skeleton className='h-9 w-full' />
      ) : (
        <div className='flex items-center gap-2'>
          <Input
            value={props.link}
            readOnly
            aria-label={t('Invitation link')}
            className='h-9 min-w-0 flex-1 font-mono text-xs'
          />
          <CopyButton
            value={props.link}
            variant='outline'
            className='size-9 shrink-0'
            iconClassName='size-4'
            tooltip={t('Copy referral link')}
            aria-label={t('Copy referral link')}
          />
        </div>
      )}
    </TitledCard>
  )
}
