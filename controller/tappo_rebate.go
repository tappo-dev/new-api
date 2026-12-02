package controller

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/gin-gonic/gin"
)

// 邀请返佣（tappo 二开）接口，规则见 tappo/需求-邀请返佣.md。

const tappoRebateReleaseTaskType = "tappo_rebate_release"

// tappoRebateReleaseHandler 定时把到期或消费达标的待到账返佣转为已到账。关闭返佣后
// 只要还有待到账返佣就继续运行，已产生的返佣照常到账。
type tappoRebateReleaseHandler struct{}

func (tappoRebateReleaseHandler) Type() string { return tappoRebateReleaseTaskType }

func (tappoRebateReleaseHandler) Enabled() bool {
	return operation_setting.GetTappoRebateSetting().Enabled || model.HasPendingTappoRebates()
}

func (tappoRebateReleaseHandler) Interval() time.Duration { return 10 * time.Minute }

func (tappoRebateReleaseHandler) NewPayload() any { return nil }

func (tappoRebateReleaseHandler) Run(ctx context.Context, task *model.SystemTask, runnerID string) {
	released, err := model.ReleaseTappoRebates(ctx, common.GetTimestamp())
	status := model.SystemTaskStatusSucceeded
	if err != nil {
		status = model.SystemTaskStatusFailed
	}
	finishSystemTaskHandler(task, runnerID, status, map[string]int{"released_count": released}, err)
}

func init() {
	service.RegisterSystemTaskHandler(tappoRebateReleaseHandler{})
}

func requireTappoRebateEnabled(c *gin.Context) bool {
	if !operation_setting.GetTappoRebateSetting().Enabled {
		common.ApiErrorT(c, "Invitation rebate is not enabled")
		return false
	}
	return true
}

func GetTappoRebateOverview(c *gin.Context) {
	if !requireTappoRebateEnabled(c) {
		return
	}
	overview, err := model.GetTappoRebateOverview(c.GetInt("id"))
	if err != nil {
		common.ApiError(c, err)
		return
	}
	setting := operation_setting.GetTappoRebateSetting()
	common.ApiSuccess(c, gin.H{
		"overview": overview,
		"rules": gin.H{
			"pending_days":          setting.PendingDays,
			"early_release_percent": setting.EarlyReleasePercent,
			"valid_days":            setting.ValidDays,
			"withdraw_enabled":      setting.WithdrawEnabled,
			"min_withdraw_quota":    setting.MinWithdrawQuota,
			// 划转和提现都受上游「支付合规确认」约束。
			"payment_compliance_confirmed": operation_setting.IsPaymentComplianceConfirmed(),
		},
	})
}

func GetTappoInvitees(c *gin.Context) {
	if !requireTappoRebateEnabled(c) {
		return
	}
	pageInfo := common.GetPageQuery(c)
	invitees, total, err := model.ListTappoInvitees(c.GetInt("id"), pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(invitees)
	common.ApiSuccess(c, pageInfo)
}

// tappoSelfRebateItem 是邀请人看到的收益明细，不包含被邀请人的订单与消费信息。
type tappoSelfRebateItem struct {
	Id              int    `json:"id"`
	InviteeUsername string `json:"invitee_username"`
	RebateQuota     int    `json:"rebate_quota"`
	RateBps         int    `json:"rate_bps"`
	Status          string `json:"status"`
	ReleaseReason   string `json:"release_reason"`
	CreatedAt       int64  `json:"created_at"`
	ReleaseAt       int64  `json:"release_at"`
	ReleasedAt      int64  `json:"released_at"`
}

func GetTappoSelfRebates(c *gin.Context) {
	if !requireTappoRebateEnabled(c) {
		return
	}
	pageInfo := common.GetPageQuery(c)
	rebates, total, err := model.ListTappoRebates(model.TappoRebateFilter{InviterId: c.GetInt("id")}, pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	inviteeIds := make([]int, 0, len(rebates))
	for _, rebate := range rebates {
		inviteeIds = append(inviteeIds, rebate.InviteeId)
	}
	usernames, err := model.GetTappoUsernames(inviteeIds)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items := make([]tappoSelfRebateItem, 0, len(rebates))
	for _, rebate := range rebates {
		items = append(items, tappoSelfRebateItem{
			Id:              rebate.Id,
			InviteeUsername: model.TappoMaskUsername(usernames[rebate.InviteeId]),
			RebateQuota:     rebate.RebateQuota,
			RateBps:         rebate.RateBps,
			Status:          rebate.Status,
			ReleaseReason:   rebate.ReleaseReason,
			CreatedAt:       rebate.CreatedAt,
			ReleaseAt:       rebate.ReleaseAt,
			ReleasedAt:      rebate.ReleasedAt,
		})
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

type tappoWithdrawAccountRequest struct {
	AlipayName    string `json:"alipay_name"`
	AlipayAccount string `json:"alipay_account"`
}

func UpdateTappoWithdrawAccount(c *gin.Context) {
	if !requireTappoRebateEnabled(c) {
		return
	}
	var req tappoWithdrawAccountRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	err := model.SetTappoWithdrawAccount(c.GetInt("id"), strings.TrimSpace(req.AlipayName), strings.TrimSpace(req.AlipayAccount))
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "Saved successfully", nil)
}

type tappoWithdrawRequest struct {
	Quota int `json:"quota"`
}

func CreateTappoWithdrawal(c *gin.Context) {
	if !requireTappoRebateEnabled(c) || !requirePaymentCompliance(c) {
		return
	}
	var req tappoWithdrawRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	withdrawal, err := model.CreateTappoWithdrawal(c.GetInt("id"), req.Quota)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "Withdrawal request submitted", withdrawal)
}

func GetTappoSelfWithdrawals(c *gin.Context) {
	if !requireTappoRebateEnabled(c) {
		return
	}
	pageInfo := common.GetPageQuery(c)
	withdrawals, total, err := model.ListTappoWithdrawals(c.GetInt("id"), "", pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(withdrawals)
	common.ApiSuccess(c, pageInfo)
}

func GetTappoRebateSetting(c *gin.Context) {
	common.ApiSuccess(c, operation_setting.GetTappoRebateSetting())
}

func UpdateTappoRebateSetting(c *gin.Context) {
	var req operation_setting.TappoRebateSetting
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	rateBps, rateOk := model.TappoPercentToBps(req.RatePercent)
	_, earlyOk := model.TappoPercentToBps(req.EarlyReleasePercent)
	switch {
	case !rateOk || rateBps == 0:
		common.ApiErrorT(c, "Rebate rate must be between 0 and 100")
		return
	case !earlyOk:
		common.ApiErrorT(c, "Early release percentage must be between 0 and 100")
		return
	case req.PendingDays < 0 || req.PendingDays > 3650 || req.ValidDays < 0 || req.ValidDays > 36500:
		common.ApiErrorT(c, "Invalid number of days")
		return
	case req.MinWithdrawQuota < 0:
		common.ApiErrorT(c, "Invalid parameters")
		return
	case req.Enabled && !operation_setting.IsPaymentComplianceConfirmed():
		common.ApiErrorT(c, "Payment, redemption, subscription, and invitation reward features are disabled. The administrator must confirm compliance terms before enabling them.")
		return
	}
	err := model.UpdateOptionsBulk(map[string]string{
		"tappo_rebate_setting.enabled":               strconv.FormatBool(req.Enabled),
		"tappo_rebate_setting.rate_percent":          strconv.FormatFloat(req.RatePercent, 'f', -1, 64),
		"tappo_rebate_setting.pending_days":          strconv.Itoa(req.PendingDays),
		"tappo_rebate_setting.early_release_percent": strconv.FormatFloat(req.EarlyReleasePercent, 'f', -1, 64),
		"tappo_rebate_setting.valid_days":            strconv.Itoa(req.ValidDays),
		"tappo_rebate_setting.withdraw_enabled":      strconv.FormatBool(req.WithdrawEnabled),
		"tappo_rebate_setting.min_withdraw_quota":    strconv.Itoa(req.MinWithdrawQuota),
	})
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "Saved successfully", operation_setting.GetTappoRebateSetting())
}

type tappoAdminRebateItem struct {
	model.TappoRebate
	InviterUsername string `json:"inviter_username"`
	InviteeUsername string `json:"invitee_username"`
}

func GetTappoAdminRebates(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	inviterId, _ := strconv.Atoi(c.Query("inviter_id"))
	inviteeId, _ := strconv.Atoi(c.Query("invitee_id"))
	filter := model.TappoRebateFilter{InviterId: inviterId, InviteeId: inviteeId, Status: c.Query("status")}
	rebates, total, err := model.ListTappoRebates(filter, pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	userIds := make([]int, 0, len(rebates)*2)
	for _, rebate := range rebates {
		userIds = append(userIds, rebate.InviterId, rebate.InviteeId)
	}
	usernames, err := model.GetTappoUsernames(userIds)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items := make([]tappoAdminRebateItem, 0, len(rebates))
	for _, rebate := range rebates {
		items = append(items, tappoAdminRebateItem{
			TappoRebate:     rebate,
			InviterUsername: usernames[rebate.InviterId],
			InviteeUsername: usernames[rebate.InviteeId],
		})
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

type tappoRemarkRequest struct {
	Remark string `json:"remark"`
}

func CancelTappoRebate(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	var req tappoRemarkRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	if err := model.CancelTappoRebate(id, strings.TrimSpace(req.Remark), common.GetTimestamp()); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "Operation successful", nil)
}

type tappoAdminWithdrawalItem struct {
	model.TappoWithdrawal
	Username string `json:"username"`
}

func GetTappoAdminWithdrawals(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	userId, _ := strconv.Atoi(c.Query("user_id"))
	withdrawals, total, err := model.ListTappoWithdrawals(userId, c.Query("status"), pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	userIds := make([]int, 0, len(withdrawals))
	for _, withdrawal := range withdrawals {
		userIds = append(userIds, withdrawal.UserId)
	}
	usernames, err := model.GetTappoUsernames(userIds)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items := make([]tappoAdminWithdrawalItem, 0, len(withdrawals))
	for _, withdrawal := range withdrawals {
		items = append(items, tappoAdminWithdrawalItem{TappoWithdrawal: withdrawal, Username: usernames[withdrawal.UserId]})
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

func PayTappoWithdrawal(c *gin.Context) {
	processTappoWithdrawal(c, true)
}

func RejectTappoWithdrawal(c *gin.Context) {
	processTappoWithdrawal(c, false)
}

func processTappoWithdrawal(c *gin.Context, approve bool) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	var req tappoRemarkRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	if err := model.ProcessTappoWithdrawal(id, c.GetInt("id"), approve, strings.TrimSpace(req.Remark)); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "Operation successful", nil)
}

type tappoRateProfileItem struct {
	UserId    int    `json:"user_id"`
	Username  string `json:"username"`
	RateBps   *int   `json:"rate_bps"`
	UpdatedAt int64  `json:"updated_at"`
}

func GetTappoRateProfiles(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	profiles, total, err := model.ListTappoRateProfiles(pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	userIds := make([]int, 0, len(profiles))
	for _, profile := range profiles {
		userIds = append(userIds, profile.UserId)
	}
	usernames, err := model.GetTappoUsernames(userIds)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items := make([]tappoRateProfileItem, 0, len(profiles))
	for _, profile := range profiles {
		items = append(items, tappoRateProfileItem{
			UserId:    profile.UserId,
			Username:  usernames[profile.UserId],
			RateBps:   profile.RateBps,
			UpdatedAt: profile.UpdatedAt,
		})
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

type tappoRateRequest struct {
	// RatePercent 为 null 时恢复跟随全局比例。
	RatePercent *float64 `json:"rate_percent"`
}

func UpdateTappoUserRate(c *gin.Context) {
	userId, err := strconv.Atoi(c.Param("user_id"))
	if err != nil || userId <= 0 {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	var req tappoRateRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	var rateBps *int
	if req.RatePercent != nil {
		bps, ok := model.TappoPercentToBps(*req.RatePercent)
		if !ok {
			common.ApiErrorT(c, "Rebate rate must be between 0 and 100")
			return
		}
		rateBps = &bps
	}
	if err := model.SetTappoRebateRate(userId, rateBps); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "Saved successfully", nil)
}
