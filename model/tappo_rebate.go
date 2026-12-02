package model

import (
	"context"
	"math"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// 邀请返佣（tappo 二开），规则见 tappo/需求-邀请返佣.md。

const (
	TappoRebateStatusPending   = "pending"
	TappoRebateStatusReleased  = "released"
	TappoRebateStatusCancelled = "cancelled"

	TappoRebateReleaseExpired  = "expired"
	TappoRebateReleaseConsumed = "consumed"

	tappoRebateBatchSize  = 200
	tappoSecondsPerDay    = 24 * 60 * 60
	tappoRateBpsMax       = 10000
	tappoCancelReasonMax  = 255
	tappoAccountNameMax   = 64
	tappoAccountNumberMax = 128
)

// TappoRebate 是被邀请人一笔在线充值给邀请人产生的返佣。比例、预计到账时间和
// 提前到账门槛都在产生时快照，之后修改配置不影响已产生的记录。
type TappoRebate struct {
	Id        int    `json:"id"`
	TopUpId   int    `json:"top_up_id" gorm:"uniqueIndex"`
	TradeNo   string `json:"trade_no" gorm:"type:varchar(255)"`
	InviterId int    `json:"inviter_id" gorm:"index"`
	InviteeId int    `json:"invitee_id" gorm:"index"`
	// BaseQuota 是该笔充值实际入账的额度。
	BaseQuota int `json:"base_quota"`
	// RateBps 是返佣比例，单位万分之一（1000 = 10%）。
	RateBps     int `json:"rate_bps"`
	RebateQuota int `json:"rebate_quota"`
	// 被邀请人的消费按先进先出归属到各笔充值：used_quota - ConsumeStart 达到
	// EarlyReleaseQuota 时提前到账。EarlyReleaseQuota 为 0 表示不提前到账。
	ConsumeStart      int    `json:"consume_start"`
	EarlyReleaseQuota int    `json:"early_release_quota"`
	Status            string `json:"status" gorm:"type:varchar(16);index:idx_tappo_rebates_status_release_at,priority:1"`
	ReleaseAt         int64  `json:"release_at" gorm:"index:idx_tappo_rebates_status_release_at,priority:2"`
	ReleasedAt        int64  `json:"released_at"`
	ReleaseReason     string `json:"release_reason" gorm:"type:varchar(16)"`
	CancelledAt       int64  `json:"cancelled_at"`
	CancelReason      string `json:"cancel_reason" gorm:"type:varchar(255)"`
	CreatedAt         int64  `json:"created_at" gorm:"index"`
}

// TappoRebateProfile 保存会员的专属返佣比例和提现账户。
type TappoRebateProfile struct {
	Id     int `json:"id"`
	UserId int `json:"user_id" gorm:"uniqueIndex"`
	// RateBps 为 nil 时跟随全局比例。
	RateBps       *int   `json:"rate_bps"`
	AlipayName    string `json:"alipay_name" gorm:"type:varchar(64)"`
	AlipayAccount string `json:"alipay_account" gorm:"type:varchar(128)"`
	UpdatedAt     int64  `json:"updated_at"`
}

// TappoPercentToBps 把百分比换算成万分比。ok 为 false 表示超出 0~100 或多于两位小数。
func TappoPercentToBps(percent float64) (bps int, ok bool) {
	scaled := percent * 100
	bps = int(math.Round(scaled))
	return bps, math.Abs(scaled-float64(bps)) < 1e-6 && bps >= 0 && bps <= tappoRateBpsMax
}

// TappoEffectiveRateBps 返回邀请人的生效比例：专属比例优先，否则取全局比例。
func TappoEffectiveRateBps(profile *TappoRebateProfile) int {
	if profile != nil && profile.RateBps != nil {
		return *profile.RateBps
	}
	bps, _ := TappoPercentToBps(operation_setting.GetTappoRebateSetting().RatePercent)
	return bps
}

// tappoQuotaShare 返回 floor(quota × bps / 10000)。
func tappoQuotaShare(quota int, bps int) int {
	return int(decimal.NewFromInt(int64(quota)).
		Mul(decimal.NewFromInt(int64(bps))).
		Div(decimal.NewFromInt(tappoRateBpsMax)).
		Floor().
		IntPart())
}

func getTappoRebateProfile(db *gorm.DB, userId int) (*TappoRebateProfile, error) {
	profile := &TappoRebateProfile{}
	if err := db.Where("user_id = ?", userId).Limit(1).Find(profile).Error; err != nil {
		return nil, err
	}
	return profile, nil
}

// tappoCreditTopUpQuota 在线充值入账后，在同一事务内为邀请人生成待到账返佣。
// 返佣在保存点内写入，失败只回滚返佣并记录日志，不影响充值入账。
// 订单行锁和 top_up_id 唯一索引共同保证每笔充值最多一条返佣。
func tappoCreditTopUpQuota(tx *gorm.DB, topUp *TopUp, creditedQuota int, updates map[string]any) error {
	if err := creditTopUpQuota(tx, topUp.UserId, creditedQuota, updates); err != nil {
		return err
	}
	setting := operation_setting.GetTappoRebateSetting()
	if !setting.Enabled {
		return nil
	}
	err := tx.Transaction(func(tx *gorm.DB) error {
		// 入账已锁住被邀请人行；这里用锁定读拿到最新的 used_quota 和上一条返佣，
		// 使同一被邀请人的并发充值按顺序计算 consume_start（MySQL 可重复读下普通读可能读到旧快照）。
		var invitee User
		if err := lockForUpdate(tx).Select("id", "inviter_id", "used_quota", "created_at").Where("id = ?", topUp.UserId).First(&invitee).Error; err != nil {
			return err
		}
		if invitee.InviterId == 0 || invitee.InviterId == invitee.Id {
			return nil
		}
		now := topUp.CompleteTime
		if setting.ValidDays > 0 && (invitee.CreatedAt <= 0 || now > invitee.CreatedAt+int64(setting.ValidDays)*tappoSecondsPerDay) {
			return nil
		}
		var inviterCount int64
		if err := tx.Model(&User{}).Where("id = ?", invitee.InviterId).Count(&inviterCount).Error; err != nil {
			return err
		}
		if inviterCount == 0 {
			return nil
		}
		profile, err := getTappoRebateProfile(tx, invitee.InviterId)
		if err != nil {
			return err
		}
		rateBps := TappoEffectiveRateBps(profile)
		if rateBps <= 0 || rateBps > tappoRateBpsMax {
			return nil
		}
		rebateQuota := tappoQuotaShare(creditedQuota, rateBps)
		if rebateQuota <= 0 {
			return nil
		}
		var last TappoRebate
		if err := lockForUpdate(tx).Where("invitee_id = ?", invitee.Id).Order("id desc").Limit(1).Find(&last).Error; err != nil {
			return err
		}
		consumeStart := invitee.UsedQuota
		if last.Id != 0 {
			consumeStart = max(consumeStart, last.ConsumeStart+last.BaseQuota)
		}
		earlyReleaseQuota := 0
		if earlyBps, _ := TappoPercentToBps(setting.EarlyReleasePercent); earlyBps > 0 {
			earlyReleaseQuota = max(tappoQuotaShare(creditedQuota, min(earlyBps, tappoRateBpsMax)), 1)
		}
		return tx.Create(&TappoRebate{
			TopUpId:           topUp.Id,
			TradeNo:           topUp.TradeNo,
			InviterId:         invitee.InviterId,
			InviteeId:         invitee.Id,
			BaseQuota:         creditedQuota,
			RateBps:           rateBps,
			RebateQuota:       rebateQuota,
			ConsumeStart:      consumeStart,
			EarlyReleaseQuota: earlyReleaseQuota,
			Status:            TappoRebateStatusPending,
			ReleaseAt:         now + int64(max(setting.PendingDays, 0))*tappoSecondsPerDay,
			CreatedAt:         now,
		}).Error
	})
	if err != nil {
		common.SysError(common.LogText("tappo rebate creation failed: trade_no=%s err=%s", topUp.TradeNo, err.Error()))
	}
	return nil
}

// releaseTappoRebate 把一条待到账返佣转为已到账，并原子增加邀请人的待使用收益和总收益。
// 返回 false 表示该返佣已不是待到账状态。
func releaseTappoRebate(rebate *TappoRebate, reason string, now int64) (bool, error) {
	released := false
	err := DB.Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&TappoRebate{}).
			Where("id = ? AND status = ?", rebate.Id, TappoRebateStatusPending).
			Updates(map[string]any{
				"status":         TappoRebateStatusReleased,
				"released_at":    now,
				"release_reason": reason,
			})
		if result.Error != nil || result.RowsAffected == 0 {
			return result.Error
		}
		released = true
		return tx.Model(&User{}).Where("id = ?", rebate.InviterId).Updates(map[string]any{
			"aff_quota":   gorm.Expr("aff_quota + ?", rebate.RebateQuota),
			"aff_history": gorm.Expr("aff_history + ?", rebate.RebateQuota),
		}).Error
	})
	if err != nil {
		return false, err
	}
	return released, nil
}

// ReleaseTappoRebates 把到期的、以及被邀请人消费达标的待到账返佣转为已到账，返回到账条数。
func ReleaseTappoRebates(ctx context.Context, now int64) (int, error) {
	released := 0
	for {
		var due []TappoRebate
		if err := DB.Where("status = ? AND release_at <= ?", TappoRebateStatusPending, now).
			Order("id").Limit(tappoRebateBatchSize).Find(&due).Error; err != nil {
			return released, err
		}
		for i := range due {
			ok, err := releaseTappoRebate(&due[i], TappoRebateReleaseExpired, now)
			if err != nil {
				return released, err
			}
			if ok {
				released++
			}
		}
		if len(due) < tappoRebateBatchSize {
			break
		}
		if err := ctx.Err(); err != nil {
			return released, err
		}
	}

	lastId := 0
	for {
		var pending []TappoRebate
		if err := DB.Where("status = ? AND early_release_quota > 0 AND id > ?", TappoRebateStatusPending, lastId).
			Order("id").Limit(tappoRebateBatchSize).Find(&pending).Error; err != nil {
			return released, err
		}
		if len(pending) == 0 {
			break
		}
		lastId = pending[len(pending)-1].Id
		inviteeIds := make([]int, 0, len(pending))
		for _, rebate := range pending {
			inviteeIds = append(inviteeIds, rebate.InviteeId)
		}
		var invitees []User
		if err := DB.Select("id", "used_quota").Where("id IN ?", inviteeIds).Find(&invitees).Error; err != nil {
			return released, err
		}
		usedQuota := make(map[int]int, len(invitees))
		for _, invitee := range invitees {
			usedQuota[invitee.Id] = invitee.UsedQuota
		}
		for i := range pending {
			used, ok := usedQuota[pending[i].InviteeId]
			if !ok || used-pending[i].ConsumeStart < pending[i].EarlyReleaseQuota {
				continue
			}
			ok, err := releaseTappoRebate(&pending[i], TappoRebateReleaseConsumed, now)
			if err != nil {
				return released, err
			}
			if ok {
				released++
			}
		}
		if len(pending) < tappoRebateBatchSize {
			break
		}
		if err := ctx.Err(); err != nil {
			return released, err
		}
	}
	return released, nil
}

func HasPendingTappoRebates() bool {
	var rebate TappoRebate
	err := DB.Select("id").Where("status = ?", TappoRebateStatusPending).Limit(1).Find(&rebate).Error
	return err == nil && rebate.Id != 0
}

// CancelTappoRebate 取消一条待到账返佣（如发现刷单）。取消的返佣不会到账，不影响余额。
func CancelTappoRebate(id int, reason string, now int64) error {
	if utf8.RuneCountInString(reason) > tappoCancelReasonMax {
		return common.NewMessage("Reason must be at most {{max}} characters", map[string]any{"max": tappoCancelReasonMax})
	}
	result := DB.Model(&TappoRebate{}).
		Where("id = ? AND status = ?", id, TappoRebateStatusPending).
		Updates(map[string]any{
			"status":        TappoRebateStatusCancelled,
			"cancelled_at":  now,
			"cancel_reason": reason,
		})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return common.NewMessage("Only pending rebates can be cancelled")
	}
	return nil
}

// SetTappoRebateRate 设置会员专属返佣比例；rateBps 为 nil 时恢复跟随全局比例。
func SetTappoRebateRate(userId int, rateBps *int) error {
	if rateBps != nil && (*rateBps < 0 || *rateBps > tappoRateBpsMax) {
		return common.NewMessage("Rebate rate must be between 0 and 100")
	}
	var count int64
	if err := DB.Model(&User{}).Where("id = ?", userId).Count(&count).Error; err != nil {
		return err
	}
	if count == 0 {
		return common.NewMessage("User does not exist")
	}
	return DB.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "user_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"rate_bps", "updated_at"}),
	}).Create(&TappoRebateProfile{UserId: userId, RateBps: rateBps, UpdatedAt: common.GetTimestamp()}).Error
}

// SetTappoWithdrawAccount 保存用户的支付宝提现账户。已提交的提现申请使用提交时的快照，不受影响。
func SetTappoWithdrawAccount(userId int, name string, account string) error {
	if name == "" || account == "" {
		return common.NewMessage("Real name and account are required")
	}
	if utf8.RuneCountInString(name) > tappoAccountNameMax || utf8.RuneCountInString(account) > tappoAccountNumberMax {
		return common.NewMessage("Real name or account is too long")
	}
	return DB.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "user_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"alipay_name", "alipay_account", "updated_at"}),
	}).Create(&TappoRebateProfile{UserId: userId, AlipayName: name, AlipayAccount: account, UpdatedAt: common.GetTimestamp()}).Error
}

// TappoRebateOverview 是「邀请奖励」页的统计数据。
type TappoRebateOverview struct {
	AffQuota        int `json:"aff_quota"`
	AffHistoryQuota int `json:"aff_history_quota"`
	// InviteeCount 是实际被邀请的用户数。上游 aff_count 只在注册奖励大于 0 时才累加，不能用作邀请人数。
	InviteeCount         int64  `json:"invitee_count"`
	PendingQuota         int    `json:"pending_quota"`
	NextReleaseAt        int64  `json:"next_release_at"`
	RateBps              int    `json:"rate_bps"`
	AlipayName           string `json:"alipay_name"`
	AlipayAccount        string `json:"alipay_account"`
	HasPendingWithdrawal bool   `json:"has_pending_withdrawal"`
}

func GetTappoRebateOverview(userId int) (*TappoRebateOverview, error) {
	var user User
	if err := DB.Select("id", "aff_quota", "aff_history").Where("id = ?", userId).First(&user).Error; err != nil {
		return nil, err
	}
	var inviteeCount int64
	if err := DB.Model(&User{}).Where("inviter_id = ?", userId).Count(&inviteeCount).Error; err != nil {
		return nil, err
	}
	var pending struct {
		Total         int64
		NextReleaseAt int64
	}
	if err := DB.Model(&TappoRebate{}).
		Select("COALESCE(SUM(rebate_quota), 0) AS total, COALESCE(MIN(release_at), 0) AS next_release_at").
		Where("inviter_id = ? AND status = ?", userId, TappoRebateStatusPending).
		Scan(&pending).Error; err != nil {
		return nil, err
	}
	profile, err := getTappoRebateProfile(DB, userId)
	if err != nil {
		return nil, err
	}
	var pendingWithdrawals int64
	if err := DB.Model(&TappoWithdrawal{}).Where("pending_user_id = ?", userId).Count(&pendingWithdrawals).Error; err != nil {
		return nil, err
	}
	return &TappoRebateOverview{
		AffQuota:             user.AffQuota,
		AffHistoryQuota:      user.AffHistoryQuota,
		InviteeCount:         inviteeCount,
		PendingQuota:         int(pending.Total),
		NextReleaseAt:        pending.NextReleaseAt,
		RateBps:              TappoEffectiveRateBps(profile),
		AlipayName:           profile.AlipayName,
		AlipayAccount:        profile.AlipayAccount,
		HasPendingWithdrawal: pendingWithdrawals > 0,
	}, nil
}

// TappoInvitee 是「邀请记录」的一行。FirstTopUpAt 为 0 表示未充值。
type TappoInvitee struct {
	Username     string `json:"username"`
	CreatedAt    int64  `json:"created_at"`
	FirstTopUpAt int64  `json:"first_top_up_at"`
	RebateQuota  int    `json:"rebate_quota"`
}

func ListTappoInvitees(inviterId int, startIdx int, pageSize int) ([]TappoInvitee, int64, error) {
	var total int64
	if err := DB.Model(&User{}).Where("inviter_id = ?", inviterId).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var users []User
	if err := DB.Select("id", "username", "created_at").Where("inviter_id = ?", inviterId).
		Order("id desc").Offset(startIdx).Limit(pageSize).Find(&users).Error; err != nil {
		return nil, 0, err
	}
	if len(users) == 0 {
		return []TappoInvitee{}, total, nil
	}
	ids := make([]int, 0, len(users))
	for _, user := range users {
		ids = append(ids, user.Id)
	}
	// 订阅购买写入的 top_ups 行 amount 为 0，不算充值。
	var firstTopUps []struct {
		UserId  int
		FirstAt int64
	}
	if err := DB.Model(&TopUp{}).Select("user_id, MIN(complete_time) AS first_at").
		Where("user_id IN ? AND status = ? AND amount > 0", ids, common.TopUpStatusSuccess).
		Group("user_id").Scan(&firstTopUps).Error; err != nil {
		return nil, 0, err
	}
	var rebateTotals []struct {
		InviteeId int
		Total     int64
	}
	if err := DB.Model(&TappoRebate{}).Select("invitee_id, SUM(rebate_quota) AS total").
		Where("inviter_id = ? AND invitee_id IN ? AND status <> ?", inviterId, ids, TappoRebateStatusCancelled).
		Group("invitee_id").Scan(&rebateTotals).Error; err != nil {
		return nil, 0, err
	}
	firstTopUpAt := make(map[int]int64, len(firstTopUps))
	for _, row := range firstTopUps {
		firstTopUpAt[row.UserId] = row.FirstAt
	}
	rebateQuota := make(map[int]int, len(rebateTotals))
	for _, row := range rebateTotals {
		rebateQuota[row.InviteeId] = int(row.Total)
	}
	invitees := make([]TappoInvitee, 0, len(users))
	for _, user := range users {
		invitees = append(invitees, TappoInvitee{
			Username:     TappoMaskUsername(user.Username),
			CreatedAt:    user.CreatedAt,
			FirstTopUpAt: firstTopUpAt[user.Id],
			RebateQuota:  rebateQuota[user.Id],
		})
	}
	return invitees, total, nil
}

// TappoMaskUsername 脱敏显示其他用户的用户名，如 fyab1227 → fy**27。
func TappoMaskUsername(username string) string {
	runes := []rune(username)
	switch {
	case len(runes) == 0:
		return ""
	case len(runes) <= 2:
		return string(runes[:1]) + "*"
	case len(runes) <= 4:
		return string(runes[:1]) + "**" + string(runes[len(runes)-1:])
	default:
		return string(runes[:2]) + "**" + string(runes[len(runes)-2:])
	}
}

// GetTappoUsernames 返回用户 id 到用户名的映射，包含已注销用户。
func GetTappoUsernames(ids []int) (map[int]string, error) {
	usernames := make(map[int]string, len(ids))
	if len(ids) == 0 {
		return usernames, nil
	}
	var users []User
	if err := DB.Unscoped().Select("id", "username").Where("id IN ?", ids).Find(&users).Error; err != nil {
		return nil, err
	}
	for _, user := range users {
		usernames[user.Id] = user.Username
	}
	return usernames, nil
}

type TappoRebateFilter struct {
	InviterId int
	InviteeId int
	Status    string
}

func ListTappoRebates(filter TappoRebateFilter, startIdx int, pageSize int) ([]TappoRebate, int64, error) {
	query := DB.Model(&TappoRebate{})
	if filter.InviterId > 0 {
		query = query.Where("inviter_id = ?", filter.InviterId)
	}
	if filter.InviteeId > 0 {
		query = query.Where("invitee_id = ?", filter.InviteeId)
	}
	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var rebates []TappoRebate
	if err := query.Order("id desc").Offset(startIdx).Limit(pageSize).Find(&rebates).Error; err != nil {
		return nil, 0, err
	}
	return rebates, total, nil
}

// ListTappoRateProfiles 列出设置了专属比例的会员。
func ListTappoRateProfiles(startIdx int, pageSize int) ([]TappoRebateProfile, int64, error) {
	query := DB.Model(&TappoRebateProfile{}).Where("rate_bps IS NOT NULL")
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var profiles []TappoRebateProfile
	if err := query.Order("updated_at desc").Offset(startIdx).Limit(pageSize).Find(&profiles).Error; err != nil {
		return nil, 0, err
	}
	return profiles, total, nil
}
