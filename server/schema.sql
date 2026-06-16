-- ============================================
-- VocabMaster - MySQL Database Schema
-- ============================================

CREATE DATABASE IF NOT EXISTS vocabmaster CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE vocabmaster;

-- Users
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  avatar MEDIUMTEXT DEFAULT NULL,
  level VARCHAR(20) DEFAULT 'Beginner',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Topics
CREATE TABLE IF NOT EXISTS topics (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(500) DEFAULT '',
  icon VARCHAR(10) DEFAULT '📚',
  color VARCHAR(20) DEFAULT '#4A90D9',
  bg VARCHAR(20) DEFAULT '#EFF6FF',
  image MEDIUMTEXT DEFAULT NULL,
  level ENUM('Beginner','Intermediate','Advanced') DEFAULT 'Beginner',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Words
CREATE TABLE IF NOT EXISTS words (
  id INT AUTO_INCREMENT PRIMARY KEY,
  topic_id INT NOT NULL,
  
  en VARCHAR(200) NOT NULL,
  vi VARCHAR(300) NOT NULL,
  ipa VARCHAR(200) DEFAULT '',
  type VARCHAR(20) DEFAULT 'n.',
  example VARCHAR(1000) DEFAULT '',
  image MEDIUMTEXT DEFAULT NULL,
  audio VARCHAR(500) DEFAULT '',
  synonyms JSON,
  antonyms JSON,
  status ENUM('new','learning','mastered') DEFAULT 'new',
  ease FLOAT DEFAULT 2.5,
  interval_days INT DEFAULT 0,
  next_review DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);

-- User Progress
CREATE TABLE IF NOT EXISTS user_progress (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  streak INT DEFAULT 0,
  total_words_learned INT DEFAULT 0,
  today_words INT DEFAULT 0,
  daily_goal INT DEFAULT 10,
  last_study_date DATE DEFAULT NULL,
  study_days JSON,
  weekly_data JSON,
  topic_progress JSON,
  achievements JSON,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Topic Reminders (Spaced Repetition)
CREATE TABLE IF NOT EXISTS topic_reminders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  topic_id INT NOT NULL,
  reminder_sequence INT DEFAULT 1,
  scheduled_date DATETIME NOT NULL,
  completed BOOLEAN DEFAULT 0,
  completed_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE,
  INDEX idx_user_date (user_id, scheduled_date),
  INDEX idx_topic_user (topic_id, user_id)
);


