-- 南宁房价周报小程序 - 数据库初始化脚本
-- MySQL 5.7+ 适用

-- 1. 用户表：存储小程序用户的 openid 和基本信息
CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    openid VARCHAR(100) NOT NULL UNIQUE COMMENT '微信用户openid',
    nickname VARCHAR(100) COMMENT '用户昵称',
    avatar VARCHAR(500) COMMENT '头像URL',
    city VARCHAR(50) DEFAULT '南宁' COMMENT '所在城市',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_openid (openid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- 2. 房价数据表：存储南宁各区域每周房价数据
CREATE TABLE IF NOT EXISTS price_data (
    id INT PRIMARY KEY AUTO_INCREMENT,
    district VARCHAR(50) NOT NULL COMMENT '区域名称，如：青秀区、西乡塘区',
    avg_price DECIMAL(10,2) NOT NULL COMMENT '平均房价（元/㎡）',
    change_rate DECIMAL(6,2) COMMENT '环比变化率（%），正数为涨，负数为跌',
    week_label VARCHAR(20) NOT NULL COMMENT '数据所属周，格式：2026-W20',
    data_date DATE NOT NULL COMMENT '数据日期',
    source VARCHAR(50) DEFAULT 'manual' COMMENT '数据来源：manual/anjuku/lianjia',
    raw_data JSON COMMENT '原始爬取数据，备用',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_district_week (district, week_label),
    INDEX idx_data_date (data_date),
    INDEX idx_district (district)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='南宁房价数据表';

-- 3. 订阅记录表：存储用户的订阅意向（一次性订阅需每次授权）
CREATE TABLE IF NOT EXISTS subscriptions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL COMMENT '关联用户ID',
    openid VARCHAR(100) NOT NULL COMMENT '微信用户openid',
    template_id VARCHAR(100) NOT NULL COMMENT '订阅消息模板ID',
    district VARCHAR(50) COMMENT '订阅的区域，NULL表示全部区域',
    subscribed_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '订阅时间',
    last_sent_at DATETIME COMMENT '最近一次推送时间',
    is_active TINYINT DEFAULT 1 COMMENT '是否活跃订阅（0=取消，1=活跃）',
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_openid (openid),
    INDEX idx_district (district),
    INDEX idx_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='订阅记录表';

-- 4. 推送日志表：记录每次推送的结果
CREATE TABLE IF NOT EXISTS push_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    subscription_id INT NOT NULL COMMENT '关联订阅ID',
    openid VARCHAR(100) NOT NULL,
    template_id VARCHAR(100) NOT NULL,
    data_json JSON COMMENT '推送的消息内容JSON',
    status VARCHAR(20) NOT NULL COMMENT 'success/failed',
    error_msg TEXT COMMENT '失败原因',
    pushed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE,
    INDEX idx_openid (openid),
    INDEX idx_pushed_at (pushed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='推送日志表';

-- 5. 初始化示例数据（南宁主要区域 + 示例房价）
-- 插入 2026 年第 20 周（当前周）的示例数据
INSERT INTO price_data (district, avg_price, change_rate, week_label, data_date, source) VALUES
('青秀区', 14800.00, 0.52, '2026-W20', '2026-05-17', 'manual'),
('西乡塘区', 9200.00, -0.35, '2026-W20', '2026-05-17', 'manual'),
('兴宁区', 10500.00, 1.20, '2026-W20', '2026-05-17', 'manual'),
('江南区', 8800.00, -0.80, '2026-W20', '2026-05-17', 'manual'),
('良庆区', 11800.00, 2.10, '2026-W20', '2026-05-17', 'manual'),
('邕宁区', 7800.00, 0.00, '2026-W20', '2026-05-17', 'manual'),
('武鸣区', 5200.00, -0.15, '2026-W20', '2026-05-17', 'manual')
ON DUPLICATE KEY UPDATE
    avg_price = VALUES(avg_price),
    change_rate = VALUES(change_rate),
    source = VALUES(source);
