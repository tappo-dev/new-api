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
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {
  getServerMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'

import { updateWithdrawAccount } from '../../api'
import { TAPPO_REBATE_QUERY_KEYS } from '../../constants'
import {
  type WithdrawAccountValues,
  withdrawAccountSchema,
} from '../../lib/schemas'

const FORM_ID = 'tappo-withdraw-account-form'

interface WithdrawAccountDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultValues: WithdrawAccountValues
  onSaved?: () => void
}

export function WithdrawAccountDialog(props: WithdrawAccountDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const form = useForm<WithdrawAccountValues>({
    resolver: zodResolver(withdrawAccountSchema),
    defaultValues: props.defaultValues,
  })

  const reset = form.reset
  const open = props.open
  const defaultName = props.defaultValues.alipay_name
  const defaultAccount = props.defaultValues.alipay_account
  useEffect(() => {
    if (open) {
      reset({ alipay_name: defaultName, alipay_account: defaultAccount })
    }
  }, [open, reset, defaultName, defaultAccount])

  const mutation = useMutation({
    mutationFn: async (values: WithdrawAccountValues) =>
      requireServerSuccess(await updateWithdrawAccount(values)),
    onSuccess: async (response) => {
      toast.success(getServerMessage(response) || t('Saved successfully'))
      await queryClient.invalidateQueries({
        queryKey: TAPPO_REBATE_QUERY_KEYS.overview(),
      })
      props.onOpenChange(false)
      props.onSaved?.()
    },
  })

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('Withdrawal account')}
      description={t('Rewards are paid to this Alipay account.')}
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
          <Button type='submit' form={FORM_ID} disabled={mutation.isPending}>
            {mutation.isPending && <Spinner data-icon='inline-start' />}
            {t('Save')}
          </Button>
        </>
      }
    >
      <Form {...form}>
        <form
          id={FORM_ID}
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
          className='flex flex-col gap-4 py-2'
        >
          <FormField
            control={form.control}
            name='alipay_name'
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('Real name')}</FormLabel>
                <FormControl>
                  <Input autoComplete='name' {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='alipay_account'
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('Alipay account')}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={t('Phone number or email bound to Alipay')}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Alert>
            <Info />
            <AlertTitle>{t('Important')}</AlertTitle>
            <AlertDescription>
              <ul className='list-disc pl-4'>
                <li>
                  {t(
                    'Check the account details carefully. Incorrect details may cause the payment to fail.'
                  )}
                </li>
                <li>
                  {t(
                    'Withdrawal requests under review use the account details from the time they were submitted.'
                  )}
                </li>
                <li>
                  {t(
                    'Changing the account does not affect requests already submitted.'
                  )}
                </li>
              </ul>
            </AlertDescription>
          </Alert>
        </form>
      </Form>
    </Dialog>
  )
}
