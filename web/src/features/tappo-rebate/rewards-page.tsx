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
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TransferDialog } from '@/features/wallet/components/dialogs/transfer-dialog'
import { useAffiliate } from '@/features/wallet/hooks'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getRebateOverview } from './api'
import { WithdrawAccountDialog } from './components/dialogs/withdraw-account-dialog'
import { WithdrawDialog } from './components/dialogs/withdraw-dialog'
import { InviteLinkCard } from './components/invite-link-card'
import { InviteesTable } from './components/invitees-table'
import { RebateRecordsTable } from './components/rebate-records-table'
import { RewardInfoCards } from './components/reward-info-cards'
import { RewardsStats } from './components/rewards-stats'
import { WithdrawalsTable } from './components/withdrawals-table'
import { TAPPO_REBATE_QUERY_KEYS } from './constants'

export function TappoRewardsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const affiliate = useAffiliate()
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [withdrawAfterAccount, setWithdrawAfterAccount] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [tab, setTab] = useState('invitees')

  const overviewQuery = useQuery({
    queryKey: TAPPO_REBATE_QUERY_KEYS.overview(),
    queryFn: async () => requireServerSuccess(await getRebateOverview()).data,
  })
  const overview = overviewQuery.data?.overview
  const rules = overviewQuery.data?.rules
  const hasAccount = Boolean(overview?.alipay_name && overview?.alipay_account)

  const handleWithdraw = () => {
    if (!hasAccount) {
      setWithdrawAfterAccount(true)
      setAccountOpen(true)
      return
    }
    setWithdrawOpen(true)
  }

  const handleEditAccount = () => {
    setWithdrawOpen(false)
    setWithdrawAfterAccount(true)
    setAccountOpen(true)
  }

  const handleAccountOpenChange = (open: boolean) => {
    setAccountOpen(open)
    if (!open) setWithdrawAfterAccount(false)
  }

  const handleTransfer = async (quota: number) => {
    const success = await affiliate.transferQuota(quota)
    if (success) {
      await queryClient.invalidateQueries({
        queryKey: TAPPO_REBATE_QUERY_KEYS.overview(),
      })
    }
    return success
  }

  return (
    <>
      <SectionPageLayout>
        <SectionPageLayout.Title>
          {t('Invitation Rewards')}
        </SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <div className='mx-auto flex w-full max-w-7xl flex-col gap-4 sm:gap-5'>
            <RewardsStats
              overview={overview}
              updatedAt={overviewQuery.dataUpdatedAt}
              loading={overviewQuery.isLoading}
              withdrawEnabled={rules?.withdraw_enabled === true}
              complianceConfirmed={
                rules?.payment_compliance_confirmed !== false
              }
              onWithdraw={handleWithdraw}
              onTransfer={() => setTransferOpen(true)}
            />
            {overview?.has_pending_withdrawal && (
              <p className='text-muted-foreground text-xs'>
                {t(
                  'You have a withdrawal request under review. You can submit a new one after it is processed.'
                )}
              </p>
            )}

            <InviteLinkCard
              link={affiliate.affiliateLink}
              loading={affiliate.loading}
            />

            <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start'>
              <Tabs value={tab} onValueChange={setTab} className='min-w-0'>
                <TabsList>
                  <TabsTrigger value='invitees'>
                    {t('Invitation records')}
                  </TabsTrigger>
                  <TabsTrigger value='records'>
                    {t('Earnings details')}
                  </TabsTrigger>
                  <TabsTrigger value='withdrawals'>
                    {t('Withdrawals')}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value='invitees'>
                  <InviteesTable />
                </TabsContent>
                <TabsContent value='records'>
                  <RebateRecordsTable />
                </TabsContent>
                <TabsContent value='withdrawals'>
                  <WithdrawalsTable />
                </TabsContent>
              </Tabs>

              <RewardInfoCards
                rateBps={overview?.rate_bps}
                rules={rules}
                loading={overviewQuery.isLoading}
              />
            </div>
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>

      <WithdrawDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        availableQuota={overview?.aff_quota ?? 0}
        minQuota={rules?.min_withdraw_quota ?? 0}
        accountName={overview?.alipay_name ?? ''}
        accountNo={overview?.alipay_account ?? ''}
        onEditAccount={handleEditAccount}
        onSubmitted={() => setTab('withdrawals')}
      />

      <WithdrawAccountDialog
        open={accountOpen}
        onOpenChange={handleAccountOpenChange}
        defaultValues={{
          alipay_name: overview?.alipay_name ?? '',
          alipay_account: overview?.alipay_account ?? '',
        }}
        onSaved={() => {
          if (withdrawAfterAccount) setWithdrawOpen(true)
        }}
      />

      <TransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        onConfirm={handleTransfer}
        availableQuota={overview?.aff_quota ?? 0}
        transferring={affiliate.transferring}
      />
    </>
  )
}
