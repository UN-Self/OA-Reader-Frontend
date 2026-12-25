# CAS 登录（前端 #2）

> 对应工单：OA-Reader-Frontend #2　后端：Gitea `UnSelf/OA-Reader` #71
> 本文只覆盖 **App**。#4 画像同步、#3 条款勾选不在本单。

## 1. 为什么是 WebView

用户在学校官方 CAS 页（`sso.stu.edu.cn`）输密码，密码**不经过我们**。登录成功后 CAS 302 回 service 地址并带一次性 ticket，前端**拦住这次导航**（不真的加载），拿 ticket 去后端换 JWT。

实测约定（2026-12，STU-SSO 仓库）：

- CAS 不校验 service 域名白名单
- **自定义 scheme（`oareader://`）不可用**，service 必须是 `https://` 真实地址
- `CASTGC` 是 **session cookie，无 Expires/Max-Age**
- `gateway=1` 等价于 `gateway=true`；`?gateway`（不带值）**不生效**

## 2. 三个 service

| service | 用途 | URL | 备注 |
|---|---|---|---|
| `app` | 换 JWT | `https://oa-reader-backend.unself.cn/api/auth/cas/app` | 必须与后端 `CAS_APP_SERVICE_URL` **字节级一致** |
| `portal` | #4 画像 | `https://my.stu.edu.cn/v3/` | 注意尾斜杠 |
| `edu` | #4 课表 | `http://jw.stu.edu.cn/` | **必须 http**，https 签的 ticket 后端消费会 500 |

三者定义在 `services/cas.ts` 的 `CAS_SERVICE_URLS`。`parseCasCallback` 严格比对**协议 + 主机 + 端口 + 路径**（不含查询串），所以 `/cas/app` 与 `/cas/application` 不会混淆，http 与 https 也视为不同 service。

## 3. 接口

### POST /api/auth/cas

```text
请求  { "ticket": "ST-xxx" }        无 JWT
200   { access_token, token_type, expires_in, user{id, username, display_name, roles} }

失败：按 body.code 分支，不能只看状态码。error 文案只用于展示，随时会变。

码   code              场景                                       前端处理
400  invalid_request   缺 ticket / JSON 非法                     开发期问题
401  ticket_invalid    票无效 / 过期 / 已用                       自动重新取票一次，仍失败则提示
401  service_mismatch  后端 CAMPUS_SERVICE_APP 与前端不一致       配置问题，不重试
401  user_not_allowed  身份有效但不允许建号                       不重试，提示「当前账号暂不可登录」
404  —                 后端未开启 CAS 登录                         环境配置问题
502  cas_unavailable   CAS 不可达 / 未配 CAMPUS_SERVICE_APP        提示稍后重试
500  —                 其他服务端错误                              提示稍后重试
```

service 由后端配置决定，**不从请求体取**，防止拿签给其他 service 的 ticket 换 JWT。

实现：`services/auth.ts` 的 `exchangeCasTicket(ticket)`，错误统一抛 `CasError`（`services/cas.ts`，与 #4 的 `/profile/sync` 共用），`code` 为后端原值，body 无 code 时 401 推断为 `ticket_invalid`、其余 `unknown`。**只依赖 code，不匹配文案**（契约要求）。

注意 `username` 是 CAS 账号名，实测形如 `24zbluo`，**不是纯数字学号**，别假设是数字。

### JWT

7 天，无状态、**无刷新接口**。过期后靠 `gateway=true` 续签（TGC 活着就无感）。

## 4. 拦截图

`components/cas-webview.tsx`

```text
props: service / silent / onTicket(ticket, service) / onNoSession / onClose / style
ref:   loadUrl(service)   ← #4 多次续签用
```

拦截规则：

- `onShouldStartLoadWithRequest` + **`isTopFrame` 过滤**（否则 CAS 页里的 iframe 也会被拦）
- `parseCasCallback(url)` 命中某个 service：
  - 带 `ticket=` → `onTicket(ticket, service)`，返回 `false`（**不加载**，否则 WebView 会先把 ticket 消费掉，后端再拿就是 already used）
  - 无 `ticket=` → 只会出现在 `gateway=true` 且 TGC 已死时：`silent` 模式调 `onNoSession()` 并**组件内部切到可见模式重新 loadUrl**（不带 gateway）；非 silent 模式记 `console.error`
- 同一张 ticket 只回调一次

`silent=true` 时初始 URL 带 `gateway=true`，不渲染地址栏。

**不做**：不 `injectJavaScript`、不读 cookie、不读 `CASTGC`、不存 ticket、不调后端。

## 5. 状态机

```text
App 启动
  ├─ 有 JWT ──→ 进首页（#4 负责 ≥1 天静默同步）
  └─ 无 JWT ──→ SilentReAuth（根布局，1px 隐藏 CasWebView silent）
        ├─ 有 ticket → POST /api/auth/cas → 存 JWT → 留在当前页     ← 用户无感
        └─ no-ticket → TGC 已死 → replace('/login') 可见登录页
               └─ 用户输密码 → onTicket('app') → POST /api/auth/cas → 存 JWT
                                                                    ↑ WebView 不关（#4 复用）
```

**用户看到登录页 ⟺ TGC 已死。**

## 6. 涉及文件

| 文件 | 职责 |
|---|---|
| `services/cas.ts` | service 常量、`buildCasLoginUrl`、`parseCasCallback` |
| `services/cas.test.mjs` | 核心用例：三 service 识别、伪造地址拒绝、no-ticket |
| `types/cas.ts` | `CasService`、`CasCallbackResult` |
| `services/auth.ts` | `exchangeCasTicket` + 错误映射 |
| `components/cas-webview.tsx` | WebView + 假地址栏 + 拦截 |
| `components/silent-re-auth.tsx` | 根布局常驻的静默续期 |
| `services/reauth.ts` | 续期协调器（单飞、冷却、登出标记持久化） |
| `app/login.tsx` | 入口按钮 → 可见 CasWebView |
| `app/login.web.tsx` | Web 版：整页跳 CAS，读 `#ticket` 换 JWT（见 §8） |
| `app/_layout.tsx` | 守卫：等续期结果再决定是否跳登录页 |
| `services/api.ts` | 401 → 清 token → 等续期 → 用新 token 重放一次 |

## 7. 续期协调器（`services/reauth.ts`）

同一时刻只允许一次 gateway 续期，并发 401 共享结果。

| 导出 | 用途 |
|---|---|
| `shouldStartReauth()` | 未登出、非进行中、不在冷却期 |
| `beginReauth()` | 根布局挂隐藏 WebView 前调用 |
| `finishReauthSuccess/Failure()` | WebView 回调后收尾 |
| `waitForReauth()` | `authenticatedFetch` 等这次续期结束 |
| `shouldHoldRoute()` | 守卫：`!ready` 或 `pending` 时先不跳登录页 |
| `hydrateReauth()` | 冷启动读持久化的登出标记 |
| `markLoggedOut()` | 登出时置位（**落盘**） |

**`loggedOut` 必须持久化**，否则冷启动丢失后，用户主动登出也会被 gateway 自动登回去。键名 `auth_logged_out`。

失败后进入 30s 冷却，避免 CAS 不可达时每个请求都去撞。

## 8. Web 端

Web **不能**弹 WebView，也**不能**在自家页面 `fetch` 门户/教务（实测无 `Access-Control-Allow-Origin`，且 `CASTGC` 跨站不带）。

**已实现（整页跳转 + 后端转发）**：

```
浏览器 → sso.stu.edu.cn/login?service=…/api/auth/cas/app
  ← 302 …/api/auth/cas/app?ticket=ST-xxx        （浏览器真的会落到后端 stub）
后端 stub → 302 <CAMPUS_WEB_LOGIN_URL>#ticket=ST-xxx   （fragment 不进 server log / Referer）
浏览器 → Web 登录页读 location.hash → POST /api/auth/cas → JWT → 清掉 URL → 进首页
```

- 后端 stub 只在**有 ticket 且配了 `CAMPUS_WEB_LOGIN_URL`** 时 302，否则维持原 JSON 提示（App 误请求时不受影响）
- 前端读完 fragment **立刻 `history.replaceState` 清掉**，ticket 不留地址栏/历史
- Web **没有 TGC 也就没有 gateway 续期**：`SilentReAuth` 在 `Platform.OS === 'web'` 时不调 `beginReauth()`，JWT 过期后守卫直接送登录页（再走一次 CAS 跳转，TGC 活着的话 CAS 不会要密码）
- 与 App 的差异：换 JWT 失败时 ticket 已消费，**不能在当前页重试**，只显示文案让用户点「前往学校认证」

本地联调：`CAMPUS_SERVICE_APP` 与前端 `EXPO_PUBLIC_CAS_SERVICE_APP` 必须逐字符一致，且用**局域网 IP**（不要 `localhost`，手机回调打不到）。CAS 对未注册的 service 也签票（实测 `172.29.79.152:14420` 通过）。

**注意**：Docker Desktop (WSL2 + gVisor) 发布的端口只有 loopback 可达，局域网设备打不到；本地联调需把后端跑在宿主机上。

## 9. 已知风险 / 未完成

| 项 | 状态 |
|---|---|
| **WebView cookie 跨启动持久化 spike** | ✅ **Android 真机验证通过**（2026-12-24，23113RKC6C / Android 14）。一个**无 Expires、HttpOnly 的 session cookie**（与 `CASTGC` 属性完全一致）被 WebView 写入 `app_webview/Default/Cookies`（SQLite），`force-stop` 杀进程 + 等 30s 重启后服务端仍收到同一个 cookie，2 轮一致。DB 记录：`is_persistent=0, has_expires=0, is_httponly=1`。**不需要「导出 cookie 存 AsyncStorage」兑底方案。** 真实 CAS `gateway=true` 无 TGC 时 302 回 service 不带 ticket，与 HTTP 实测一致。**iOS 未验证**（无设备）。验证脚本：`STU-SSO/verify_cookie_server.py`。 |
| **后端域名 TLS 握手失败** | 🔴 **阻塞联调**。`oa-reader-backend.unself.cn` 返回 `SSL alert 112 unrecognized name`（网关无此 SNI vhost），开发机和真机均复现；前端域名 `oa-reader.unself.cn` 同 IP 正常。需后端运维检查网关配置。 |
| JWT 存储位置 | 沿用现有 `auth-storage.ts`（SecureStore / localStorage）。契约表格写 AsyncStorage，但本单不改存储层，避免扩大范围。 |
| `?gateway` 不带值不生效 | 代码固定发 `gateway=true`。 |

## 10. 验收自检

- [x] 登录全程无密码输入框（`app/login.tsx` 已无 `TextInput`）
- [x] 地址栏显示 host，非 `sso.stu.edu.cn` 时用警告色
- [x] 拦截命中 service + `ticket=` 返回 `false`，不消费 ticket
- [x] `silent` 模式带 `gateway=true`，`onNoSession` 内部切可见
- [x] JWT 为空先尝试静默续期，失败才跳登录页
- [x] 登出标记持久化，冷启动不会自动登回
- [x] 无 `POST /api/auth/token` 残留
- [x] **真机验证 TGC 跨启动**（Android 通过；iOS 待验）
- [x] Web 版 CAS 登录（本地后端 + 真实 CAS + 手机实测通过）
- [x] 后端联调（本地后端，按 code 分支：401 ticket_invalid / service_mismatch / user_not_allowed 均验证）
