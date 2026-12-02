package model

import (
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"gorm.io/gorm"
)

const (
	TappoWithdrawalStatusPending  = "pending"
	TappoWithdrawalStatusPaid     = "paid"
	TappoWithdrawalStatusRejected = "rejected"

	TappoWithdrawalMethodAlipay = "alipay"

	tappoWithdrawalRemarkMax = 255
)

// TappoWithdrawal 是一笔邀请收益提现申请。提交时扣减 aff_quota 并快照收款账户，
// 管理员线下打款后标记已打款，或驳回并退回 aff_quota。
type TappoWithdrawal struct {
	Id     int `json:"id"`
	UserId int `json:"user_id" gorm:"index"`
	// PendingUserId 仅在待审核时等于 UserId，处理后置空；唯一索引保证每个用户最多一笔待审核提现。
	PendingUserId *int   `json:"-" gorm:"uniqueIndex"`
	Quota         int    `json:"quota"`
	Method        string `json:"method" gorm:"type:varchar(16)"`
	AccountName   string `json:"account_name" gorm:"type:varchar(64)"`
	AccountNo     string `json:"account_no" gorm:"type:varchar(128)"`
	Status        string `json:"status" gorm:"type:varchar(16);index"`
	// Remark 是打款备注 / 流水号，或驳回原因。
	Remark      string `json:"remark" gorm:"type:varchar(255)"`
	AdminId     int    `json:"admin_id"`
	CreatedAt   int64  `json:"created_at" gorm:"index"`
	ProcessedAt int64  `json:"processed_at"`
}

// CreateTappoWithdrawal 提交提现申请：原子扣减待使用收益并快照当前提现账户。
func CreateTappoWithdrawal(userId int, quota int) (*TappoWithdrawal, error) {
	setting := operation_setting.GetTappoRebateSetting()
	if !setting.Enabled || !setting.WithdrawEnabled {
		return nil, common.NewMessage("Withdrawal is not available")
	}
	if quota <= 0 || quota < setting.MinWithdrawQuota {
		return nil, common.NewMessage("Minimum withdrawal amount is {{min}}", map[string]any{"min": logger.FormatQuota(setting.MinWithdrawQuota)})
	}
	withdrawal := &TappoWithdrawal{}
	err := DB.Transaction(func(tx *gorm.DB) error {
		profile, err := getTappoRebateProfile(tx, userId)
		if err != nil {
			return err
		}
		if profile.AlipayName == "" || profile.AlipayAccount == "" {
			return common.NewMessage("Please set up your withdrawal account first")
		}
		var pendingCount int64
		if err := tx.Model(&TappoWithdrawal{}).Where("pending_user_id = ?", userId).Count(&pendingCount).Error; err != nil {
			return err
		}
		if pendingCount > 0 {
			return common.NewMessage("You already have a withdrawal request under review")
		}
		result := tx.Model(&User{}).
			Where("id = ? AND aff_quota >= ?", userId, quota).
			Update("aff_quota", gorm.Expr("aff_quota - ?", quota))
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return common.NewMessage("Invitation quota is insufficient!")
		}
		pendingUserId := userId
		*withdrawal = TappoWithdrawal{
			UserId:        userId,
			PendingUserId: &pendingUserId,
			Quota:         quota,
			Method:        TappoWithdrawalMethodAlipay,
			AccountName:   profile.AlipayName,
			AccountNo:     profile.AlipayAccount,
			Status:        TappoWithdrawalStatusPending,
			CreatedAt:     common.GetTimestamp(),
		}
		return tx.Create(withdrawal).Error
	})
	if err != nil {
		return nil, err
	}
	return withdrawal, nil
}

// ProcessTappoWithdrawal 处理一笔待审核提现：approve 为 true 标记已打款，否则驳回并退回额度。
// 状态条件更新保证同一申请只会被处理一次。
func ProcessTappoWithdrawal(id int, adminId int, approve bool, remark string) error {
	if utf8.RuneCountInString(remark) > tappoWithdrawalRemarkMax {
		return common.NewMessage("Reason must be at most {{max}} characters", map[string]any{"max": tappoWithdrawalRemarkMax})
	}
	if !approve && remark == "" {
		return common.NewMessage("Rejection reason is required")
	}
	status := TappoWithdrawalStatusPaid
	if !approve {
		status = TappoWithdrawalStatusRejected
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		var withdrawal TappoWithdrawal
		if err := tx.Where("id = ?", id).Limit(1).Find(&withdrawal).Error; err != nil {
			return err
		}
		if withdrawal.Id == 0 {
			return common.NewMessage("Withdrawal request not found")
		}
		result := tx.Model(&TappoWithdrawal{}).
			Where("id = ? AND status = ?", id, TappoWithdrawalStatusPending).
			Updates(map[string]any{
				"status":          status,
				"pending_user_id": nil,
				"remark":          remark,
				"admin_id":        adminId,
				"processed_at":    common.GetTimestamp(),
			})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return common.NewMessage("This withdrawal request has already been processed")
		}
		if approve {
			return nil
		}
		return tx.Model(&User{}).Where("id = ?", withdrawal.UserId).
			Update("aff_quota", gorm.Expr("aff_quota + ?", withdrawal.Quota)).Error
	})
}

func ListTappoWithdrawals(userId int, status string, startIdx int, pageSize int) ([]TappoWithdrawal, int64, error) {
	query := DB.Model(&TappoWithdrawal{})
	if userId > 0 {
		query = query.Where("user_id = ?", userId)
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var withdrawals []TappoWithdrawal
	if err := query.Order("id desc").Offset(startIdx).Limit(pageSize).Find(&withdrawals).Error; err != nil {
		return nil, 0, err
	}
	return withdrawals, total, nil
}
