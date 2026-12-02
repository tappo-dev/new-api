package model

import (
	"fmt"
	"os"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// TestTappoRebateDatabaseMatrix 在 SQLite 以及配置了 TEST_MYSQL_DSN / TEST_POSTGRES_DSN 的
// 真实 MySQL、PostgreSQL 上运行邀请返佣的全部场景。迁移执行两次以验证幂等。
func TestTappoRebateDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			var driver gorm.Dialector
			switch dialect {
			case "sqlite":
				driver = sqlite.Open(":memory:")
			case "mysql":
				dsn := os.Getenv("TEST_MYSQL_DSN")
				if dsn == "" {
					t.Skip("TEST_MYSQL_DSN is not configured")
				}
				driver = mysql.Open(dsn)
			case "postgres":
				dsn := os.Getenv("TEST_POSTGRES_DSN")
				if dsn == "" {
					t.Skip("TEST_POSTGRES_DSN is not configured")
				}
				driver = postgres.Open(dsn)
			}
			db, err := gorm.Open(driver, &gorm.Config{})
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			if dialect == "sqlite" {
				// 每个 :memory: 连接是独立的数据库。
				sqlDB.SetMaxOpenConns(1)
			}
			previousDB, previousType := DB, common.MainDatabaseType()
			DB = db
			common.SetMainDatabaseType(common.DatabaseType(dialect))
			initCol()
			t.Cleanup(func() {
				DB = previousDB
				common.SetMainDatabaseType(previousType)
				initCol()
				assert.NoError(t, sqlDB.Close())
			})
			for range 2 {
				require.NoError(t, db.AutoMigrate(&User{}, &TopUp{}, &TappoRebate{}, &TappoRebateProfile{}, &TappoWithdrawal{}))
			}
			var version string
			query := "SELECT version()"
			if dialect == "sqlite" {
				query = "SELECT sqlite_version()"
			}
			require.NoError(t, db.Raw(query).Scan(&version).Error)
			t.Logf("database version: %s", version)

			t.Run("eligible top-ups", testTappoRebateOnlyForEligibleTopUps)
			t.Run("amount snapshot and idempotency", testTappoRebateAmountSnapshotAndIdempotency)
			t.Run("FIFO release, expiry and cancel", testTappoRebateReleaseFIFOExpiryAndCancel)
			t.Run("withdrawal lifecycle", testTappoWithdrawalLifecycle)
			t.Run("concurrency", testTappoConcurrency)
		})
	}
}

func setupTappoRebateTest(t *testing.T, quotaPerUnit float64, rebateSetting operation_setting.TappoRebateSetting) {
	t.Helper()
	cleanTables := func() {
		for _, table := range []string{"users", "top_ups", "tappo_rebates", "tappo_rebate_profiles", "tappo_withdrawals"} {
			require.NoError(t, DB.Exec("DELETE FROM "+table).Error)
		}
	}
	cleanTables()
	t.Cleanup(cleanTables)

	oldQuotaPerUnit := common.QuotaPerUnit
	common.QuotaPerUnit = quotaPerUnit
	setting := operation_setting.GetTappoRebateSetting()
	oldSetting := *setting
	*setting = rebateSetting
	t.Cleanup(func() {
		common.QuotaPerUnit = oldQuotaPerUnit
		*setting = oldSetting
	})
}

func insertTappoUser(t *testing.T, id int, inviterId int, usedQuota int, createdAt int64) {
	t.Helper()
	require.NoError(t, DB.Create(&User{
		Id:        id,
		Username:  fmt.Sprintf("tappo_user_%d", id),
		AffCode:   fmt.Sprintf("tappo%d", id),
		Status:    common.UserStatusEnabled,
		InviterId: inviterId,
		UsedQuota: usedQuota,
	}).Error)
	// created_at 由 autoCreateTime 填充，这里覆盖成测试需要的注册时间（0 表示 rc.34 之前注册）。
	require.NoError(t, DB.Model(&User{}).Where("id = ?", id).UpdateColumn("created_at", createdAt).Error)
}

func completeTappoTopUp(t *testing.T, userId int, tradeNo string) {
	t.Helper()
	order := createEpayTestOrder(t, userId, tradeNo, PaymentProviderEpay, common.TopUpStatusPending)
	alreadyDone, err := RechargeEpay(order.TradeNo, "alipay", "127.0.0.1")
	require.NoError(t, err)
	require.False(t, alreadyDone)
}

func tappoRebatesOf(t *testing.T, inviteeId int) []TappoRebate {
	t.Helper()
	var rebates []TappoRebate
	require.NoError(t, DB.Where("invitee_id = ?", inviteeId).Order("id").Find(&rebates).Error)
	return rebates
}

func tappoAffQuotaOf(t *testing.T, userId int) (affQuota int, affHistory int) {
	t.Helper()
	var user User
	require.NoError(t, DB.Select("aff_quota", "aff_history").Where("id = ?", userId).First(&user).Error)
	return user.AffQuota, user.AffHistoryQuota
}

var tappoTestSetting = operation_setting.TappoRebateSetting{
	Enabled:             true,
	RatePercent:         10,
	PendingDays:         30,
	EarlyReleasePercent: 60,
	WithdrawEnabled:     true,
	MinWithdrawQuota:    100,
}

func testTappoRebateOnlyForEligibleTopUps(t *testing.T) {
	now := time.Now().Unix()
	testCases := []struct {
		name             string
		disabled         bool
		validDays        int
		invited          bool
		inviteeCreatedAt int64
		wantRebate       bool
	}{
		{name: "invited", invited: true, inviteeCreatedAt: now, wantRebate: true},
		{name: "rebate disabled", disabled: true, invited: true, inviteeCreatedAt: now},
		{name: "not invited", inviteeCreatedAt: now},
		{name: "within valid days", validDays: 30, invited: true, inviteeCreatedAt: now - 29*tappoSecondsPerDay, wantRebate: true},
		{name: "beyond valid days", validDays: 30, invited: true, inviteeCreatedAt: now - 31*tappoSecondsPerDay},
		{name: "registered before created_at existed", validDays: 30, invited: true, inviteeCreatedAt: 0},
	}
	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			rebateSetting := tappoTestSetting
			rebateSetting.Enabled = !tc.disabled
			rebateSetting.ValidDays = tc.validDays
			setupTappoRebateTest(t, 100, rebateSetting)

			insertTappoUser(t, 1, 0, 0, now)
			inviterId := 0
			if tc.invited {
				inviterId = 1
			}
			insertTappoUser(t, 2, inviterId, 0, tc.inviteeCreatedAt)

			completeTappoTopUp(t, 2, "TAPPO-ELIGIBLE")

			assert.Equal(t, tc.wantRebate, len(tappoRebatesOf(t, 2)) == 1)
			var invitee User
			require.NoError(t, DB.Select("quota").Where("id = ?", 2).First(&invitee).Error)
			assert.Equal(t, 200, invitee.Quota, "the top-up itself is credited either way")
		})
	}
}

func testTappoRebateAmountSnapshotAndIdempotency(t *testing.T) {
	// 入账额度 = 2 × 7 = 14；专属比例 12.5% → floor(1.75) = 1；提前到账门槛 floor(14 × 60%) = 8。
	setupTappoRebateTest(t, 7, tappoTestSetting)
	insertTappoUser(t, 1, 0, 0, time.Now().Unix())
	insertTappoUser(t, 2, 1, 4000, time.Now().Unix())
	customBps := 1250
	require.NoError(t, SetTappoRebateRate(1, &customBps))

	completeTappoTopUp(t, 2, "TAPPO-SNAPSHOT")
	alreadyDone, err := RechargeEpay("TAPPO-SNAPSHOT", "alipay", "127.0.0.1")
	require.NoError(t, err)
	assert.True(t, alreadyDone)

	rebates := tappoRebatesOf(t, 2)
	require.Len(t, rebates, 1)
	topUp := GetTopUpByTradeNo("TAPPO-SNAPSHOT")
	require.NotNil(t, topUp)
	rebate := rebates[0]
	assert.Equal(t, topUp.Id, rebate.TopUpId)
	assert.Equal(t, 1, rebate.InviterId)
	assert.Equal(t, 14, rebate.BaseQuota)
	assert.Equal(t, 1250, rebate.RateBps)
	assert.Equal(t, 1, rebate.RebateQuota)
	assert.Equal(t, 4000, rebate.ConsumeStart)
	assert.Equal(t, 8, rebate.EarlyReleaseQuota)
	assert.Equal(t, TappoRebateStatusPending, rebate.Status)
	assert.Equal(t, topUp.CompleteTime+30*tappoSecondsPerDay, rebate.ReleaseAt)

	overview, err := GetTappoRebateOverview(1)
	require.NoError(t, err)
	assert.EqualValues(t, 1, overview.InviteeCount, "invitees are counted even though the sign-up reward left aff_count at 0")
	assert.Equal(t, 1, overview.PendingQuota)
	assert.Equal(t, topUp.CompleteTime+30*tappoSecondsPerDay, overview.NextReleaseAt)
	assert.Equal(t, 1250, overview.RateBps)

	// 之后修改比例只影响新返佣；清空专属比例后回到全局比例。
	require.NoError(t, SetTappoRebateRate(1, nil))
	operation_setting.GetTappoRebateSetting().RatePercent = 50
	rebates = tappoRebatesOf(t, 2)
	require.Len(t, rebates, 1)
	assert.Equal(t, 1250, rebates[0].RateBps)
	assert.Equal(t, 1, rebates[0].RebateQuota)

	profile, err := getTappoRebateProfile(DB, 1)
	require.NoError(t, err)
	assert.Equal(t, 5000, TappoEffectiveRateBps(profile))

	// 同一笔充值订单只能有一条返佣。
	assert.Error(t, DB.Create(&TappoRebate{TopUpId: topUp.Id, InviterId: 1, InviteeId: 2, Status: TappoRebateStatusPending}).Error)
}

func testTappoRebateReleaseFIFOExpiryAndCancel(t *testing.T) {
	// 每笔充值入账 2 × 50 = 100，返佣 10，提前到账门槛 60。
	setupTappoRebateTest(t, 50, tappoTestSetting)
	insertTappoUser(t, 1, 0, 0, time.Now().Unix())
	insertTappoUser(t, 2, 1, 0, time.Now().Unix())
	completeTappoTopUp(t, 2, "TAPPO-FIFO-1")
	completeTappoTopUp(t, 2, "TAPPO-FIFO-2")
	setUsedQuota := func(usedQuota int) {
		require.NoError(t, DB.Model(&User{}).Where("id = ?", 2).UpdateColumn("used_quota", usedQuota).Error)
	}

	rebates := tappoRebatesOf(t, 2)
	require.Len(t, rebates, 2)
	assert.Equal(t, 0, rebates[0].ConsumeStart)
	assert.Equal(t, 100, rebates[1].ConsumeStart)

	now := time.Now().Unix()
	steps := []struct {
		usedQuota    int
		wantReleased int
		wantAffQuota int
	}{
		{usedQuota: 59, wantReleased: 0, wantAffQuota: 0},
		{usedQuota: 60, wantReleased: 1, wantAffQuota: 10},
		{usedQuota: 159, wantReleased: 0, wantAffQuota: 10},
		{usedQuota: 160, wantReleased: 1, wantAffQuota: 20},
	}
	for _, step := range steps {
		setUsedQuota(step.usedQuota)
		released, err := ReleaseTappoRebates(t.Context(), now)
		require.NoError(t, err)
		assert.Equal(t, step.wantReleased, released, "used_quota=%d", step.usedQuota)
		affQuota, affHistory := tappoAffQuotaOf(t, 1)
		assert.Equal(t, step.wantAffQuota, affQuota)
		assert.Equal(t, step.wantAffQuota, affHistory)
	}
	rebates = tappoRebatesOf(t, 2)
	for _, rebate := range rebates {
		assert.Equal(t, TappoRebateStatusReleased, rebate.Status)
		assert.Equal(t, TappoRebateReleaseConsumed, rebate.ReleaseReason)
	}

	// 第三笔充值的消费起点接在前两笔之后（200），到期后按到期到账；第四笔被取消，永不到账。
	completeTappoTopUp(t, 2, "TAPPO-FIFO-3")
	completeTappoTopUp(t, 2, "TAPPO-FIFO-4")
	rebates = tappoRebatesOf(t, 2)
	require.Len(t, rebates, 4)
	assert.Equal(t, 200, rebates[2].ConsumeStart)
	assert.Equal(t, 300, rebates[3].ConsumeStart)
	require.NoError(t, CancelTappoRebate(rebates[3].Id, "fraud", now))
	assert.EqualError(t, CancelTappoRebate(rebates[3].Id, "fraud", now), "Only pending rebates can be cancelled")

	released, err := ReleaseTappoRebates(t.Context(), now+31*tappoSecondsPerDay)
	require.NoError(t, err)
	assert.Equal(t, 1, released)
	rebates = tappoRebatesOf(t, 2)
	assert.Equal(t, TappoRebateReleaseExpired, rebates[2].ReleaseReason)
	assert.Equal(t, TappoRebateStatusCancelled, rebates[3].Status)
	affQuota, affHistory := tappoAffQuotaOf(t, 1)
	assert.Equal(t, 30, affQuota)
	assert.Equal(t, 30, affHistory)
	assert.False(t, HasPendingTappoRebates())
}

func testTappoWithdrawalLifecycle(t *testing.T) {
	setupTappoRebateTest(t, 500000, tappoTestSetting)
	insertTappoUser(t, 1, 0, 0, time.Now().Unix())
	require.NoError(t, DB.Model(&User{}).Where("id = ?", 1).UpdateColumn("aff_quota", 500).Error)

	_, err := CreateTappoWithdrawal(1, 200)
	assert.EqualError(t, err, "Please set up your withdrawal account first")
	require.NoError(t, SetTappoWithdrawAccount(1, "张三", "13800000000"))

	_, err = CreateTappoWithdrawal(1, 99)
	assert.ErrorContains(t, err, "Minimum withdrawal amount is")
	_, err = CreateTappoWithdrawal(1, 501)
	assert.EqualError(t, err, "Invitation quota is insufficient!")

	first, err := CreateTappoWithdrawal(1, 200)
	require.NoError(t, err)
	affQuota, _ := tappoAffQuotaOf(t, 1)
	assert.Equal(t, 300, affQuota)
	_, err = CreateTappoWithdrawal(1, 100)
	assert.EqualError(t, err, "You already have a withdrawal request under review")

	// 修改账户不影响已提交的申请。
	require.NoError(t, SetTappoWithdrawAccount(1, "李四", "lisi@example.com"))
	withdrawals, total, err := ListTappoWithdrawals(1, "", 0, 10)
	require.NoError(t, err)
	require.EqualValues(t, 1, total)
	assert.Equal(t, "张三", withdrawals[0].AccountName)
	assert.Equal(t, "13800000000", withdrawals[0].AccountNo)

	assert.EqualError(t, ProcessTappoWithdrawal(first.Id, 99, false, ""), "Rejection reason is required")
	require.NoError(t, ProcessTappoWithdrawal(first.Id, 99, false, "wrong account"))
	affQuota, _ = tappoAffQuotaOf(t, 1)
	assert.Equal(t, 500, affQuota, "rejection refunds the quota")
	assert.EqualError(t, ProcessTappoWithdrawal(first.Id, 99, false, "again"), "This withdrawal request has already been processed")
	assert.EqualError(t, ProcessTappoWithdrawal(first.Id, 99, true, ""), "This withdrawal request has already been processed")

	second, err := CreateTappoWithdrawal(1, 300)
	require.NoError(t, err)
	assert.Equal(t, "李四", second.AccountName)
	require.NoError(t, ProcessTappoWithdrawal(second.Id, 99, true, "TXN-1"))
	assert.EqualError(t, ProcessTappoWithdrawal(second.Id, 99, false, "late"), "This withdrawal request has already been processed")
	affQuota, _ = tappoAffQuotaOf(t, 1)
	assert.Equal(t, 200, affQuota, "payment keeps the deduction")

	withdrawals, _, err = ListTappoWithdrawals(1, TappoWithdrawalStatusPaid, 0, 10)
	require.NoError(t, err)
	require.Len(t, withdrawals, 1)
	assert.Equal(t, "TXN-1", withdrawals[0].Remark)
	assert.Equal(t, 99, withdrawals[0].AdminId)
	assert.Nil(t, withdrawals[0].PendingUserId)

	operation_setting.GetTappoRebateSetting().WithdrawEnabled = false
	_, err = CreateTappoWithdrawal(1, 100)
	assert.EqualError(t, err, "Withdrawal is not available")
}

func testTappoConcurrency(t *testing.T) {
	setupTappoRebateTest(t, 50, tappoTestSetting)
	insertTappoUser(t, 1, 0, 0, time.Now().Unix())
	insertTappoUser(t, 2, 1, 0, time.Now().Unix())
	require.NoError(t, DB.Model(&User{}).Where("id = ?", 1).UpdateColumn("aff_quota", 1000).Error)
	require.NoError(t, SetTappoWithdrawAccount(1, "张三", "13800000000"))
	const workers = 5

	// 同一被邀请人的多笔充值同时回调：每笔都有返佣，且消费起点互不重叠。
	orders := make([]TopUp, workers)
	for i := range orders {
		orders[i] = createEpayTestOrder(t, 2, fmt.Sprintf("TAPPO-CONCURRENT-%d", i), PaymentProviderEpay, common.TopUpStatusPending)
	}
	errs := make(chan error, workers*2)
	var wg sync.WaitGroup
	for _, order := range orders {
		wg.Go(func() {
			_, err := RechargeEpay(order.TradeNo, "alipay", "127.0.0.1")
			errs <- err
		})
	}
	wg.Wait()
	for range workers {
		require.NoError(t, <-errs)
	}
	rebates := tappoRebatesOf(t, 2)
	require.Len(t, rebates, workers)
	consumeStarts := make([]int, 0, workers)
	for _, rebate := range rebates {
		consumeStarts = append(consumeStarts, rebate.ConsumeStart)
	}
	slices.Sort(consumeStarts)
	assert.Equal(t, []int{0, 100, 200, 300, 400}, consumeStarts)

	// 同时提交多笔提现：只有一笔成功，只扣一次。
	succeeded := make(chan *TappoWithdrawal, workers)
	for range workers {
		wg.Go(func() {
			withdrawal, err := CreateTappoWithdrawal(1, 300)
			if err == nil {
				succeeded <- withdrawal
			}
		})
	}
	wg.Wait()
	close(succeeded)
	require.Len(t, succeeded, 1)
	withdrawal := <-succeeded
	affQuota, _ := tappoAffQuotaOf(t, 1)
	assert.Equal(t, 700, affQuota)

	// 同时打款和驳回：只处理一次，驳回成功时才退回额度。
	results := make(chan bool, workers)
	for i := range workers {
		wg.Go(func() {
			results <- ProcessTappoWithdrawal(withdrawal.Id, 99, i%2 == 0, "concurrent") == nil
		})
	}
	wg.Wait()
	close(results)
	processed := 0
	for ok := range results {
		if ok {
			processed++
		}
	}
	assert.Equal(t, 1, processed)
	var stored TappoWithdrawal
	require.NoError(t, DB.First(&stored, withdrawal.Id).Error)
	affQuota, _ = tappoAffQuotaOf(t, 1)
	if stored.Status == TappoWithdrawalStatusRejected {
		assert.Equal(t, 1000, affQuota)
	} else {
		assert.Equal(t, TappoWithdrawalStatusPaid, stored.Status)
		assert.Equal(t, 700, affQuota)
	}
}
