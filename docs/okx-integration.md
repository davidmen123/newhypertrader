# 欧易账户接入

本地已添加 `/analytics` → 账户盈亏 → 欧易账户。沿用原版账户概览、资金流水、账户评级、账户盈亏、每日盈亏、盈亏图谱、持仓与交易记录的顺序。复用指标卡和盈亏图谱绘制组件，每日及累计账单盈亏使用并排柱状图；所有历史图表共用周期筛选，金额按结算币种分开。欧易仍使用独立数据组件，数据不足的收益、资金流和评级指标明确留空，不生成虚假评分。

## 配置

在部署平台的服务端环境变量中设置（不要提交真实值）：

- `OKX_API_KEY`
- `OKX_SECRET_KEY`
- `OKX_PASSPHRASE`
- `OKX_API_HOST`：默认 `https://www.okx.com`，按账户所属区域选择官方 API 域名。
- `DATABASE_URL`：已有 PostgreSQL，可复用。连接用户需要创建 `okx_records` 表的权限。
- `ADMIN_KEY`：沿用现有后台口令；所有欧易 tRPC 接口都经过 ownerProcedure。
- `CRON_SECRET`：保护快照端点，未配置时拒绝调用。

只需读取权限。密钥仅在服务端使用，不使用 VITE_ 前缀。服务器时钟需准确；如设置 IP 白名单，应与部署环境实际出口一致。

部署后，打开欧易账户，点击“同步历史并保存净值”。分页请求每页落库，重跑按账单 ID 去重。Vercel cron 每日 UTC 00:10（北京时间 08:10）保存快照。其他运行环境需自行配置调度器请求 `/api/okx/snapshot`，携带 `Authorization: Bearer <CRON_SECRET>`。

## 统计口径与现有边界

- 总资产直接使用官方 USD 统一估值，覆盖接口返回的交易、资金、赚币及经典账户，不将明细再次相加。
- 现货余额、杠杆及各类合约持仓均读取。其他子账户需要独立凭据及后续账户注册支持，不自动汇总。
- 历史账单拉取 bills-archive 的可用窗口。其结束不代表账户成立以来历史完整。
- 更早账单可通过页面导入原始 JSON 数组，单次最多 5000 条。字段至少包含字符串 billId、ts、ccy、type、pnl、fee；可以保留其他字符串字段。官方 CSV/ZIP 需要转换，当前不自动申请季度归档。
- 每日/累计/品种盈亏仅合计同一币种的账单 pnl + fee，费用遵循欧易符号。不将 balChg（可能包含本金或内部划转）作为收益，不按当前汇率折算历史盈亏。
- 净值曲线仅为采集之后的 USD 资产快照，不是扣除资金流后的收益率曲线。
- 完整历史总收益、现货成本核算、充提现金流校正、赚币历史收益、账户评分尚未实现。需补历史数据及对应核算逻辑，不能声称已经完成全历史统计。
- 凭据指纹隔离数据；更换 API Key 会建立新的历史分区，即使属于同一账户。轮换密钥前需要迁移记录。
- 当前历史列表一次读入已有记录，长期高频账户需要后续服务端聚合/分页。

## 验证

运行 `node node_modules/typescript/bin/tsc --noEmit`、`node node_modules/vitest/vitest.mjs run server/okx.test.ts server/accounts.test.ts` 和 `node node_modules/vite/bin/vite.js build`。

尚未使用真实密钥完成联调，也未部署。官方字段依据：https://www.okx.com/docs-v5/en/ 。
