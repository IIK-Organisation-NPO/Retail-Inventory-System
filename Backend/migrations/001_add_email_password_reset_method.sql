ALTER TABLE PasswordReset
  MODIFY COLUMN ResetMethod ENUM('SMS', 'Email') NOT NULL;
