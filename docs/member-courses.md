# 会员课程：现有项目分析及分阶段实施

核对日期：2026-12-02。当前交付为第一阶段代码，已完成本机浏览器首节播放基本验证；第二阶段课程页面已实现本机预览（字幕/文字稿待正式素材）；第三、四阶段会员认证、数据库权限与完整版权保护尚未实施，不可作为会员系统上线。

## 现有架构

- React 19、Vite 7、TypeScript、Wouter 路由，Tailwind/Radix UI。
- 页面复用 `PageShell` 的 PnLNote 品牌、字体、浅色/深色背景及金色强调。
- Express + tRPC；Vercel 的 `api/trpc/[...trpc].ts` 复用同一个路由，因此新增接口同时支持两种运行方式。
- 数据使用 Drizzle/Postgres；现有 OAuth 登录并非 Supabase Auth，不改动原站身份逻辑。后续会员身份独立校验。
- 已有 Resend 反馈邮件功能，后续验证码邮件走 Supabase 的 Resend SMTP 配置，避免自行实现 OTP。
- 原站页面、首页导航、文案、域名与部署配置保留。新增未列入导航的 `/courses` 测试页。现有未跟踪文件未修改。
- 仓库中未发现课程 VTT 和 Markdown 原文，待提供。

## 第一阶段：当前实现

`/courses` 显示课程预览登录页，输入 ADMIN_KEY 后通过 ownerProcedure 在服务端验证；未授权调用无法获取课程播放配置。口令只保留在该页内存，不写入浏览器存储。该授权仅供站主测试，不向学员分发管理口令。

TCPlayer 5.3.4 按需从腾讯云固定版本 CDN 加载；使用官方要求的 video 容器，由 SDK 管理播放，无普通播放器降级。包含播放控制、倍速、全屏及本机进度记忆。1080P 依赖给定原始文件实际编码及腾讯云返回结果，需真实播放验证。测试页异常提示支持重新验证。

服务端使用现有 node:crypto 签发 HS256 psign，appId 使用给定 SubAppID 1548479203，fileId 使用字符串 5001834830723748139，contentInfo 使用 Original。FileID 对应信息只在通过管理校验后返回。签名使用 VOD 默认分发配置中的「播放密钥」，不是云 API SecretKey。播放器 License URL 会按 SDK 要求传到浏览器，不属于私密播放密钥。

默认 `COURSES_TEST_ENABLED=false`。没有默认密钥、演示公开视频或无签名播放回退。签名领取有效期 5 分钟，视频 URL 有效期 80 分钟，覆盖 73 分 16 秒课程；已派发 URL 在其有效期内可能仍可使用，撤销授权只能阻断新签名，不能立即收回已经下载或缓冲的内容。正式会员阶段需明确续签和撤销策略。

用户提供的 VOD 播放域名为 `1548479203.vod-qcloud.com`，已写入本地 `.env`；HTTPS 可用性和防盗链设置仍待控制台及真实播放验证。

### 待提供 / 待配置

请在服务端环境变量或本机 `.env` 填写私密项，不在聊天中发送密钥。

| 配置 | 用途 |
| --- | --- |
| ADMIN_KEY | 复用现有站主管理口令，未设置时不可测试 |
| COURSES_TEST_ENABLED=true | 仅在本地或私有测试环境显式启用 |
| TENCENT_PLAYER_LICENSE_URL | 免费 TCPlayer Web 基础版 License URL |
| TENCENT_VOD_PLAYBACK_KEY | SubAppID 默认分发配置的播放密钥，仅服务端 |
| TENCENT_VOD_PLAYBACK_DOMAIN | 已启用防盗链的播放域名，仅主机名 |

用户已确认正式版 License 申请成功，绑定域名为 `www.pnlnote.com`，License URL 已写入本地 `.env`（未提交）。官方文档确认 localhost/127.0.0.1 为本地开发豁免，不需额外授权；其他预览域名仍须匹配 License。

还需确认：将来使用非本地域名的预览环境时 License 已授权相应域名；1548479203 是该文件实际所属应用；原始 MP4 为 H.264 可播放编码；播放域名配置 Key 防盗链及 Referer 白名单，关闭空 Referer，直接使用无签名源地址应失败。应用端代码不能替代腾讯云控制台设置。

本地 `npm run dev` 后访问 `/courses`。不要先推送到生产或公开预览。先检查匿名接口失败，再以管理口令获取签名播放，验证 1080P、拖动、倍速、音量、全屏、刷新续播及 Safari/iOS/Android 实机行为。测试完设回 false。2026-12-03 已确认本地 License、播放域名、播放密钥均已填写，生成了本地 ADMIN_KEY，测试开关仍关闭。已通过真实配置的签名生成检查与 4 项权限测试。联网确认 License HTTP 200；旧 web.sdk.qcloud.com 的 5.3.4 地址返回 404，已修正为官方文档下载地址同源 tcsdk.com。腾讯云 getplayinfo/v4 真实请求返回 HTTP 200、code=0 且包含 media，已确认所填播放密钥可为指定应用及 FileID 获取播放信息（未输出签名、资源地址或下载视频）。本机浏览器实际播放成功，DOM 视频元数据为 1920×1080、4396.628 秒、无视频错误；观察到进度前进、倍速变化、全屏/退出全屏和刷新后续播。此结果不代表已完成真实移动设备、音量细节、防盗链负面测试或正式会员系统验收。

## 第二阶段：课程体验（本机预览已实现）

当前已实现：服务端可扩展目录（1 节可学习 + 9 节待更新）、目录切换与上一节/下一节、单课与总体进度、本机续播、标记学完/未学完、响应式双栏/单栏、Markdown 安全子集渲染（标题、列表、引用、代码、加粗、HTTP(S) 链接；不执行 HTML）、受保护 VTT Blob 字幕。所有课程 API 仍为管理员测试范围，每次检查 owner 与测试开关，响应禁止缓存。

正式课件放在项目根目录 `private-courses/`，第一节命名 `01.vtt` 和 `01.md`。目录已 gitignore，并在两种 Vite 服务配置中禁止静态读取；生产静态目录也不包含该路径。此为本机服务端文件方案，不可假定文件会自动进入 Vercel 部署；会员阶段迁移到私有存储后再部署。缺少文件时明确显示待更新。文件最大 1MiB，VTT 必须包含 WEBVTT 头。不要放在 `client/public`。新增课程时编辑 `server/courses/catalog.ts`，填写已确认的标题、时长和 FileID，播放器不限制总节数。

当前学习进度仅当前浏览器保存，管理员测试数据不代表真实学员记录；尚无 Supabase 用户身份、跨设备同步或 RLS。用户已选择先完成课程页面，暂不创建 Supabase 项目。以下数据库与存储项属于下一阶段：

- 在现有 Postgres/Supabase 增加 courses、lessons、lesson_progress，按 sort_order 排序，可扩展；10 节位置不写死在播放器。第 2–10 节的真实标题和素材待提供，不编造课程内容。
- 提供 VTT 与 Markdown，存放私有 Supabase Storage（不放 client/public）。每次取字幕和原文由服务端重新校验会员授权；字幕通过鉴权 fetch 转 Blob URL，再交给 addRemoteTextTrack。Markdown 禁用原始 HTML，使用安全渲染。
- 学习进度以 auth.uid + lesson_id 保存，区分当前位置和完成度，跨设备续播，节流写入，上一节/下一节和自适应目录。
- 保留现有 PageShell 视觉；课程中心通过权限和播放验收后再接入导航。

## 第三阶段：会员身份和管理员后台

- 提供 Supabase 项目 URL、publishable/anon key、服务端 service_role/secret key；服务端高权限 key 禁止 VITE_ 前缀。
- Supabase Auth 禁止公开注册；管理员通过服务端 Admin API 预创建授权邮箱，OTP 请求设置 shouldCreateUser=false。增加 Before User Created hook 阻断绕过前端的直接注册。
- 授权表存规范化邮箱、member_id、auth_user_id、expires_at、revoked_at；每次发验证码和访问课程都检查有效授权。OTP 模板使用 Token（6 位），设置 Supabase OTP 长度、有效期与限流。
- Resend 验证发信域名（SPF/DKIM），在 Supabase Custom SMTP 配置 Resend SMTP 和已验证发件人。已有反馈邮件 API key 可按最小权限单独配置，不能把 Resend key 发到前端。
- 管理员使用 Supabase 登录并经服务端管理员身份验证；新增/撤销邮箱、CSV 批量导入（验证、去重、预览、逐条结果）、设置有效期、操作审计。
- Cookie 使用 HttpOnly/Secure/SameSite，变更请求校验 Origin/CSRF；OTP 入口使用共享数据库限流，不能仅依赖 serverless 进程内存。

## 第四阶段：安全、RLS 与上线门槛

- Supabase 表启用 RLS，学员仅可读自身有效授权和自身进度；授权、管理员表禁止学员修改；私有 Storage policy 同时检查未撤销和有效期。
- 服务端验证 Supabase JWT 后，重新查询当前授权再生成动态签名；不得只信任前端状态或 JWT 中过时的授权。撤销后领取新签名立即拒绝。
- 动态水印使用脱敏邮箱和随机会员编号，支持位置变化；网页水印可被技术手段移除且原生全屏有局限，需实机验收；不能承诺防录屏。更强保护需评估腾讯云加密/水印成本后再决定。
- 预留 playback_sessions、device_sessions、access_audit，通过原子事务实现设备与并发配额，服务端心跳过期；异常监控日志不记录验证码、口令、完整签名或私密密钥。
- 必测：匿名、未授权、过期、撤销、伪造 JWT、越权课件/进度、绕过注册、OTP 重放/爆破、RLS、缓存泄漏、直接源地址、防盗链域名、并发领取和多设备；检查生产构建无私密 key。
- 腾讯云签名限制只在相应控制台防盗链配置生效时成立；浏览器可播放不代表源视频已安全。上线前必须完成端到端负面测试。

## 成本

优先免费 TCPlayer 基础版、Supabase/Resend 免费额度；视频存储与下行流量可能产生费用，按当前账户套餐估算。未购买、未开通任何付费服务、未部署、未执行远程数据库变更。勿为本项目改动现有业务数据库或域名。

## 官方依据

- [TCPlayer 集成指引](https://cloud.tencent.com/document/product/266/83131)：5.x License、FileID/appID/psign 接入和 npm/CDN 方式。
- [Web 发布日志](https://cloud.tencent.com/document/product/881/65910)：核对时最新列出 5.3.4。
- [播放器签名](https://cloud.tencent.com/document/product/266/45554)：HS256、contentInfo、播放密钥、urlAccessInfo。
- [播放器 License](https://cloud.tencent.com/document/product/881/74588)：授权域名及 License 管理。
- [外挂字幕示例](https://cloud.tencent.com/document/practice/436/85909)：WebVTT 与 addRemoteTextTrack。

## 本机隔离测试入口（2026-12-03）

执行 `npm run courses:preview`，访问 http://127.0.0.1:3100/courses 。终端输出仅本次进程有效的随机测试口令，浏览器填入后播放。只绑定环回地址，不修改 `.env` 的生产开关或 ADMIN_KEY，不运行迁移、定时任务或日志采集插件；停止进程即撤销此测试口令。此次已打开并保留已验证的本机浏览器页面。官方 localhost 豁免依据：https://cloud.tencent.com/document/product/266/58772 。

## 第二阶段验证（2026-12-03）

11 项测试通过：签名、默认关闭、匿名权限、目录无 FileID 泄漏、待更新课程拒绝播放、路径穿越、无效字幕、浏览器进度数据校验。实际本机 HTTP 验证：`/@fs/.../private-courses/01.md` 返回 403；普通静态路径返回 SPA 壳且不含课件；匿名 material API 返回 401。浏览器验证目录/前后课切换、完成/撤销完成、移动宽度与 1366px 桌面布局；用明确标记的临时素材实际显示 VTT 字幕和 Markdown，HTML/危险链接保持文字而非执行。临时素材已删除。类型检查与 Vite 构建通过；原有 analytics 环境变量和打包体积警告仍存在。

## 原站生产部署准备（2026-12-03）

用户已授权部署到 pnlnote。确认 GitHub davidmen123/newhypertrader 的 main 分支由 Vercel 自动部署，项目 newhypertrader；首页已加入课程中心链接。当前仅管理员预览可部署，不宣称会员邮箱认证已经完成。生产需设置 COURSES_TEST_ENABLED=true、License URL、VOD 播放密钥与播放域名；ADMIN_KEY 复用生产已有值，禁止覆盖为本地/临时测试口令。私有课件尚未提供，课程页显示待更新。

检查：全库 225 项测试、TypeScript 与 Vite 构建通过；前端构建无播放密钥或本地管理口令。腾讯云无 psign 播放信息请求返回 code=1013 且无 media，有效签名返回 code=0 且有 media；直接无 URL 签名的视频资源 HEAD 检查因连接失败尚未验收，仍需完成防盗链负面验证。

Vercel 的 2FA 提示现已不再阻挡。已保存 4 项仅 Production 的 Secret：COURSES_TEST_ENABLED、TENCENT_PLAYER_LICENSE_URL、TENCENT_VOD_PLAYBACK_DOMAIN、TENCENT_VOD_PLAYBACK_KEY；现有生产 ADMIN_KEY 未改。临时配置文件已删除。注意导入界面一度以 Config 明文呈现播放密钥，已切换 Secret，后续应由用户轮换并更新本地与生产密钥。当前代码仍未发布：HTTPS git push 无登录凭据；GitHub 连接器 create_tree 返回 403 Resource not accessible by integration；SSH 返回 Permission denied (publickey)。GitHub 插件已安装启用，但需要恢复可提交代码的授权/登录。不要将生产变量已保存误报为部署成功。

## 邮箱白名单实现（2026-12-03，尚未切换生产）

代码新增 Supabase Auth 邮箱六位验证码、服务端 HttpOnly Cookie 会话、管理员白名单授权/撤销/批量导入/有效期、跨设备学习进度和脱敏邮箱/会员编号浮动水印。会员模式下，旧管理口令不能绕过会员检查；原网站其他后台功能保持原鉴权方式。

数据库脚本：`supabase/migrations/20261203_course_members.sql`。已在 pnlnote-members 项目执行，四张表均启用 RLS，匿名读取实际返回 401。`pnlnotes@gmail.com` 已通过 `scripts/setup-course-admin.ts` 初始化为课程管理员。账号创建不发送邮件、不设置密码。脚本从本地环境读取配置，可重复运行且不会自动将已有普通学员提权。

远程认证设置已关闭公开注册、保留邮箱确认和邮箱 OTP；验证码设置为六位、十分钟。正式开放前再次核对实际控制台设置。

### 仍需完成的上线配置

1. Resend 已添加 `mail.pnlnote.com`，区域 Tokyo；已于 2026-12-03 在 GoDaddy 新增三条记录并经 Resend 验证为 Verified。Resend 现有密钥是发送专用密钥，查询 domains 返回 restricted_api_key，并不表示密钥失效。
2. 在域名 DNS 管理处添加下面三条**新增**记录（按 Resend 实际界面为准），不得替换现有网站 A/CNAME 或其他邮件记录：

| 类型 | 名称（pnlnote.com 下） | 内容 |
| --- | --- | --- |
| TXT | resend._domainkey.mail | p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCZq7PhJUPiVSx1+zSov6M82CsnCDrNAG4pKtBHSU3NGKw1lWfnzFAXJFnyfZNjAEte9GbOZlmslEq4Bsjm/WZhkD30IltsQdjNh9KIRWyUX9q4r6buxoX5CzaeE5xxCCahNO89IzFDGHyoWzWliU/yAgZfkuRvkT57yG1J5cvBtwIDAQAB |
| CNAME | rsend.mail | rsend-apne1.forge.rmta.net |
| CNAME | send.mail | send.forge.rmta.net |

TXT 中的 DKIM 值是公开验证公钥，不是服务端私钥。已在 GoDaddy 保存上述三条新增记录，原有网站解析保留；Resend 的 DKIM 与两条 CNAME 均显示 Verified。

3. 域名已 Verified。在 Supabase Authentication → Emails → SMTP Settings 配置：发件地址 `login@mail.pnlnote.com`；发件人 PnLNote 课程中心；Host `smtp.resend.com`；端口 465；用户名 `resend`；密码为 Resend API Key。密钥只能由用户在受保护字段中填写，不要提交聊天或 Git。
4. 邮件模板 Magic link or OTP 设置中文邮件，正文包含 `{{ .Token }}`，例如：`<h2>PnLNote 课程登录验证码</h2><p>你的验证码是：</p><p style="font-size:28px;letter-spacing:6px">{{ .Token }}</p><p>10 分钟内有效，请勿转发。如非本人操作，请忽略本邮件。</p>`，主题为 `PnLNote 课程登录验证码`。
5. Vercel Production 服务端环境变量配置 `SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY`、`SUPABASE_SECRET_KEY`、`COURSE_APP_ORIGINS=https://www.pnlnote.com,https://pnlnote.com`。不要添加 VITE_ 前缀。保留现有腾讯云和站点后台配置。
6. 先本地 `COURSE_AUTH_ENABLED=true npm run courses:preview` 测试真实验证码：已授权邮箱成功、未授权/撤销/过期均失败、普通学员不能管理白名单、RLS、退出与刷新、课件、进度同步及真机全屏。测试通过再开启生产 `COURSE_AUTH_ENABLED=true` 并重新部署。

### 权限与限制

每次签发视频播放签名、读取字幕/文字稿、读写学习进度及管理员操作，都校验 Supabase 用户和数据库最新授权。验证码发送使用 `create_user:false`；用户由管理员预创建。验证码发送和校验使用数据库原子限流，跨 Vercel 实例共享。Cookie 使用 HttpOnly、Secure、SameSite=Lax；写接口校验本站 Origin；生产与本地 Cookie 名称隔离。管理员批量导入最多 100 个邮箱，客户端每批 5 个提交以控制函数运行时间；中途失败可能部分成功，应先刷新名单再重试。

撤销授权阻止新的签名与课件请求；已签发媒体 URL、已缓冲视频和已下载的课件无法即时收回。网页每 60 秒检查登录资格，断网验证失败时停止当前播放器。浮动水印是浏览器覆盖层，可被技术用户移除，移动端原生视频全屏中可能不显示；不能当作 DRM。设备限制、并发播放锁与异常访问告警尚未实现，审计表和独立会员 ID 可用于后续扩展。

SMTP 已由用户填写 Resend API Key 并保存启用，中文六位 OTP 模板已保存。本机课程登录页向指定管理员邮箱发起真实验证码请求成功，等待输入邮件中的验证码验证完整登录。生产入口尚未切换。

### 现货投资实录

现货记录由会员系统所在 Supabase 项目的 `spot_journal` 表保存。首次启用时，在该项目执行 `supabase/migrations/20261225_spot_journal.sql`。该表开启 RLS，普通会员通过服务端仅能读取已发布记录，写入与草稿列表仅允许课程管理员。现货页面的管理员可从页面右上方进入管理界面。操作时间按管理员输入时的设备时区转换为 UTC 保存，再按读者设备时区显示。仓位按管理员填写的统计口径展示，收益不做跨币种自动合并。

### 社群介绍编辑

社群内容保存在会员 Supabase 项目的 `community_content` 表中，由 `supabase/migrations/20261225_community_content.sql` 初始化。管理员通过社群介绍页面进入编辑，先保存草稿，可在管理员专用预览页检查，再发布。发布时保留上一份已发布内容，可恢复一次；版本号用于阻止多端覆盖。普通访客只能通过服务端读取已发布内容，表本身仅授予服务端权限。未覆盖的字段继续使用代码中的默认内容。

### 现货社群图片

执行 `supabase/migrations/20261226_spot_journal_images.sql` 后，管理员可以在现货投资管理的操作记录中添加一张可选图片，并随操作一起保存或发布。之前的独立图片记录继续保留。图片存放在私有 `course-materials/spot-journal` 下，支持 JPEG、PNG、WebP，单张最大 2 MB；会员仅可获取已发布图片的短时访问地址。删除或替换记录不会自动清理存储桶中的原文件。
