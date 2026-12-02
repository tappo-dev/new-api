package router

import (
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"

	"github.com/gin-gonic/gin"
)

// setTappoApiRouter 注册 tappo 二开接口，挂在 /api 下以复用其中间件。
func setTappoApiRouter(apiRouter *gin.RouterGroup) {
	rebateRoute := apiRouter.Group("/tappo/rebate")
	rebateRoute.Use(middleware.DisableCache())

	selfRoute := rebateRoute.Group("", middleware.UserAuth())
	{
		selfRoute.GET("/overview", controller.GetTappoRebateOverview)
		selfRoute.GET("/invitees", controller.GetTappoInvitees)
		selfRoute.GET("/records", controller.GetTappoSelfRebates)
		selfRoute.GET("/withdrawals", controller.GetTappoSelfWithdrawals)
		selfRoute.PUT("/withdraw_account", middleware.UserCriticalRateLimit("tappo-withdraw"), controller.UpdateTappoWithdrawAccount)
		selfRoute.POST("/withdrawals", middleware.UserCriticalRateLimit("tappo-withdraw"), controller.CreateTappoWithdrawal)
	}

	rebateRoute.PUT("/admin/setting", middleware.RootAuth(), controller.UpdateTappoRebateSetting)
	adminRoute := rebateRoute.Group("/admin", middleware.AdminAuth())
	{
		adminRoute.GET("/setting", controller.GetTappoRebateSetting)
		adminRoute.GET("/records", controller.GetTappoAdminRebates)
		adminRoute.POST("/records/:id/cancel", controller.CancelTappoRebate)
		adminRoute.GET("/withdrawals", controller.GetTappoAdminWithdrawals)
		adminRoute.POST("/withdrawals/:id/pay", controller.PayTappoWithdrawal)
		adminRoute.POST("/withdrawals/:id/reject", controller.RejectTappoWithdrawal)
		adminRoute.GET("/rates", controller.GetTappoRateProfiles)
		adminRoute.PUT("/rates/:user_id", controller.UpdateTappoUserRate)
	}
}
