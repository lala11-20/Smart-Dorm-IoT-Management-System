智慧宿舍 IoT 管理系统

基于 IoT（物联网）的高校宿舍管理平台：基础管理（宿舍/学生）、实时监控（环境/能耗/安防）、智能预警、业务流转（报修/卫生/访客/缴费）。

- 前端：Vue 3 + Element Plus + ECharts + Vue Router（沿用 `myLogin` 登录页并扩展）
- 后端：Node.js + Express + MySQL（JWT + RBAC + 设备上报接口）
- 数据库：MySQL 8.0+（Navicat Premium Lite 18 导入），含视图/触发器/存储过程/外键
- 文档：完整课程设计报告、数据字典、测试记录与 6 张建模图

smart-dormitory/
├── db/
│   ├── smart_dormitory.sql   # 13 张基础表 + 演示数据
│   └── objects.sql           # 视图/触发器/存储过程/约束/RFID 扩展（必跑）
├── server/                   # 后端（Express + MySQL + IoT 模拟器）
├── web/                      # 前端（Vue3 管理后台）
└── docs/
    ├── 课程设计报告.md / .docx # 可提交报告（Word 版含目录域与全部图）
    ├── 数据字典.md
    ├── 测试记录.md
    ├── build_report_docx.py  # Markdown → Word 生成脚本（按学校模板排版）
    └── diagrams/             # PlantUML 源码 + 已渲染 PNG
```
一、数据库（Navicat Premium Lite 18）

> ⚠️ 两个 SQL 文件都要执行，顺序不能错。
1. 打开 Navicat → 连接 MySQL，新建连接（默认 `root`，端口 `3306`）。
2. 新建数据库 `smart_dormitory`，字符集 utf8mb4/ `utf8mb4_general_ci`。
3. 运行 `db/smart_dormitory.sql`：建 13 张基础表 + 演示数据 + 演示 RFID 卡号所需的学生数据。
4. 再运行 `db/objects.sql`：创建 6 个视图、6 个触发器、3 个存储过程、14 个外键、4 个 CHECK 约束，并扩展 `student.rfid_card`、`access_record.card_no/result` 字段与演示账号。
5. 后端首次启动会自动播种 `admin` 账号。
> 若修改了 MySQL `root` 密码，必须同步改 **`server/.env`** 的 `DB_PASSWORD`（不是 `.env.example`，后端只读取 `.env`）。可在 `server` 目录运行 `npm run db:setup` 交互式写入并自动验证，或 `npm run db:check` 只做自检。`.env` 已被 `.gitignore` 忽略，不会提交到 GitHub。
> 出现 `Access denied for user 'root'@'localhost' (using password: YES)` 时，通常是 `server/.env` 里 `DB_PASSWORD` 仍为 `YOUR_MYSQL_PASSWORD`，或与 Navicat 连接所用密码不一致。

二、后端（VS Code 中运行）

```bash
cd server
npm install
# 仅当 server/.env 不存在时才复制模板；已有 .env 千万别再 cp，会覆盖你填好的密码
# cp .env.example .env
npm run db:setup          # 交互式填 MySQL 密码并自动验证连接（也可手动编辑 .env）
npm run db:check          # 可选：只做配置自检，不显示密码内容
npm start                 # 等价于 node index.js，端口 9090
```

启动成功会看到：

```
[db] MySQL 连接成功
[db] 增强对象(视图/触发器/存储过程/RFID字段)已就绪
✅ 智慧宿舍后端已启动： http://localhost:9090
   设备上报：POST /api/iot/report，Header X-Device-Key
   IoT 模拟器已开启，每 15s 上报一次
[simulator] tick @ ... 房间=6 上报成功=16 失败=0
```

若看到 `未检测到 db/objects.sql 的对象`，说明第 4 步没执行，请回到 Navicat 运行 `objects.sql`。

统一响应格式 `{ status: 0, message, data }`。核心接口：

| 接口 | 鉴权 | 说明 |
| --- | --- | --- |
| `POST /api/login` / `/api/register` | 匿名 | 登录、注册 |
| `GET /api/me` | JWT | 当前用户与角色 |
| `GET /api/dashboard/summary` | JWT | 大屏汇总 |
| `POST /api/iot/report` | `X-Device-Key` | 设备统一上报（env / energy / access） |
| `POST /api/iot/access` | `X-Device-Key` | RFID 刷卡识别 |
| `GET /api/iot/cards` / `POST /api/iot/rfid-demo` | JWT | 前端刷卡演示 |

IoT 三层链路

模拟器扮演感知层（温湿度传感器、智能水电表、RFID 读卡器），每 15 秒通过 **HTTP 上报接口**（传输层）把数据送到服务端，服务端校验后写入 MySQL 并触发预警（应用层）。模拟器不再直接写库，因此能在答辩时完整演示"感知 → 传输 → 应用"。真实硬件接入只需把上报入口换成 MQTT 订阅端，落库逻辑不变。

```bash
手工模拟一次设备上报（dev 默认密钥 smart-dorm-device-key）
curl -X POST http://localhost:9090/api/iot/report \
  -H "Content-Type: application/json" -H "X-Device-Key: smart-dorm-device-key" \
  -d "{\"deviceId\":\"DEV-01\",\"roomId\":1,\"type\":\"env\",\"temperature\":26,\"humidity\":55,\"pm25\":30,\"co2\":650}"
```

RFID 身份识别

`student.rfid_card` 存唯一卡号。刷卡时校验：卡号存在、学生在读、卡绑定房间与刷卡房间一致 → 放行；否则写 `result=denied` 并自动生成"非法刷卡"告警。可在「安防监控」页用下拉选卡现场演示，或点「用非法卡测试」查看拒绝与告警联动。


三、前端（VS Code 中运行）

```bash
cd web
npm install
npm run serve -- --host 0.0.0.0    # host 让同局域网手机可访问
```
