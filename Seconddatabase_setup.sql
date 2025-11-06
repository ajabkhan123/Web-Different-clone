CREATE DATABASE imei_db;
USE imei_db;

CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    notification_pref ENUM('email', 'sms', 'push') DEFAULT 'email'
);

CREATE TABLE devices (
    device_id INT AUTO_INCREMENT PRIMARY KEY,
    imei VARCHAR(15) NOT NULL UNIQUE,
    device_model VARCHAR(100),
    user_id INT,
    status ENUM('active', 'stolen') DEFAULT 'active',
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

CREATE TABLE reports (
    report_id INT AUTO_INCREMENT PRIMARY KEY,
    imei VARCHAR(15) NOT NULL,
    user_id INT,
    report_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    location VARCHAR(255),
    description TEXT,
    tx_hash VARCHAR(66),
    FOREIGN KEY (imei) REFERENCES devices(imei),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

CREATE TABLE geofences (
    id INT AUTO_INCREMENT PRIMARY KEY,
    imei VARCHAR(15) NOT NULL,
    user_id INT,
    radius INT NOT NULL,
    lat DECIMAL(9,6),
    lng DECIMAL(9,6),
    FOREIGN KEY (imei) REFERENCES devices(imei),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);