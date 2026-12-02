package middleware

import "maps"

// tappo 二开接口的访问令牌规则。涉及资金流出的提现账户与提现申请只允许浏览器会话。
func init() {
	maps.Copy(accessTokenRouteRules, map[string]accessTokenRouteRule{
		"GET /api/tappo/rebate/overview":                      accessTokenScopeRule("wallet:read"),
		"GET /api/tappo/rebate/invitees":                      accessTokenScopeRule("wallet:read"),
		"GET /api/tappo/rebate/records":                       accessTokenScopeRule("wallet:read"),
		"GET /api/tappo/rebate/withdrawals":                   accessTokenScopeRule("wallet:read"),
		"PUT /api/tappo/rebate/withdraw_account":              accessTokenSessionRule,
		"POST /api/tappo/rebate/withdrawals":                  accessTokenSessionRule,
		"PUT /api/tappo/rebate/admin/setting":                 accessTokenScopeRule("option:write"),
		"GET /api/tappo/rebate/admin/setting":                 accessTokenScopeRule("billing:read"),
		"GET /api/tappo/rebate/admin/records":                 accessTokenScopeRule("billing:read"),
		"POST /api/tappo/rebate/admin/records/:id/cancel":     accessTokenScopeRule("billing:write"),
		"GET /api/tappo/rebate/admin/withdrawals":             accessTokenScopeRule("billing:read"),
		"POST /api/tappo/rebate/admin/withdrawals/:id/pay":    accessTokenScopeRule("billing:write"),
		"POST /api/tappo/rebate/admin/withdrawals/:id/reject": accessTokenScopeRule("billing:write"),
		"GET /api/tappo/rebate/admin/rates":                   accessTokenScopeRule("billing:read"),
		"PUT /api/tappo/rebate/admin/rates/:user_id":          accessTokenScopeRule("billing:write"),
	})
}
