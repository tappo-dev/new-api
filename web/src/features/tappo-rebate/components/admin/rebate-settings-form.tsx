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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type Resolver, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import {
  SettingsForm,
  SettingsFormGrid,
  SettingsSwitchContent,
  SettingsSwitchItem,
} from '@/features/system-settings/components/settings-form-layout'
import { parseQuotaFromDollars, quotaUnitsToDollars } from '@/lib/format'
import {
  getServerMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'
import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { getRebateSetting, updateRebateSetting } from '../../api'
import { TAPPO_REBATE_QUERY_KEYS } from '../../constants'
import {
  type RebateSettingsValues,
  rebateSettingsSchema,
} from '../../lib/schemas'
import type { RebateSetting } from '../../types'

function toFormValues(setting: RebateSetting): RebateSettingsValues {
  return {
    enabled: setting.enabled,
    rate_percent: setting.rate_percent,
    pending_days: setting.pending_days,
    early_release_percent: setting.early_release_percent,
    valid_days: setting.valid_days,
    withdraw_enabled: setting.withdraw_enabled,
    min_withdraw_amount: quotaUnitsToDollars(setting.min_withdraw_quota),
  }
}

/** Rebate settings; only super administrators may save them. */
export function RebateSettingsForm() {
  const settingQuery = useQuery({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.admin, 'setting'],
    queryFn: async () => requireServerSuccess(await getRebateSetting()).data,
  })

  // Mount the form only after the settings load so they become its default
  // values; resetting an already-mounted form leaves the fields empty.
  if (!settingQuery.data) {
    return <LoadingState />
  }
  return <RebateSettingsFields setting={settingQuery.data} />
}

function RebateSettingsFields(props: { setting: RebateSetting }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const form = useForm<RebateSettingsValues>({
    resolver: zodResolver(
      rebateSettingsSchema
    ) as unknown as Resolver<RebateSettingsValues>,
    defaultValues: toFormValues(props.setting),
  })

  const mutation = useMutation({
    mutationFn: async (values: RebateSettingsValues) =>
      requireServerSuccess(
        await updateRebateSetting({
          enabled: values.enabled,
          rate_percent: values.rate_percent,
          pending_days: values.pending_days,
          early_release_percent: values.early_release_percent,
          valid_days: values.valid_days,
          withdraw_enabled: values.withdraw_enabled,
          min_withdraw_quota: parseQuotaFromDollars(values.min_withdraw_amount),
        })
      ),
    onSuccess: async (response, values) => {
      toast.success(getServerMessage(response) || t('Saved successfully'))
      form.reset(values)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: TAPPO_REBATE_QUERY_KEYS.admin,
        }),
        // The sidebar reads the on/off switch from /api/status.
        queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY }),
      ])
    },
  })

  const busy = mutation.isPending
  const numberField = (
    name: Exclude<keyof RebateSettingsValues, 'enabled' | 'withdraw_enabled'>,
    label: string,
    description: string,
    step: number
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type='number'
              inputMode='decimal'
              min={0}
              step={step}
              disabled={busy}
              {...field}
            />
          </FormControl>
          <FormDescription>{description}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )

  return (
    <Form {...form}>
      <SettingsForm
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        autoComplete='off'
        className='max-w-3xl'
      >
        <SettingsFormGrid>
          <FormField
            control={form.control}
            name='enabled'
            render={({ field }) => (
              <SettingsSwitchItem>
                <SettingsSwitchContent>
                  <FormLabel>{t('Enable invitation rebates')}</FormLabel>
                  <FormDescription>
                    {t(
                      'When off, no new rebates are created and users no longer see the reward pages. Pending rebates are still released.'
                    )}
                  </FormDescription>
                </SettingsSwitchContent>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={busy}
                  />
                </FormControl>
              </SettingsSwitchItem>
            )}
          />
          {numberField(
            'rate_percent',
            t('Global rebate rate (%)'),
            t('Used by inviters without a member rate.'),
            0.01
          )}
          {numberField(
            'pending_days',
            t('Pending days'),
            t(
              'A rebate becomes available at the latest this many days after it is created.'
            ),
            1
          )}
          {numberField(
            'early_release_percent',
            t('Early release spending (%)'),
            t(
              'Release a rebate early once the friend spends this share of the top-up. 0 turns early release off.'
            ),
            0.01
          )}
          {numberField(
            'valid_days',
            t('Rebate validity (days)'),
            t(
              'Only top-ups within this many days after the friend signs up earn rebates. 0 means no limit.'
            ),
            1
          )}
          <FormField
            control={form.control}
            name='withdraw_enabled'
            render={({ field }) => (
              <SettingsSwitchItem>
                <SettingsSwitchContent>
                  <FormLabel>{t('Allow withdrawals')}</FormLabel>
                  <FormDescription>
                    {t(
                      'When off, rewards can only be transferred to the account balance.'
                    )}
                  </FormDescription>
                </SettingsSwitchContent>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={busy}
                  />
                </FormControl>
              </SettingsSwitchItem>
            )}
          />
          {numberField(
            'min_withdraw_amount',
            t('Minimum withdrawal amount'),
            t('In the display currency. 0 means no minimum.'),
            0.01
          )}
        </SettingsFormGrid>
        <div>
          <Button type='submit' disabled={busy || !form.formState.isDirty}>
            {busy && <Spinner data-icon='inline-start' />}
            {t('Save')}
          </Button>
        </div>
      </SettingsForm>
    </Form>
  )
}
