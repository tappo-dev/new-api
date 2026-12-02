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
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {
  formatQuota,
  parseQuotaFromDollars,
  quotaUnitsToDollars,
} from '@/lib/format'
import {
  getServerMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'

import { createWithdrawal } from '../../api'
import { TAPPO_REBATE_QUERY_KEYS } from '../../constants'

interface WithdrawDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  availableQuota: number
  minQuota: number
  accountName: string
  accountNo: string
  onEditAccount: () => void
  /** Called after the server accepts the request. */
  onSubmitted?: () => void
}

export function WithdrawDialog(props: WithdrawDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState(0)
  const withdrawQuota = parseQuotaFromDollars(amount)
  const belowMinimum = withdrawQuota < Math.max(props.minQuota, 1)
  const aboveAvailable = withdrawQuota > props.availableQuota
  const canSubmit = Number.isFinite(amount) && !belowMinimum && !aboveAvailable

  const open = props.open
  const availableQuota = props.availableQuota
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAmount(quotaUnitsToDollars(availableQuota))
    }
  }, [open, availableQuota])

  const mutation = useMutation({
    mutationFn: async (quota: number) =>
      requireServerSuccess(await createWithdrawal({ quota })),
    onSuccess: async (response) => {
      toast.success(
        getServerMessage(response) || t('Withdrawal request submitted')
      )
      await queryClient.invalidateQueries({
        queryKey: TAPPO_REBATE_QUERY_KEYS.all,
      })
      props.onOpenChange(false)
      props.onSubmitted?.()
    },
  })

  let amountError = ''
  if (amount > 0 && belowMinimum) {
    amountError = t('Minimum withdrawal amount is {{min}}', {
      min: formatQuota(props.minQuota),
    })
  } else if (aboveAvailable) {
    amountError = t('Invitation quota is insufficient!')
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('Withdraw rewards')}
      description={t(
        'The amount is deducted from your available rewards when you submit, and returned if the request is rejected.'
      )}
      contentClassName='max-sm:w-[calc(100vw-1.5rem)] sm:max-w-md'
      contentHeight='auto'
      footerClassName='grid grid-cols-2 gap-2 sm:flex'
      footer={
        <>
          <Button
            variant='outline'
            onClick={() => props.onOpenChange(false)}
            disabled={mutation.isPending}
          >
            {t('Cancel')}
          </Button>
          <Button
            onClick={() => mutation.mutate(withdrawQuota)}
            disabled={mutation.isPending || !canSubmit}
          >
            {mutation.isPending && <Spinner data-icon='inline-start' />}
            {t('Submit request')}
          </Button>
        </>
      }
    >
      <div className='flex flex-col gap-5 py-2'>
        <div className='flex flex-col gap-1'>
          <span className='text-muted-foreground text-xs font-medium tracking-wider uppercase'>
            {t('Available rewards')}
          </span>
          <span className='font-mono text-2xl font-semibold tabular-nums'>
            {formatQuota(props.availableQuota)}
          </span>
        </div>

        <Field data-invalid={amountError !== '' || undefined}>
          <FieldLabel htmlFor='tappo-withdraw-amount'>
            {t('Withdrawal amount')}
          </FieldLabel>
          <Input
            id='tappo-withdraw-amount'
            type='number'
            inputMode='decimal'
            value={amount}
            min={0}
            onChange={(event) => setAmount(Number(event.target.value))}
            aria-invalid={amountError !== '' || undefined}
            className='font-mono text-lg'
          />
          <FieldDescription>
            {amountError ||
              t('Minimum withdrawal amount is {{min}}', {
                min: formatQuota(props.minQuota),
              })}
          </FieldDescription>
        </Field>

        <div className='flex items-start justify-between gap-3 rounded-lg border p-3'>
          <div className='flex min-w-0 flex-col gap-0.5 text-sm'>
            <span className='text-muted-foreground text-xs'>
              {t('Alipay account')}
            </span>
            <span className='font-medium'>{props.accountName}</span>
            <span className='text-muted-foreground font-mono text-xs break-all'>
              {props.accountNo}
            </span>
          </div>
          <Button variant='outline' size='sm' onClick={props.onEditAccount}>
            {t('Change')}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
