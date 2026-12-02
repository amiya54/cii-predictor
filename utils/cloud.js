// 云服务客户端：唯一初始化入口。
// 以下配置来自 workbuddy_cloud_service 返回的 publicConfig，属于可公开的客户端配置。
const { createMiniProgramWorkBuddyCloud } = require('@tencent-ai/workbuddy-cloud-sdk/miniprogram')
const { createDiagnosticWx } = require('./workbuddy-cloud-diagnostics')

const publicConfig = {
  endpoint: 'https://mp-api.app.workbuddy.host',
  publishableKey: 'wbpk_zN5UzMGPQKxdOzbretrRai_HKlC7xCPAmq8ozbWMKYw3CFMIzIg4uB9',
  workBuddyOAuthClientId: 'cb_jq6QyEPkOkJXPcpz0JxS_wbapp_zN5UzMGPQKxdOzbretrRai',
}

const cloud = createMiniProgramWorkBuddyCloud({
  endpoint: publicConfig.endpoint,
  publishableKey: publicConfig.publishableKey,
  workBuddyOAuthClientId: publicConfig.workBuddyOAuthClientId,
  wx: createDiagnosticWx(wx),
})

module.exports = { cloud }
