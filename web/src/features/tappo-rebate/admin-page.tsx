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
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { MemberRatesTable } from './components/admin/member-rates-table'
import { RebateRecordsAdminTable } from './components/admin/rebate-records-admin-table'
import { RebateSettingsForm } from './components/admin/rebate-settings-form'
import { WithdrawalReviewTable } from './components/admin/withdrawal-review-table'

export function TappoRebateAdminPage() {
  const { t } = useTranslation()
  const isSuperAdmin = useAuthStore(
    (state) => (state.auth.user?.role ?? 0) >= ROLE.SUPER_ADMIN
  )

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        {t('Rebate Management')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <Tabs defaultValue='withdrawals' className='min-w-0'>
          <TabsList>
            <TabsTrigger value='withdrawals'>
              {t('Withdrawal review')}
            </TabsTrigger>
            <TabsTrigger value='records'>{t('Rebate records')}</TabsTrigger>
            <TabsTrigger value='rates'>{t('Member rates')}</TabsTrigger>
            {isSuperAdmin && (
              <TabsTrigger value='settings'>{t('Settings')}</TabsTrigger>
            )}
          </TabsList>
          <TabsContent value='withdrawals'>
            <WithdrawalReviewTable />
          </TabsContent>
          <TabsContent value='records'>
            <RebateRecordsAdminTable />
          </TabsContent>
          <TabsContent value='rates'>
            <MemberRatesTable />
          </TabsContent>
          {isSuperAdmin && (
            <TabsContent value='settings'>
              <RebateSettingsForm />
            </TabsContent>
          )}
        </Tabs>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
