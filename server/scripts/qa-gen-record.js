'use strict';
/* 由 server/scripts/qa-results.json 生成 docs/测试记录.md，保证实际结果列逐字来自真实执行输出 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'qa-results.json'), 'utf8'));
const R = data.results, M = data.meta;

function md(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>')
    .trim();
}
function table(rows) {
  const head = '| 编号 | 所属功能模块 | 测试项 | 操作步骤 | 预期结果 | 实际结果（真实输出） | 结论 |\n| --- | --- | --- | --- | --- | --- | --- |';
  return head + '\n' + rows.map(function (r) {
    return '| ' + [r.id, r.module, r.item, r.steps, r.expected, r.actual, r.conclusion].map(md).join(' | ') + ' |';
  }).join('\n');
}
function pick(mod) { return R.filter(function (r) { return r.module === mod; }); }
function byIds(ids) {
  return ids.map(function (id) { return R.filter(function (r) { return r.id === id; })[0]; }).filter(Boolean);
}

const ORDER = ['预检', 'F01 登录注册', 'F02 监控大屏', 'F03 基础管理', 'F04 环境监测', 'F05 能耗监测', 'F06 安防监控',
  'F07 智能预警', 'F08 报修管理', 'F09 卫生检查', 'F10 访客登记', 'F11 水电缴费', 'F12 设备上报',
  'RBAC 角色权限', '数据库对象', '回归专项', '构建与静态', '清理复核'];
const CAPTION = {
  '预检': '表2-0 预检用例', 'F01 登录注册': '表2-1 F01 登录注册', 'F02 监控大屏': '表2-2 F02 监控大屏',
  'F03 基础管理': '表2-3 F03 基础管理', 'F04 环境监测': '表2-4 F04 环境监测', 'F05 能耗监测': '表2-5 F05 能耗监测',
  'F06 安防监控': '表2-6 F06 安防监控', 'F07 智能预警': '表2-7 F07 智能预警', 'F08 报修管理': '表2-8 F08 报修管理',
  'F09 卫生检查': '表2-9 F09 卫生检查', 'F10 访客登记': '表2-10 F10 访客登记', 'F11 水电缴费': '表2-11 F11 水电缴费',
  'F12 设备上报': '表2-12 F12 设备上报', 'RBAC 角色权限': '表3-1 RBAC 角色权限', '数据库对象': '表4-1 数据库对象',
  '回归专项': '表5-1 历史缺陷回归专项', '构建与静态': '表6-1 构建与静态检查', '清理复核': '表7-1 清理与演示数据完整性复核'
};
const MODNOTE = {
  '预检': '确认被测服务、数据库与三类演示账号可用，作为后续用例的前置条件。',
  'F01 登录注册': '验证账号密码校验、bcrypt 口令存储、JWT 令牌与角色识别，覆盖正确/错误口令、无 token、有效 token、无效 token 四种鉴权情形。',
  'F02 监控大屏': '验证六项统计与数据库实际计数逐项一致，并专项复测聚合值 JS 类型（DEF-02 回归点）、环境均值/今日能耗与 DB 复算值、最新告警列表。',
  'F03 基础管理': '验证楼栋/房间/学生列表查询与筛选，并用 TEST_ 前缀独立数据完成增、改、查流程（写数据在统一清理阶段删除）。',
  'F04 环境监测': '验证各房间最新温湿度/PM2.5/CO₂、24 小时趋势的时间升序与参数校验。',
  'F05 能耗监测': '验证今日能耗、按日历史、参数校验，并用存储过程复算水电费用折算。',
  'F06 安防监控': '验证门禁流水、摄像头列表、合法卡号列表，以及 RFID 合法卡放行、非法卡拒绝并联动告警、前端刷卡演示端点。',
  'F07 智能预警': '验证告警列表与按状态筛选，用独立 TEST_ 告警完成处理流转，并验证学生越权处理被拒。',
  'F08 报修管理': '用独立 TEST_ 报修单完整走通「提交 pending → 受理 processing → 完结 resolved → 删除」，同时验证触发器自动填充 resolved_at。',
  'F09 卫生检查': '验证历史查询、新增记录，并在 API 层与 DB 层分别验证 CHECK 约束拒绝非法分数。',
  'F10 访客登记': '用独立 TEST_ 访客走通「来访登记 → 离开登记 → 删除」，验证 leave_time 自动填充。',
  'F11 水电缴费': '验证账单查询、欠费筛选与视图一致性、缴费状态流转与触发器自动填 paid_at（测试后恢复原值），以及隔离月份的批量账单生成。',
  'F12 设备上报': '验证设备密钥鉴权（缺失/错误）、env / energy / access 三类报文落库、参数与房间校验，以及模拟器实时上报链路。',
  'RBAC 角色权限': '用 stu001 验证管理类写操作被拒、用 manager / admin 验证放行，并核对不存在记录的写操作影响行数。',
  '数据库对象': '核对 13 张表、6 视图 / 6 触发器 / 3 存储过程 / 14 外键 / 4 CHECK，逐一验证视图可查、CHECK 与外键拒绝非法值、触发器联动与存储过程出账。',
  '回归专项': '对开发期三个历史缺陷 DEF-01 / DEF-02 / DEF-03 逐一复测。',
  '构建与静态': '执行 server 全量 node --check、Vue SFC 编译、web 目录 npm run build，并记录真实耗时与警告。',
  '清理复核': '确认全部 TEST_ 隔离数据已清除、演示数据计数与测试前快照一致、账单状态原值已恢复，并给出清理后的最终真实基线。'
};

let out = '';
out += '# 系统测试记录\n\n';
out += '> 测试日期：2026-11-10　　测试人：____________　　交叉测试人：____________\n';
out += '> 测试环境：Windows 11 / Node.js v22.22.2 / npm 10.9.7 / MySQL 8.0.46（utf8mb4）/ Vue 3 + Element Plus\n';
out += '> 被测服务：`http://localhost:9090`（复用主理人已启动并确认健康的后端，本次未另起服务、未停止 9090 进程）\n';
out += '> 实测时间：' + M.startedAt + ' ~ ' + M.finishedAt + '，脚本总耗时 ' + (M.durationMs / 1000).toFixed(1) + ' s\n';
out += '> 执行方式：`node server/scripts/qa-full-test.js`，用 Node.js `fetch` 真实调用 9090 接口、用 `mysql2` 真实直连 `smart_dormitory` 查库、用 `node --check` / `@vue/compiler-sfc` / `npm run build` 真实做静态与构建检查\n';
out += '> 原始数据：`server/scripts/qa-results.json`（103 条结构化结果）、`server/scripts/qa-digest.txt`、`server/scripts/qa-build.log`\n';
out += '> 说明：本次未使用 Navicat 与浏览器，数据库核对全部经 mysql2 完成；所有「实际结果」列均为脚本真实输出，未沿用任何历史测试值。\n\n';

/* 一、测试方法 */
out += '## 一、采用的测试方法\n\n';
out += '本次按「先说明测试方法，再按实现的功能模块逐项说明做了哪些测试」组织，采用以下五种方法，用例编号与功能模块一一对应：\n\n';
out += '（1）**黑盒功能测试**：不依赖代码实现，依据第 1 部分 1.3 节功能需求表 F01～F12 逐项设计用例，检查输入、响应结构 `{ status, message, data }`、页面数据来源与业务状态流转是否符合需求；覆盖正确/错误输入、参数缺失、不存在的资源等边界。\n\n';
out += '（2）**接口级测试**：用 Node.js `fetch` 直接调用 REST 接口，逐条记录真实 HTTP 状态码与响应体片段；分别覆盖匿名访问、有效 JWT、无效 JWT、缺失/错误 `X-Device-Key` 四类鉴权情形，并用 `Authorization` 头传递 JWT。\n\n';
out += '（3）**数据库对象测试**：用 `mysql2` 直连 `smart_dormitory`，查 `information_schema` 核对对象数量，逐一 `SELECT` 验证视图可查，用独立测试数据验证 CHECK 约束与外键拒绝非法值、触发器自动维护字段与阈值告警、存储过程出账与报表。\n\n';
out += '（4）**静态与构建测试**：对 `server` 全量 `.js` 执行 `node --check`，用 `@vue/compiler-sfc` 编译全部 `.vue` 单文件组件，并在 `web` 目录真实执行 `npm run build`，记录真实耗时与警告内容。\n\n';
out += '（5）**回归测试**：对开发期定位并修复的 DEF-01（登录 token 取值）、DEF-02（聚合值类型）、DEF-03（`/api/me` 鉴权）补充专项用例，确认修复后不复现且未引入新回归。\n\n';
out += '**测试数据隔离约定**：凡涉及写操作的用例，一律使用 `TEST_` 前缀的独立楼栋/房间/学生/卡号与隔离月份（2030-01、2030-02），用例结束或统一清理阶段立即删除；缴费流转只取一条已有账单，测试后把 `status` 与 `paid_at` 恢复原值。清理后复核演示数据计数与测试前快照完全一致。\n\n';

/* 二、按功能模块的用例 */
out += '## 二、功能测试用例（按功能模块逐项组织）\n\n';
const SECTION = {
  'RBAC 角色权限': '## 三、RBAC 角色权限测试',
  '数据库对象': '## 四、数据库对象测试',
  '回归专项': '## 五、历史缺陷回归专项',
  '构建与静态': '## 六、构建与静态检查',
  '清理复核': '## 七、清理与演示数据完整性复核'
};
for (const mod of ORDER) {
  const rows = mod === 'RBAC 角色权限' ? byIds(['TR-1', 'TR-2', 'TR-3', 'TR-4', 'TR-5', 'TR-6', 'TR-7', 'TR-8', 'TR-10', 'TR-9']) : pick(mod);
  if (!rows.length) continue;
  if (SECTION[mod]) {
    out += SECTION[mod] + '\n\n';
    out += MODNOTE[mod] + '\n\n';
  } else {
    out += '### ' + (CAPTION[mod] || mod) + '（' + mod + '）\n\n';
    out += MODNOTE[mod] + '\n\n';
  }
  out += '<!-- CAPTION: ' + (CAPTION[mod] || mod) + ' -->\n\n';
  out += table(rows) + '\n\n';
}

/* 三、缺陷与风险 */
out += '## 八、本次实测发现的缺陷与风险\n\n';
out += '按 QA 严重度分级（critical / high / medium / low）与类别（functional / console / content / performance / data）分类。以下均为本次真实实测发现，未沿用历史缺陷记录。\n\n';
out += '<!-- CAPTION: 表8-1 缺陷与风险清单 -->\n\n';
out += '| 编号 | 严重度 | 类别 | 问题 | 真实证据 | 影响 | 建议 |\n| --- | --- | --- | --- | --- | --- | --- |\n';
out += '| QA-R01 | medium | console / functional | 所有业务失败（含鉴权失败、设备密钥拒绝）均返回 **HTTP 200**，仅靠响应体 `status` 字段表达失败，`status:403` 并非 HTTP 403 | T12-1/T12-2：`HTTP 200 / body.status=403`；T07-4、TR-1/3/5/8 同类 | 标准 HTTP 客户端、网关、APM 无法按状态码识别鉴权失败；报告若写「返回 403」不严谨 | 报告统一表述为「响应体 `status=403`（HTTP 200）」；后续可在 `fail()` 中改为 `res.status(code).json(...)` |\n';
out += '| QA-R02 | low | functional | 对不存在记录的写操作未校验 `affectedRows`，仍返回「成功」 | TR-10：`PUT /api/students/999999` 返回 `{"status":0,"message":"更新成功"}`，DB 该 id 行数 前=0 后=0；TR-2/4/6/7 同样现象 | 前端会误报操作成功 | 路由层校验 `result.affectedRows`，为 0 时返回明确提示 |\n';
out += '| QA-R03 | medium | content / data | **环境遗留数据 1 条**：库内测试前即存在 4 栋楼，多出 `id=5「5号宿舍楼」`（0 间房、manager 为 NULL、无摄像头引用），属历史遗留脏数据而非本次测试产生；同时演示数据与报告历史值不符（告警/能耗/账单随时间漂移） | TC-2：测试前快照 楼栋=4/房间=6/学生=8，清理后仍为 4/6/8；TC-1：TEST_ 残留 0；TC-4：清理后 open告警=706、待处理报修=1、欠费账单=7；历史报告写 3/6/8/299/1/2、336.2 m³、1005.2 kWh | 报告数据与答辩现场不一致 | 报告第 4 部分改用本次实测值并注明「测试时刻实测值、数据动态增长」；`id=5` 建议由主理人确认后清理（删除安全：无房间、无摄像头引用），但**本次未擅自删除任何用户数据** |\n';
out += '| QA-R04 | medium | performance / data | IoT 模拟器每 15 s 持续上报，告警表无归档与限流，`open` 告警单调增长 | 两次执行间隔约 3 分钟：open 告警 680 → 704 → 706；T07-1 按类型统计 非法刷卡 278 / 夜不归宿 116 / 违规用电 109 / 长时间滞留 106 / 火灾预警 97 | 大屏「待处理告警」数字过大、列表查询变慢、答辩演示观感受影响 | 答辩前临时关闭 `SIMULATOR` 或归档历史告警；报告注明数值随模拟器实时变化 |\n';
out += '| QA-R05 | low | data | 演示账单存在 `status=paid` 但 `paid_at IS NULL`，与 `trg_payment_bu` 的语义不一致 | TC-4 实测该情形 **1 条**（`payment.id=3`，`2026-10`，total 113.50） | 缴费时间展示缺失，数据统计口径不一致 | 初始化数据时补齐 `paid_at` 或把该行改回 `unpaid` |\n';
out += '| QA-R06 | low | performance / content | 前端生产构建耗时与体积警告与历史记录不符 | TB-3：真实耗时 **37.1 s**（历史「约 25 秒」）；`Compiled with 2 warnings`：`chunk-vendors.js 929 KiB`、`js/204.js 1020 KiB`、`app 入口 1.21 MiB`；另有 Node `[DEP0180]` 弃用警告 | 报告构建描述失真；首屏包偏大 | 报告写实测耗时与真实警告；如需优化可对 ECharts / Element Plus 做按需引入 |\n';
out += '| QA-R07 | low | functional | `POST /api/payments/generate` 用 `Math.random()` 生成账单金额，与存储过程 `sp_generate_monthly_bills` 按能耗计价的逻辑不一致 | 阅读 `server/routes/payments.js` 与 `db/objects.sql`；T11-4 实测生成 7 条隔离月份账单，TD-11 实测存储过程按 10 m³/20 kWh 生成 total=42.00 | 账单金额不可复现，与「按能耗折算」的需求描述有偏差 | 报告说明该接口为演示占位逻辑，或改为调用存储过程 |\n';
out += '| QA-R08 | low | 测试过程（已修正） | **用例设计缺陷 1 项**：TC-2「演示数据计数未受影响」初版断言硬编码「楼栋=3」，与实测环境基线 4 栋不符，导致首轮误判 1 项失败；并非系统功能缺陷 | 首轮 `qa-results.json`：101 项 / 99 通过 / 1 失败（TC-2）/ 1 阻塞；`dbBefore.buildingCount=4` 与断言 3 冲突；TC-1 已证实 TEST_ 残留 0 | 结论误判 | 已把断言改为「与测试前基线 `dbBefore` 逐项比对」并复跑，最终 103 项 / 102 通过 / 0 失败 / 1 阻塞；修正后 TC-2 结论为通过 |\n\n';

/* 九、结论 */
const s = M.summary;
out += '## 九、测试结论\n\n';
out += '<!-- CAPTION: 表9-1 用例统计 -->\n\n';
out += '| 统计项 | 数量 |\n| --- | --- |\n';
out += '| 用例总数 | ' + s.total + ' |\n| 通过 | ' + s.pass + ' |\n| 失败 | ' + s.fail + ' |\n| 阻塞（未执行） | ' + s.blocked + ' |\n';
out += '| 通过率（不含阻塞） | ' + (s.pass / (s.total - s.blocked) * 100).toFixed(1) + '% |\n\n';
out += '**按模块分布：**\n\n';
out += '<!-- CAPTION: 表9-2 各模块用例分布 -->\n\n';
out += '| 模块 | 用例数 | 通过 | 失败 | 阻塞 |\n| --- | --- | --- | --- | --- |\n';
for (const mod of ORDER) {
  const m = M.byModule[mod];
  if (!m) continue;
  out += '| ' + md(mod) + ' | ' + m.total + ' | ' + m.pass + ' | ' + m.fail + ' | ' + m.blocked + ' |\n';
}
out += '\n**结论：** 在复用已运行的 9090 服务、真实直连 MySQL 8.0.46 的前提下，F01～F12 十二个功能模块、RBAC 角色权限、数据库对象、静态与构建检查、三个历史缺陷回归均通过实测；共 ' + s.total + " 项用例，" + s.pass + ' 项通过、' + s.fail + ' 项失败、' + s.blocked + ' 项阻塞。系统功能与数据库对象达到可演示的验收要求。全部 `TEST_` 隔离数据已清除，演示数据计数与测试前快照一致，缴费账单 `status` / `paid_at` 已恢复原值。\n\n';
out += '**用例设计缺陷修正说明（单列）：** 首轮执行时 TC-2 把预期硬编码为「3 栋楼」，但环境基线实测为 4 栋（含历史遗留的 `id=5` 空楼栋），造成 1 项误判失败。经与测试前快照 `dbBefore` 逐项比对确认这属于「用例预期与环境基线不符」，不是系统功能缺陷；已把断言改为与测试前基线逐项比对并整体复跑，最终 TC-2 判定为通过，全量结论修正为 103 / 102 / 0 / 1。该项记为 QA-R08（已修正）。同时单列 **环境遗留数据 1 条**：`dorm_building.id=5「5号宿舍楼」`，manager 为 NULL、无房间与摄像头引用，删除安全；建议由主理人确认后清理，本次测试未擅自删除任何用户数据（QA-R03）。\n\n';
out += '**与主理人只读交叉验证的对齐：** 主理人 10:54–10:56 的只读基线（`GET /api/health` HTTP 200 status=0、17 个鉴权态只读接口全部 status=0、六项统计 4/6/8/679/1/7、6 个聚合值 typeof 全 number、13 表/6 视图/6 触发器/3 存储过程/14 外键/4 CHECK）与本次 10:59 实测完全一致；仅告警数由 679 增长到 704（清理后 706），系模拟器每 15 s 持续上报所致，属正常动态增长，报告应按「测试时刻实测值」表述，不要写死为静态常数。\n\n';
out += '**阻塞项与未执行项（如实标注，未伪造通过）：**\n\n';
out += '1. **TB-4 浏览器端 UI / 兼容性测试（阻塞）**：本次未启动 8080 前端服务，环境无浏览器自动化工具，故桌面 Chrome 与安卓浏览器的界面、响应式与交互测试未执行；前端正确性由 TB-2（15 个 Vue SFC 编译 0 错误）与 TB-3（生产构建成功）以及全部接口级用例覆盖。该项留待人工交叉测试完成。\n';
out += '2. **历史用例中「objects.sql 脚本整体执行 125 条语句」「脚本可重复执行」两项未重跑**：重跑会 DROP/重建视图与触发器，存在破坏运行中演示数据的风险；本次改为通过 `information_schema` 核对对象数量与名称（TD-1、TD-2、TD-12）并逐一验证对象行为，等价覆盖。\n';
out += '3. **交叉测试**：测试人 / 交叉测试人栏位留空，待课程设计成员按模板要求补签。\n\n';
out += '**历史值复核说明：** 旧记录中的「3/6/8/299/1/2」「24.1 ℃ / 54.9 % / 336.2 m³ / 1005.2 kWh」「约 25 秒」「31/31 成功」均为历史测试值，本次未沿用；全部替换为本次真实实测值（详见第二节各表及附录 A）。\n\n';

/* 附录 A */
out += '## 附录 A 关键真实数值汇总（供报告第 4 部分引用）\n\n';
out += '<!-- CAPTION: 表A-1 关键实测数值 -->\n\n';
out += '| 项目 | 本次真实实测值 | 来源用例 |\n| --- | --- | --- |\n';
out += '| 服务健康 | `HTTP 200 {"status":0,"message":"ok"}` | T00-1 |\n';
out += '| MySQL 版本 | `8.0.46` | T00-2 |\n';
out += '| 登录 JWT | admin token 183 字符 / 3 段；manager、stu001 角色分别为 manager、student | T01-1、T01-3 |\n';
out += '| 大屏六项统计（测试时） | 楼栋 4 / 房间 6 / 学生 8 / open 告警 704 / 待处理报修 1 / 欠费账单 7，逐项与 DB 前、后计数一致 | T02-1、T02-2 |\n';
out += '| 聚合值类型 | `avgTemp=24.421622`、`avgHum=55.081156`、`avgPm=49.0938`、`avgCo2=822.244`、`water=763.87`、`electricity=2281.49`，`typeof` 全部为 `number`，`toFixed` 可调用 | T02-3、TG-2 |\n';
out += '| 环境/能耗 DB 复算 | avgTemp 接口 24.42 = DB 24.42；water 接口 763.87 = DB 763.87；electricity 接口 2281.49 = DB 2281.49 | T02-4 |\n';
out += '| 最新告警 | 8 条，8 条均带楼栋名与房间号，与 DB `ORDER BY created_at DESC LIMIT 8` 一致 | T02-5 |\n';
out += '| 环境监测 | 6 个房间最新值；roomId=1 近 24h 采样 512 条且时间升序 | T04-1、T04-2 |\n';
out += '| 能耗监测 | 今日 6 条房间能耗；roomId=1 历史 2 天；`sp_room_energy_report` 首行 fee=579.19 与 3.00/0.60 单价复算一致 | T05-1、T05-2、T05-4 |\n';
out += '| 安防监控 | 门禁流水 20 条、摄像头 4 个、合法卡 8 张（RFID0001～RFID0008）；合法卡 `granted:true`，非法卡 `granted:false` 且联动 1 条「非法刷卡」告警 | T06-1～T06-6 |\n';
out += '| 基础管理 | 演示楼栋 4（含 1 间 0 房间的既有空楼栋）、演示房间 6、演示学生 8；TEST_ 数据增改查均成功 | T03-1～T03-8 |\n';
out += '| 智能预警 | 告警总数 706，按类型 非法刷卡 278 / 夜不归宿 116 / 违规用电 109 / 长时间滞留 106 / 火灾预警 97；open 筛选 704 条与 DB 一致 | T07-1、T07-2 |\n';
out += '| 业务流转 | 报修 2 单、卫生 2 条、访客 1 条、账单 9 条（欠费 7）；四类流转均走通并清理 | T08-1、T09-1、T10-1、T11-1 |\n';
out += '| 触发器 | 报修完结自动填 `resolved_at`、缴费自动填 `paid_at`、学生入住/删除维护 `occupied` 1→0、高温采样自动生成 1 条 `danger` 级火灾预警且 10 分钟内去重 | T08-5、T11-3、TD-9、TD-7、TD-8 |\n';
out += '| 设备上报 | 缺/错密钥 `HTTP 200 body.status=403`；env 落库 recordId=5969（22.50/51.20/33/610）、energy 增量 1.23/4.56、access `granted:true`；近 2 分钟模拟器上报 env 49 条、access 29 条 | T12-1～T12-9 |\n';
out += '| RBAC | student 的 4 组管理类写操作均 `status=403 权限不足`；manager/admin 对应操作 `status=0` 放行；无 token 写操作被拒 | TR-1～TR-9 |\n';
out += '| 数据库对象 | 13 张表；视图 6 / 触发器 6 / 存储过程 3 / 外键 14 / CHECK 4；6 个视图全部可查；CHECK 报 `ER_CHECK_CONSTRAINT_VIOLATED`、外键报 `ER_NO_REFERENCED_ROW_2`；`sp_generate_monthly_bills` 生成 total=42.00 | TD-1～TD-12 |\n';
out += '| 构建与静态 | `node --check` 23 个文件 0 错误（2.9 s）；Vue SFC 15 个 0 错误（0.19 s）；`npm run build` exit 0、真实 37.1 s、生成 dist，2 条体积警告 + Node DEP0180 弃用警告 | TB-1～TB-3 |\n';
out += '| 回归 | DEF-01 `login.vue` 使用 `res.data.token` 且 token 可用于 `/api/me`；DEF-02 六个聚合值均为 `number`；DEF-03 无/有效/无效 token 依次为 拒绝/成功/拒绝 | TG-1～TG-3 |\n';
out += '| 清理后最终基线 | 楼栋 4 / 房间 6 / 学生 8 / open 告警 706 / 待处理报修 1 / 欠费账单 7；`v_room_status=6`、`v_unpaid_bills=7`、`v_open_alerts=706`、`v_student_dorm=8`；TEST_ 残留 0 | TC-1～TC-4 |\n\n';
out += '> 注：IoT 模拟器每 15 s 持续写入，环境与能耗聚合值、open 告警数会随时间小幅增长；上表为 2026-11-10 10:59 执行时刻的真实快照，报告引用时应注明「实测时刻值」。\n';

fs.writeFileSync(path.join(ROOT, 'docs', '测试记录.md'), out, 'utf8');
console.log('RECORD_WRITTEN bytes=' + Buffer.byteLength(out, 'utf8') + ' cases=' + R.length);
