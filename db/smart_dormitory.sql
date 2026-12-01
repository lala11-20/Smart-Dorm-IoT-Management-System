-- ============================================================
-- 智慧宿舍 IoT 系统 - 数据库脚本 (MySQL 8.0+)
-- 适用工具：Navicat Premium Lite 18
-- 使用方法：
--   1. 在 Navicat 中新建连接 -> 新建数据库 smart_dormitory (字符集 utf8mb4)
--   2. 双击打开该库 -> 右键「运行 SQL 文件」选择本文件执行
--   3. 或在查询窗口直接粘贴执行本文件
-- 说明：用户表(admin)由后端首次启动时自动播种，无需手动插入。
-- ============================================================

CREATE DATABASE IF NOT EXISTS `smart_dormitory`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_general_ci;
USE `smart_dormitory`;

-- 系统用户（管理员/学生）。密码由后端用 bcrypt 加密，初始 admin/admin123 由后端播种。
DROP TABLE IF EXISTS `sys_user`;
CREATE TABLE `sys_user` (
  `id`            INT          NOT NULL AUTO_INCREMENT,
  `username`      VARCHAR(50)  NOT NULL,
  `password`      VARCHAR(100) NOT NULL,
  `role`          VARCHAR(20)  DEFAULT 'student',
  `real_name`     VARCHAR(50)  DEFAULT NULL,
  `student_id`    INT          DEFAULT NULL,
  `dorm_room_id`  INT          DEFAULT NULL,
  `created_at`    DATETIME     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 宿舍楼
DROP TABLE IF EXISTS `dorm_building`;
CREATE TABLE `dorm_building` (
  `id`           INT         NOT NULL AUTO_INCREMENT,
  `name`         VARCHAR(50) NOT NULL,
  `gender`       VARCHAR(10) DEFAULT '男',
  `floor_count`  INT         DEFAULT 6,
  `manager`      VARCHAR(50) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 房间
DROP TABLE IF EXISTS `dorm_room`;
CREATE TABLE `dorm_room` (
  `id`         INT         NOT NULL AUTO_INCREMENT,
  `building_id` INT        NOT NULL,
  `room_no`    VARCHAR(20) NOT NULL,
  `floor`      INT         DEFAULT 1,
  `capacity`   INT         DEFAULT 4,
  `occupied`   INT         DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_building` (`building_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 学生
DROP TABLE IF EXISTS `student`;
CREATE TABLE `student` (
  `id`            INT          NOT NULL AUTO_INCREMENT,
  `student_no`    VARCHAR(30)  NOT NULL,
  `name`          VARCHAR(50)  NOT NULL,
  `gender`        VARCHAR(10)  DEFAULT NULL,
  `phone`         VARCHAR(20)  DEFAULT NULL,
  `class_name`    VARCHAR(50)  DEFAULT NULL,
  `dorm_room_id`  INT          DEFAULT NULL,
  `bed_no`        INT          DEFAULT NULL,
  `status`        VARCHAR(20)  DEFAULT '在读',
  `avatar`        VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_student_no` (`student_no`),
  KEY `idx_room` (`dorm_room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 环境记录（温湿度、空气质量）
DROP TABLE IF EXISTS `env_record`;
CREATE TABLE `env_record` (
  `id`           BIGINT      NOT NULL AUTO_INCREMENT,
  `room_id`      INT         NOT NULL,
  `temperature`  DECIMAL(5,2) DEFAULT NULL,
  `humidity`     DECIMAL(5,2) DEFAULT NULL,
  `pm25`         INT         DEFAULT NULL,
  `co2`          INT         DEFAULT NULL,
  `recorded_at`  DATETIME    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_room_time` (`room_id`, `recorded_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 能耗记录（水/电，按天）
DROP TABLE IF EXISTS `energy_record`;
CREATE TABLE `energy_record` (
  `id`            BIGINT      NOT NULL AUTO_INCREMENT,
  `room_id`       INT         NOT NULL,
  `water`         DECIMAL(8,2) DEFAULT 0,
  `electricity`   DECIMAL(8,2) DEFAULT 0,
  `recorded_date` DATE        DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_room_date` (`room_id`, `recorded_date`),
  KEY `idx_room_date` (`room_id`, `recorded_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 门禁记录
DROP TABLE IF EXISTS `access_record`;
CREATE TABLE `access_record` (
  `id`           BIGINT      NOT NULL AUTO_INCREMENT,
  `room_id`      INT         DEFAULT NULL,
  `person_name`  VARCHAR(50) DEFAULT NULL,
  `direction`    VARCHAR(10) DEFAULT 'in',
  `method`       VARCHAR(20) DEFAULT 'card',
  `recorded_at`  DATETIME    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_room_time` (`room_id`, `recorded_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 摄像头（安防）
DROP TABLE IF EXISTS `camera`;
CREATE TABLE `camera` (
  `id`           INT         NOT NULL AUTO_INCREMENT,
  `building_id`  INT         DEFAULT NULL,
  `name`         VARCHAR(50) DEFAULT NULL,
  `rtsp`         VARCHAR(255) DEFAULT NULL,
  `status`       VARCHAR(20) DEFAULT 'online',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 告警
DROP TABLE IF EXISTS `alert`;
CREATE TABLE `alert` (
  `id`           BIGINT      NOT NULL AUTO_INCREMENT,
  `type`         VARCHAR(30) NOT NULL,
  `room_id`      INT         DEFAULT NULL,
  `level`        VARCHAR(10) DEFAULT 'warning',
  `message`      VARCHAR(255) DEFAULT NULL,
  `status`       VARCHAR(20) DEFAULT 'open',
  `handled_by`   VARCHAR(50) DEFAULT NULL,
  `handled_at`   DATETIME    DEFAULT NULL,
  `created_at`   DATETIME    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_status_time` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 报修
DROP TABLE IF EXISTS `repair`;
CREATE TABLE `repair` (
  `id`           BIGINT      NOT NULL AUTO_INCREMENT,
  `room_id`      INT         DEFAULT NULL,
  `student_id`   INT         DEFAULT NULL,
  `category`     VARCHAR(30) DEFAULT NULL,
  `description`  VARCHAR(500) DEFAULT NULL,
  `status`       VARCHAR(20) DEFAULT 'pending',
  `handler`      VARCHAR(50) DEFAULT NULL,
  `resolved_at`  DATETIME    DEFAULT NULL,
  `created_at`   DATETIME    DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 卫生检查
DROP TABLE IF EXISTS `hygiene_check`;
CREATE TABLE `hygiene_check` (
  `id`          BIGINT      NOT NULL AUTO_INCREMENT,
  `room_id`     INT         DEFAULT NULL,
  `checker`     VARCHAR(50) DEFAULT NULL,
  `score`       INT         DEFAULT 0,
  `comment`     VARCHAR(500) DEFAULT NULL,
  `check_date`  DATE        DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 访客
DROP TABLE IF EXISTS `visitor`;
CREATE TABLE `visitor` (
  `id`            BIGINT      NOT NULL AUTO_INCREMENT,
  `name`          VARCHAR(50) DEFAULT NULL,
  `phone`         VARCHAR(20) DEFAULT NULL,
  `visit_room_id` INT         DEFAULT NULL,
  `reason`        VARCHAR(255) DEFAULT NULL,
  `visit_time`    DATETIME    DEFAULT NULL,
  `leave_time`    DATETIME    DEFAULT NULL,
  `register_by`   VARCHAR(50) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 水电费账单
DROP TABLE IF EXISTS `payment`;
CREATE TABLE `payment` (
  `id`           BIGINT       NOT NULL AUTO_INCREMENT,
  `room_id`      INT          DEFAULT NULL,
  `bill_month`   VARCHAR(7)   DEFAULT NULL,
  `water_fee`    DECIMAL(8,2) DEFAULT 0,
  `electric_fee` DECIMAL(8,2) DEFAULT 0,
  `total`        DECIMAL(8,2) DEFAULT 0,
  `status`       VARCHAR(20)  DEFAULT 'unpaid',
  `paid_at`      DATETIME     DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_room_month` (`room_id`, `bill_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ===================== 初始演示数据 =====================

INSERT INTO `dorm_building` (`id`, `name`, `gender`, `floor_count`, `manager`) VALUES
(1, '1号宿舍楼', '男', 6, '王宿管'),
(2, '2号宿舍楼', '女', 6, '李宿管'),
(3, '3号宿舍楼', '男', 6, '赵宿管');

INSERT INTO `dorm_room` (`id`, `building_id`, `room_no`, `floor`, `capacity`, `occupied`) VALUES
(1, 1, '101', 1, 4, 4),
(2, 1, '102', 1, 4, 3),
(3, 1, '201', 2, 4, 4),
(4, 2, '101', 1, 4, 2),
(5, 2, '102', 1, 4, 4),
(6, 3, '301', 3, 4, 4);

INSERT INTO `student` (`student_no`, `name`, `gender`, `phone`, `class_name`, `dorm_room_id`, `bed_no`, `status`) VALUES
('2023001', '张伟', '男', '13800000001', '计算机2301', 1, 1, '在读'),
('2023002', '李娜', '女', '13800000002', '计算机2301', 5, 1, '在读'),
('2023003', '王芳', '女', '13800000003', '软件2302', 5, 2, '在读'),
('2023004', '刘强', '男', '13800000004', '网络2301', 1, 2, '在读'),
('2023005', '陈静', '女', '13800000005', '软件2302', 4, 1, '在读'),
('2023006', '杨洋', '男', '13800000006', '网络2301', 3, 1, '在读'),
('2023007', '赵磊', '男', '13800000007', '计算机2301', 1, 3, '在读'),
('2023008', '孙丽', '女', '13800000008', '软件2302', 5, 3, '在读');

INSERT INTO `camera` (`building_id`, `name`, `status`) VALUES
(1, '1号楼-大门', 'online'),
(1, '1号楼-走廊', 'online'),
(2, '2号楼-大门', 'online'),
(3, '3号楼-大门', 'offline');

-- 预置几条业务数据，使界面在模拟器运行前也不空
INSERT INTO `repair` (`room_id`, `student_id`, `category`, `description`, `status`) VALUES
(1, 1, '水电', '洗手间水龙头漏水', 'pending'),
(3, 6, '家具', '衣柜门合页松动', 'processing');

INSERT INTO `hygiene_check` (`room_id`, `checker`, `score`, `comment`, `check_date`) VALUES
(1, '王宿管', 92, '整洁，地面干净', CURDATE()),
(2, '王宿管', 78, '桌面较乱', CURDATE());

INSERT INTO `visitor` (`name`, `phone`, `visit_room_id`, `reason`, `visit_time`, `register_by`) VALUES
('周明', '13900000001', 1, '家长探望', NOW(), '王宿管');

INSERT INTO `payment` (`room_id`, `bill_month`, `water_fee`, `electric_fee`, `total`, `status`) VALUES
(1, '2026-10', 15.50, 82.00, 97.50, 'unpaid'),
(2, '2026-10', 12.00, 65.50, 77.50, 'unpaid'),
(3, '2026-10', 18.30, 95.20, 113.50, 'paid');

INSERT INTO `alert` (`type`, `room_id`, `level`, `message`, `status`) VALUES
('违规用电', 3, 'warning', '302室用电负荷异常升高', 'open'),
('夜不归宿', 2, 'warning', '102室有床位整夜无门禁记录', 'open');
