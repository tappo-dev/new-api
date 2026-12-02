package operation_setting

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/config"
)

// TappoRebateSetting 邀请返佣配置（tappo 二开）。
type TappoRebateSetting struct {
	Enabled bool `json:"enabled"`
	// RatePercent 全局返佣比例（百分比），会员专属比例优先。
	RatePercent float64 `json:"rate_percent"`
	// PendingDays 返佣产生后最晚多少天到账。
	PendingDays int `json:"pending_days"`
	// EarlyReleasePercent 好友消费达到该笔充值的此比例时提前到账，0 表示关闭。
	EarlyReleasePercent float64 `json:"early_release_percent"`
	// ValidDays N>0 时只计入好友注册后 N 天内完成的充值，0 表示长期。
	ValidDays       int  `json:"valid_days"`
	WithdrawEnabled bool `json:"withdraw_enabled"`
	// MinWithdrawQuota 最低提现额度。
	MinWithdrawQuota int `json:"min_withdraw_quota"`
}

var tappoRebateSetting = TappoRebateSetting{
	Enabled:             false,
	RatePercent:         10,
	PendingDays:         30,
	EarlyReleasePercent: 60,
	ValidDays:           0,
	WithdrawEnabled:     true,
	MinWithdrawQuota:    int(100 * common.QuotaPerUnit),
}

func init() {
	config.GlobalConfig.Register("tappo_rebate_setting", &tappoRebateSetting)
}

func GetTappoRebateSetting() *TappoRebateSetting {
	return &tappoRebateSetting
}
