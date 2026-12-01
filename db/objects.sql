USE `smart_dormitory`;

-- ============================================================
-- 一、RFID 识别字段扩展（物联网身份识别）
--    学生持 RFID 卡刷卡进出；门禁记录保存卡号与判定结果。
-- ============================================================

SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `student` ADD COLUMN `rfid_card` VARCHAR(30) NULL',
    'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student' AND COLUMN_NAME = 'rfid_card'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `access_record` ADD COLUMN `card_no` VARCHAR(30) NULL',
    'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'access_record' AND COLUMN_NAME = 'card_no'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `access_record` ADD COLUMN `result` VARCHAR(10) DEFAULT ''granted''',
    'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'access_record' AND COLUMN_NAME = 'result'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

-- 卡号唯一（允许多个 NULL；MySQL 唯一索引中 NULL 不冲突）
SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `student` ADD UNIQUE KEY `uk_rfid_card` (`rfid_card`)',
    'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student' AND INDEX_NAME = 'uk_rfid_card'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

-- 为演示学生分配卡号（幂等：仅填充空值）
UPDATE `student` SET `rfid_card` = CONCAT('RFID', LPAD(`id`, 4, '0')) WHERE `rfid_card` IS NULL;

-- ============================================================
-- 二、约束：CHECK 域完整性 + 外键引用完整性
--    外键统一命名 fk_xxx；用 information_schema 判断是否已存在，保证可重复执行。
--    删除语义说明：
--      · 删宿舍楼 -> 级联删该楼房间 -> 级联删该房间的监测/账单/告警历史
--      · 删房间   -> 学生、访客、卫生记录的外键置 NULL（保留历史）
--      · 删学生   -> 报修单的 student_id 置 NULL
-- ============================================================

-- 2.1 CHECK 约束（MySQL 8.0.16+ 生效）
SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `hygiene_check` ADD CONSTRAINT `ck_hygiene_score` CHECK (`score` BETWEEN 0 AND 100)',
    'SELECT 1')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'hygiene_check' AND CONSTRAINT_NAME = 'ck_hygiene_score'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `payment` ADD CONSTRAINT `ck_payment_total` CHECK (`total` >= 0 AND `water_fee` >= 0 AND `electric_fee` >= 0)',
    'SELECT 1')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'payment' AND CONSTRAINT_NAME = 'ck_payment_total'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `dorm_room` ADD CONSTRAINT `ck_room_capacity` CHECK (`capacity` > 0 AND `occupied` >= 0)',
    'SELECT 1')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'dorm_room' AND CONSTRAINT_NAME = 'ck_room_capacity'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `env_record` ADD CONSTRAINT `ck_env_temp` CHECK (`temperature` BETWEEN -50 AND 100)',
    'SELECT 1')
  FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'env_record' AND CONSTRAINT_NAME = 'ck_env_temp'
);
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

-- 2.2 外键（每段三行：判断 -> 动态 SQL -> 执行）
SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `dorm_room` ADD CONSTRAINT `fk_room_building` FOREIGN KEY (`building_id`) REFERENCES `dorm_building`(`id`) ON DELETE CASCADE','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='dorm_room' AND CONSTRAINT_NAME='fk_room_building');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `student` ADD CONSTRAINT `fk_student_room` FOREIGN KEY (`dorm_room_id`) REFERENCES `dorm_room`(`id`) ON DELETE SET NULL','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='student' AND CONSTRAINT_NAME='fk_student_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `env_record` ADD CONSTRAINT `fk_env_room` FOREIGN KEY (`room_id`) REFERENCES `dorm_room`(`id`) ON DELETE CASCADE','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='env_record' AND CONSTRAINT_NAME='fk_env_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `energy_record` ADD CONSTRAINT `fk_energy_room` FOREIGN KEY (`room_id`) REFERENCES `dorm_room`(`id`) ON DELETE CASCADE','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='energy_record' AND CONSTRAINT_NAME='fk_energy_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `access_record` ADD CONSTRAINT `fk_access_room` FOREIGN KEY (`room_id`) REFERENCES `dorm_room`(`id`) ON DELETE CASCADE','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='access_record' AND CONSTRAINT_NAME='fk_access_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `camera` ADD CONSTRAINT `fk_camera_building` FOREIGN KEY (`building_id`) REFERENCES `dorm_building`(`id`) ON DELETE SET NULL','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='camera' AND CONSTRAINT_NAME='fk_camera_building');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `alert` ADD CONSTRAINT `fk_alert_room` FOREIGN KEY (`room_id`) REFERENCES `dorm_room`(`id`) ON DELETE CASCADE','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='alert' AND CONSTRAINT_NAME='fk_alert_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `repair` ADD CONSTRAINT `fk_repair_room` FOREIGN KEY (`room_id`) REFERENCES `dorm_room`(`id`) ON DELETE CASCADE','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='repair' AND CONSTRAINT_NAME='fk_repair_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `repair` ADD CONSTRAINT `fk_repair_student` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE SET NULL','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='repair' AND CONSTRAINT_NAME='fk_repair_student');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `hygiene_check` ADD CONSTRAINT `fk_hygiene_room` FOREIGN KEY (`room_id`) REFERENCES `dorm_room`(`id`) ON DELETE SET NULL','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='hygiene_check' AND CONSTRAINT_NAME='fk_hygiene_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `visitor` ADD CONSTRAINT `fk_visitor_room` FOREIGN KEY (`visit_room_id`) REFERENCES `dorm_room`(`id`) ON DELETE SET NULL','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='visitor' AND CONSTRAINT_NAME='fk_visitor_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `payment` ADD CONSTRAINT `fk_payment_room` FOREIGN KEY (`room_id`) REFERENCES `dorm_room`(`id`) ON DELETE CASCADE','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='payment' AND CONSTRAINT_NAME='fk_payment_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `sys_user` ADD CONSTRAINT `fk_user_student` FOREIGN KEY (`student_id`) REFERENCES `student`(`id`) ON DELETE SET NULL','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='sys_user' AND CONSTRAINT_NAME='fk_user_student');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

SET @ddl = (SELECT IF(COUNT(*)=0,'ALTER TABLE `sys_user` ADD CONSTRAINT `fk_user_room` FOREIGN KEY (`dorm_room_id`) REFERENCES `dorm_room`(`id`) ON DELETE SET NULL','SELECT 1') FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='sys_user' AND CONSTRAINT_NAME='fk_user_room');
PREPARE st FROM @ddl; EXECUTE st; DEALLOCATE PREPARE st;

-- ============================================================
-- 三、视图（外模式）
--    v_env_latest   : 辅助视图，每个房间最新一条环境采样时间
--    v_room_status  : 宿管外模式，房间实时状态一屏可见
--    v_unpaid_bills : 缴费外模式
--    v_open_alerts  : 预警外模式
--    v_student_dorm : 学生外模式（只看住宿信息，屏蔽管理字段）
--    MySQL 视图不允许 FROM 子句中出现派生表，故拆成两层视图。
-- ============================================================

DROP VIEW IF EXISTS `v_room_status`;
DROP VIEW IF EXISTS `v_unpaid_bills`;
DROP VIEW IF EXISTS `v_open_alerts`;
DROP VIEW IF EXISTS `v_student_dorm`;
DROP VIEW IF EXISTS `v_room_env`;
DROP VIEW IF EXISTS `v_env_latest`;

CREATE VIEW `v_env_latest` AS
  SELECT `room_id`, MAX(`recorded_at`) AS `last_at`
  FROM `env_record` GROUP BY `room_id`;

CREATE VIEW `v_room_env` AS
  SELECT e.`room_id`, e.`temperature`, e.`humidity`, e.`pm25`, e.`co2`, e.`recorded_at`
  FROM `env_record` e
  JOIN `v_env_latest` t ON e.`room_id` = t.`room_id` AND e.`recorded_at` = t.`last_at`;

CREATE VIEW `v_room_status` AS
  SELECT
    b.`name`            AS `building_name`,
    r.`id`              AS `room_id`,
    r.`room_no`,
    r.`floor`,
    r.`capacity`,
    r.`occupied`,
    ve.`temperature`,
    ve.`humidity`,
    ve.`pm25`,
    ve.`co2`,
    ve.`recorded_at`    AS `env_time`,
    (SELECT COUNT(*) FROM `alert` a WHERE a.`room_id` = r.`id` AND a.`status` = 'open') AS `open_alerts`,
    (SELECT COALESCE(SUM(p.`total`), 0) FROM `payment` p WHERE p.`room_id` = r.`id` AND p.`status` = 'unpaid') AS `unpaid_total`
  FROM `dorm_room` r
  JOIN `dorm_building` b ON r.`building_id` = b.`id`
  LEFT JOIN `v_room_env` ve ON ve.`room_id` = r.`id`;

CREATE VIEW `v_unpaid_bills` AS
  SELECT p.`id`, p.`bill_month`, b.`name` AS `building_name`, r.`room_no`,
         p.`water_fee`, p.`electric_fee`, p.`total`, p.`status`, p.`paid_at`
  FROM `payment` p
  JOIN `dorm_room` r ON p.`room_id` = r.`id`
  JOIN `dorm_building` b ON r.`building_id` = b.`id`
  WHERE p.`status` = 'unpaid';

CREATE VIEW `v_open_alerts` AS
  SELECT a.`id`, a.`type`, a.`level`, a.`message`, a.`status`, a.`created_at`,
         b.`name` AS `building_name`, r.`room_no`
  FROM `alert` a
  LEFT JOIN `dorm_room` r ON a.`room_id` = r.`id`
  LEFT JOIN `dorm_building` b ON r.`building_id` = b.`id`
  WHERE a.`status` = 'open';

CREATE VIEW `v_student_dorm` AS
  SELECT s.`id`, s.`student_no`, s.`name`, s.`class_name`, s.`rfid_card`, s.`status`,
         b.`name` AS `building_name`, r.`room_no`, s.`bed_no`
  FROM `student` s
  LEFT JOIN `dorm_room` r ON s.`dorm_room_id` = r.`id`
  LEFT JOIN `dorm_building` b ON r.`building_id` = b.`id`;

-- ============================================================
-- 四、触发器
--    1) 学生入住/退宿/调寝时自动维护 dorm_room.occupied（引用完整性 + 数据一致性）
--    2) 报修完结、账单缴费时自动填写时间戳（业务规则下沉到数据库）
--    3) 环境采样超阈值时自动产生告警（物联网感知 -> 数据库级预警）
-- ============================================================

DROP TRIGGER IF EXISTS `trg_student_ai`;
DROP TRIGGER IF EXISTS `trg_student_ad`;
DROP TRIGGER IF EXISTS `trg_student_au`;
DROP TRIGGER IF EXISTS `trg_repair_bu`;
DROP TRIGGER IF EXISTS `trg_payment_bu`;
DROP TRIGGER IF EXISTS `trg_env_ai_alert`;

DELIMITER $$

CREATE TRIGGER `trg_student_ai` AFTER INSERT ON `student` FOR EACH ROW
BEGIN
  IF NEW.`dorm_room_id` IS NOT NULL AND NEW.`status` = '在读' THEN
    UPDATE `dorm_room` SET `occupied` = `occupied` + 1 WHERE `id` = NEW.`dorm_room_id`;
  END IF;
END$$

CREATE TRIGGER `trg_student_ad` AFTER DELETE ON `student` FOR EACH ROW
BEGIN
  IF OLD.`dorm_room_id` IS NOT NULL AND OLD.`status` = '在读' THEN
    UPDATE `dorm_room` SET `occupied` = GREATEST(`occupied` - 1, 0) WHERE `id` = OLD.`dorm_room_id`;
  END IF;
END$$

CREATE TRIGGER `trg_student_au` AFTER UPDATE ON `student` FOR EACH ROW
BEGIN
  IF OLD.`dorm_room_id` IS NOT NULL AND (NEW.`dorm_room_id` <> OLD.`dorm_room_id` OR NEW.`status` <> '在读') THEN
    UPDATE `dorm_room` SET `occupied` = GREATEST(`occupied` - 1, 0) WHERE `id` = OLD.`dorm_room_id`;
  END IF;
  IF NEW.`dorm_room_id` IS NOT NULL AND NEW.`status` = '在读'
     AND (OLD.`dorm_room_id` IS NULL OR NEW.`dorm_room_id` <> OLD.`dorm_room_id` OR OLD.`status` <> '在读') THEN
    UPDATE `dorm_room` SET `occupied` = `occupied` + 1 WHERE `id` = NEW.`dorm_room_id`;
  END IF;
END$$

CREATE TRIGGER `trg_repair_bu` BEFORE UPDATE ON `repair` FOR EACH ROW
BEGIN
  IF NEW.`status` = 'resolved' AND OLD.`status` <> 'resolved' AND NEW.`resolved_at` IS NULL THEN
    SET NEW.`resolved_at` = NOW();
  END IF;
END$$

CREATE TRIGGER `trg_payment_bu` BEFORE UPDATE ON `payment` FOR EACH ROW
BEGIN
  IF NEW.`status` = 'paid' AND OLD.`status` <> 'paid' AND NEW.`paid_at` IS NULL THEN
    SET NEW.`paid_at` = NOW();
  END IF;
END$$

-- 温度 / CO2 超阈值自动告警；10 分钟内同房间同类型不重复
CREATE TRIGGER `trg_env_ai_alert` AFTER INSERT ON `env_record` FOR EACH ROW
BEGIN
  IF NEW.`temperature` >= 45 OR NEW.`co2` >= 1500 THEN
    IF (SELECT COUNT(*) FROM `alert`
        WHERE `room_id` = NEW.`room_id` AND `type` = '火灾预警' AND `status` = 'open'
          AND `created_at` >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)) = 0 THEN
      INSERT INTO `alert` (`type`, `room_id`, `level`, `message`, `status`)
      VALUES ('火灾预警', NEW.`room_id`, 'danger',
              CONCAT('房间', NEW.`room_id`, ' 温度/CO₂ 超阈值，疑似火情'), 'open');
    END IF;
  END IF;
END$$

DELIMITER ;

-- 校准历史数据，使 occupied 与实际在读学生数一致（触发器负责之后的增量维护）
UPDATE `dorm_room` r
SET `occupied` = (SELECT COUNT(*) FROM `student` s WHERE s.`dorm_room_id` = r.`id` AND s.`status` = '在读');

-- ============================================================
-- 五、存储过程
--    sp_generate_monthly_bills : 按月份能耗批量生成水电费账单
--    sp_room_energy_report     : 某房间近 N 天能耗明细与合计
--    sp_close_stale_alerts     : 批量关闭过期低级别告警（数据维护）
-- ============================================================

DROP PROCEDURE IF EXISTS `sp_generate_monthly_bills`;
DROP PROCEDURE IF EXISTS `sp_room_energy_report`;
DROP PROCEDURE IF EXISTS `sp_close_stale_alerts`;

DELIMITER $$

CREATE PROCEDURE `sp_generate_monthly_bills`(IN `p_month` VARCHAR(7), OUT `p_count` INT)
BEGIN
  -- 单价：水 3.00 元/m³，电 0.60 元/kWh（演示值，可按学校标准调整）
  INSERT INTO `payment` (`room_id`, `bill_month`, `water_fee`, `electric_fee`, `total`, `status`)
  SELECT e.`room_id`, `p_month`,
         ROUND(SUM(e.`water`) * 3.00, 2),
         ROUND(SUM(e.`electricity`) * 0.60, 2),
         ROUND(SUM(e.`water`) * 3.00 + SUM(e.`electricity`) * 0.60, 2),
         'unpaid'
  FROM `energy_record` e
  WHERE DATE_FORMAT(e.`recorded_date`, '%Y-%m') = `p_month`
  GROUP BY e.`room_id`
  ON DUPLICATE KEY UPDATE
    `water_fee` = VALUES(`water_fee`),
    `electric_fee` = VALUES(`electric_fee`),
    `total` = VALUES(`total`);
  SET `p_count` = ROW_COUNT();
END$$

CREATE PROCEDURE `sp_room_energy_report`(IN `p_room_id` INT, IN `p_days` INT)
BEGIN
  SELECT `recorded_date`, `water`, `electricity`,
         ROUND(`water` * 3.00 + `electricity` * 0.60, 2) AS `fee`
  FROM `energy_record`
  WHERE `room_id` = `p_room_id`
    AND `recorded_date` >= DATE_SUB(CURDATE(), INTERVAL `p_days` DAY)
  ORDER BY `recorded_date` ASC;
END$$

CREATE PROCEDURE `sp_close_stale_alerts`(IN `p_days` INT, OUT `p_affected` INT)
BEGIN
  UPDATE `alert`
  SET `status` = 'resolved', `handled_by` = '系统自动', `handled_at` = NOW()
  WHERE `status` = 'open' AND `level` = 'info'
    AND `created_at` < DATE_SUB(NOW(), INTERVAL `p_days` DAY);
  SET `p_affected` = ROW_COUNT();
END$$

DELIMITER ;

-- ============================================================
-- 六、三种角色的演示账号（bcrypt 哈希，密码见 README）
--    admin   系统管理员（由后端首启播种，此处不重复插入）
--    manager 宿管
--    stu001  学生（绑定 1 号房间 / 张伟）
-- ============================================================
INSERT INTO `sys_user` (`username`, `password`, `role`, `real_name`, `student_id`, `dorm_room_id`) VALUES
  ('manager', '$2a$10$K.M6nMvOZnHvl3v022UDbuedKzituIQOQmNi9RsJeeRZrbiX7xCpC', 'manager', '宿管-王老师', NULL, NULL),
  ('stu001',  '$2a$10$qAK03qchAFw04clUT75ihOigu6v9Knqaho49CfxhQbNkp8q./IPp6', 'student', '张伟', 1, 1)
ON DUPLICATE KEY UPDATE `role` = VALUES(`role`);

-- ============================================================
-- 七、执行后自检（Navicat 查询窗口可直接看到结果）
-- ============================================================
SELECT '视图' AS `对象类型`, COUNT(*) AS `数量` FROM information_schema.VIEWS WHERE TABLE_SCHEMA = DATABASE()
UNION ALL SELECT '触发器', COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE()
UNION ALL SELECT '存储过程', COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE'
UNION ALL SELECT '外键', COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'FOREIGN KEY'
UNION ALL SELECT 'CHECK约束', COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK';

SELECT * FROM `v_room_status` LIMIT 6;
SELECT * FROM `v_unpaid_bills` LIMIT 6;
