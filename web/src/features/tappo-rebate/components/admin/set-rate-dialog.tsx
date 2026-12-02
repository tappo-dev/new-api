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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Spinner } from '@/components/ui/spinner'
import { searchUsers } from '@/features/users/api'
import {
  getServerMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'

import { updateUserRate } from '../../api'
import { TAPPO_REBATE_QUERY_KEYS } from '../../constants'

export interface RateTarget {
  userId: number
  username: string
  rateBps: number | null
}

interface SetRateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this member; when absent the admin searches for a user first. */
  target: RateTarget | null
}

const SEARCH_PAGE_SIZE = 8

export function SetRateDialog(props: SetRateDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [ratePercent, setRatePercent] = useState('')

  const open = props.open
  const target = props.target
  useEffect(() => {
    if (!open) return
    /* eslint-disable react-hooks/set-state-in-effect */
    setKeywordInput('')
    setKeyword('')
    setSelectedUserId(target ? String(target.userId) : '')
    setRatePercent(target?.rateBps != null ? String(target.rateBps / 100) : '')
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open, target])

  const searchQuery = useQuery({
    queryKey: [...TAPPO_REBATE_QUERY_KEYS.admin, 'user-search', keyword],
    queryFn: async () =>
      requireServerSuccess(
        await searchUsers({ keyword, p: 1, page_size: SEARCH_PAGE_SIZE })
      ).data?.items ?? [],
    enabled: props.open && !props.target && keyword !== '',
  })

  const rate = Number(ratePercent)
  const rateValid =
    ratePercent.trim() !== '' &&
    Number.isFinite(rate) &&
    rate >= 0 &&
    rate <= 100 &&
    Math.abs(rate * 100 - Math.round(rate * 100)) < 1e-6
  const userId = Number(selectedUserId)

  const mutation = useMutation({
    mutationFn: async () =>
      requireServerSuccess(await updateUserRate(userId, rate)),
    onSuccess: async (response) => {
      toast.success(getServerMessage(response) || t('Saved successfully'))
      props.onOpenChange(false)
      await queryClient.invalidateQueries({
        queryKey: TAPPO_REBATE_QUERY_KEYS.admin,
      })
    },
  })

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('Set member rebate rate')}
      description={t(
        'A member rate overrides the global rate for rebates created afterwards.'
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
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || !rateValid || !(userId > 0)}
          >
            {mutation.isPending && <Spinner data-icon='inline-start' />}
            {t('Save')}
          </Button>
        </>
      }
    >
      <FieldGroup className='py-2'>
        {props.target ? (
          <Field>
            <FieldLabel>{t('User')}</FieldLabel>
            <div className='text-sm'>
              <span className='font-medium'>{props.target.username}</span>{' '}
              <span className='text-muted-foreground font-mono'>
                #{props.target.userId}
              </span>
            </div>
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor='tappo-rate-user-search'>
              {t('User')}
            </FieldLabel>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                setKeyword(keywordInput.trim())
              }}
            >
              <InputGroup>
                <InputGroupInput
                  id='tappo-rate-user-search'
                  value={keywordInput}
                  onChange={(event) => setKeywordInput(event.target.value)}
                  placeholder={t('Search by ID, username or email')}
                />
                <InputGroupAddon align='inline-end'>
                  <Button
                    type='submit'
                    size='icon'
                    variant='ghost'
                    aria-label={t('Search')}
                  >
                    <Search />
                  </Button>
                </InputGroupAddon>
              </InputGroup>
            </form>
            {searchQuery.isFetching && <Spinner />}
            {keyword !== '' &&
              !searchQuery.isFetching &&
              (searchQuery.data?.length ?? 0) === 0 && (
                <FieldDescription>{t('No users found')}</FieldDescription>
              )}
            {(searchQuery.data?.length ?? 0) > 0 && (
              <RadioGroup
                value={selectedUserId}
                onValueChange={(value) => setSelectedUserId(String(value))}
                aria-label={t('User')}
              >
                {searchQuery.data?.map((user) => (
                  <Field key={user.id} orientation='horizontal'>
                    <RadioGroupItem
                      value={String(user.id)}
                      id={`tappo-rate-user-${user.id}`}
                    />
                    <FieldLabel
                      htmlFor={`tappo-rate-user-${user.id}`}
                      className='font-normal'
                    >
                      {user.username}
                      <span className='text-muted-foreground font-mono'>
                        #{user.id}
                      </span>
                    </FieldLabel>
                  </Field>
                ))}
              </RadioGroup>
            )}
          </Field>
        )}

        <Field data-invalid={(ratePercent !== '' && !rateValid) || undefined}>
          <FieldLabel htmlFor='tappo-rate-percent'>
            {t('Rebate rate (%)')}
          </FieldLabel>
          <Input
            id='tappo-rate-percent'
            type='number'
            inputMode='decimal'
            min={0}
            max={100}
            step={0.01}
            value={ratePercent}
            onChange={(event) => setRatePercent(event.target.value)}
            aria-invalid={(ratePercent !== '' && !rateValid) || undefined}
          />
          <FieldDescription>
            {t('Between 0 and 100, up to two decimal places.')}
          </FieldDescription>
        </Field>
      </FieldGroup>
    </Dialog>
  )
}
