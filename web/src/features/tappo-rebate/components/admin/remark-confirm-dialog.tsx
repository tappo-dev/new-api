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
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'

interface RemarkConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  desc: string
  confirmText: string
  remarkLabel: string
  remarkRequired?: boolean
  destructive?: boolean
  isLoading?: boolean
  onConfirm: (remark: string) => void
}

const REMARK_MAX_LENGTH = 255

/** A confirmation for an admin action that records a remark or reason. */
export function RemarkConfirmDialog(props: RemarkConfirmDialogProps) {
  const { t } = useTranslation()
  const [remark, setRemark] = useState('')
  const trimmed = remark.trim()
  const missing = props.remarkRequired === true && trimmed === ''

  const open = props.open
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setRemark('')
  }, [open])

  return (
    <ConfirmDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={props.title}
      desc={props.desc}
      confirmText={props.confirmText}
      destructive={props.destructive}
      isLoading={props.isLoading}
      disabled={missing}
      handleConfirm={() => props.onConfirm(trimmed)}
    >
      <Field>
        <FieldLabel htmlFor='tappo-remark'>{props.remarkLabel}</FieldLabel>
        <Textarea
          id='tappo-remark'
          value={remark}
          maxLength={REMARK_MAX_LENGTH}
          onChange={(event) => setRemark(event.target.value)}
          rows={3}
        />
        {props.remarkRequired && (
          <FieldDescription>{t('Required')}</FieldDescription>
        )}
      </Field>
    </ConfirmDialog>
  )
}
