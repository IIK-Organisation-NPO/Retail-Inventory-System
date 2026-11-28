-- Retail Inventory System - MySQL schema
-- Database configured in Backend/config/db.js: RuralDigitalRetailDB

CREATE DATABASE IF NOT EXISTS RuralDigitalRetailDB
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE RuralDigitalRetailDB;

SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS role (
  RoleID INT NOT NULL AUTO_INCREMENT,
  RoleName VARCHAR(50) NOT NULL,
  PRIMARY KEY (RoleID),
  UNIQUE KEY uq_role_name (RoleName)
) ENGINE=InnoDB;

INSERT IGNORE INTO role (RoleID, RoleName) VALUES
  (1, 'ADMIN'),
  (2, 'OWNER'),
  (3, 'STAFF'),
  (4, 'SUPPLIER');

CREATE TABLE IF NOT EXISTS owner (
  OwnerID INT NOT NULL AUTO_INCREMENT,
  Name VARCHAR(100) NOT NULL,
  Surname VARCHAR(100) NOT NULL,
  Email VARCHAR(191) NULL,
  MobileNumber VARCHAR(30) NULL,
  Gender VARCHAR(30) NULL,
  Disability BOOLEAN NOT NULL DEFAULT FALSE,
  DisabilityDescription VARCHAR(255) NULL,
  PasswordHash VARCHAR(255) NULL,
  RoleID INT NULL,
  EmailOTP VARCHAR(10) NULL,
  EmailOTPExpiry DATETIME NULL,
  IsEmailVerified BOOLEAN NOT NULL DEFAULT FALSE,
  IsActive BOOLEAN NOT NULL DEFAULT TRUE,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (OwnerID),
  UNIQUE KEY uq_owner_email (Email),
  UNIQUE KEY uq_owner_mobile (MobileNumber),
  KEY idx_owner_role (RoleID),
  CONSTRAINT fk_owner_role FOREIGN KEY (RoleID) REFERENCES role (RoleID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin (
  AdminID INT NOT NULL AUTO_INCREMENT,
  Name VARCHAR(100) NOT NULL,
  Surname VARCHAR(100) NOT NULL,
  Email VARCHAR(191) NOT NULL,
  MobileNumber VARCHAR(30) NULL,
  PasswordHash VARCHAR(255) NULL,
  RoleID INT NULL,
  EmailOTP VARCHAR(10) NULL,
  EmailOTPExpiry DATETIME NULL,
  IsEmailVerified BOOLEAN NOT NULL DEFAULT FALSE,
  IsActive BOOLEAN NOT NULL DEFAULT TRUE,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (AdminID),
  UNIQUE KEY uq_admin_email (Email),
  UNIQUE KEY uq_admin_mobile (MobileNumber),
  KEY idx_admin_role (RoleID),
  CONSTRAINT fk_admin_role FOREIGN KEY (RoleID) REFERENCES role (RoleID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff (
  StaffID INT NOT NULL AUTO_INCREMENT,
  Name VARCHAR(100) NOT NULL,
  Surname VARCHAR(100) NOT NULL,
  Email VARCHAR(191) NULL,
  MobileNumber VARCHAR(30) NULL,
  Gender VARCHAR(30) NULL,
  Disability BOOLEAN NOT NULL DEFAULT FALSE,
  DisabilityDescription VARCHAR(255) NULL,
  PasswordHash VARCHAR(255) NULL,
  RoleID INT NULL,
  Role VARCHAR(100) NULL,
  EmailOTP VARCHAR(10) NULL,
  EmailOTPExpiry DATETIME NULL,
  IsEmailVerified BOOLEAN NOT NULL DEFAULT FALSE,
  IsActive BOOLEAN NOT NULL DEFAULT TRUE,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (StaffID),
  UNIQUE KEY uq_staff_email (Email),
  UNIQUE KEY uq_staff_mobile (MobileNumber),
  KEY idx_staff_role (RoleID),
  CONSTRAINT fk_staff_role FOREIGN KEY (RoleID) REFERENCES role (RoleID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS supplier (
  SupplierID INT NOT NULL AUTO_INCREMENT,
  CompanyName VARCHAR(191) NULL,
  Name VARCHAR(100) NOT NULL,
  Surname VARCHAR(100) NOT NULL,
  Email VARCHAR(191) NULL,
  MobileNumber VARCHAR(30) NULL,
  Gender VARCHAR(30) NULL,
  Disability BOOLEAN NOT NULL DEFAULT FALSE,
  DisabilityDescription VARCHAR(255) NULL,
  PasswordHash VARCHAR(255) NULL,
  RoleID INT NULL,
  EmailOTP VARCHAR(10) NULL,
  EmailOTPExpiry DATETIME NULL,
  IsEmailVerified BOOLEAN NOT NULL DEFAULT FALSE,
  IsActive BOOLEAN NOT NULL DEFAULT TRUE,
  Status VARCHAR(50) NULL,
  ContactPerson VARCHAR(191) NULL,
  Website VARCHAR(255) NULL,
  BusinessAddress VARCHAR(255) NULL,
  PostalAddress VARCHAR(255) NULL,
  Province VARCHAR(100) NULL,
  CipcNumber VARCHAR(100) NULL,
  CategoriesJSON JSON NULL,
  DeliveryAreasJSON JSON NULL,
  DepotsJSON JSON NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (SupplierID),
  UNIQUE KEY uq_supplier_email (Email),
  UNIQUE KEY uq_supplier_mobile (MobileNumber),
  KEY idx_supplier_role (RoleID),
  CONSTRAINT fk_supplier_role FOREIGN KEY (RoleID) REFERENCES role (RoleID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stores (
  StoreID INT NOT NULL AUTO_INCREMENT,
  OwnerID INT NOT NULL,
  StoreName VARCHAR(191) NOT NULL,
  RegistrationNumber VARCHAR(100) NULL,
  ContactNumber VARCHAR(30) NULL,
  Email VARCHAR(191) NULL,
  Province VARCHAR(100) NULL,
  Municipality VARCHAR(100) NULL,
  Address VARCHAR(255) NULL,
  OperatingHours VARCHAR(255) NULL,
  Status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  StoreLogo LONGBLOB NULL,
  LogoFileName VARCHAR(255) NULL,
  LogoFileType VARCHAR(100) NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (StoreID),
  UNIQUE KEY uq_owner_store_name (OwnerID, StoreName),
  KEY idx_store_status (Status),
  CONSTRAINT fk_store_owner FOREIGN KEY (OwnerID) REFERENCES owner (OwnerID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS storeusers (
  StoreUserID INT NOT NULL AUTO_INCREMENT,
  StoreID INT NOT NULL,
  StaffID INT NOT NULL,
  IsActive BOOLEAN NOT NULL DEFAULT TRUE,
  Status VARCHAR(30) NOT NULL DEFAULT 'Active',
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (StoreUserID),
  UNIQUE KEY uq_store_staff (StoreID, StaffID),
  KEY idx_storeusers_staff (StaffID),
  CONSTRAINT fk_storeusers_store FOREIGN KEY (StoreID) REFERENCES stores (StoreID),
  CONSTRAINT fk_storeusers_staff FOREIGN KEY (StaffID) REFERENCES staff (StaffID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS category (
  CategoryID INT NOT NULL AUTO_INCREMENT,
  CategoryName VARCHAR(191) NOT NULL,
  IsActive BOOLEAN NOT NULL DEFAULT TRUE,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (CategoryID),
  UNIQUE KEY uq_category_name (CategoryName)
) ENGINE=InnoDB;

INSERT IGNORE INTO category (CategoryID, CategoryName) VALUES
  (1, 'Groceries'), (2, 'Beverages'), (3, 'Household'),
  (4, 'Personal Care'), (5, 'Stationery'), (6, 'Other');

CREATE TABLE IF NOT EXISTS unitofmeasure (
  UnitOfMeasureID INT NOT NULL AUTO_INCREMENT,
  UnitName VARCHAR(100) NOT NULL,
  PRIMARY KEY (UnitOfMeasureID),
  UNIQUE KEY uq_unit_name (UnitName)
) ENGINE=InnoDB;

INSERT IGNORE INTO unitofmeasure (UnitOfMeasureID, UnitName) VALUES
  (1, 'unit'), (2, 'kg'), (3, 'g'), (4, 'l'), (5, 'ml'), (6, 'mg');

CREATE TABLE IF NOT EXISTS products (
  ProductID INT NOT NULL AUTO_INCREMENT,
  ProductName VARCHAR(191) NOT NULL,
  Name VARCHAR(191) NULL,
  StoreID INT NULL,
  CategoryID INT NULL,
  UnitCost DECIMAL(12,2) NOT NULL DEFAULT 0,
  CostPrice DECIMAL(12,2) NULL,
  SellingPrice DECIMAL(12,2) NOT NULL DEFAULT 0,
  Barcode VARCHAR(100) NULL,
  UnitOfMeasure INT NULL,
  OnHand INT NULL,
  ReorderLevel INT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (ProductID),
  KEY idx_product_category (CategoryID),
  KEY idx_product_unit (UnitOfMeasure),
  KEY idx_product_store (StoreID),
  UNIQUE KEY uq_product_store_barcode (StoreID, Barcode),
  CONSTRAINT fk_product_category FOREIGN KEY (CategoryID) REFERENCES category (CategoryID),
  CONSTRAINT fk_product_unit FOREIGN KEY (UnitOfMeasure) REFERENCES unitofmeasure (UnitOfMeasureID),
  CONSTRAINT fk_product_store FOREIGN KEY (StoreID) REFERENCES stores (StoreID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory (
  InventoryID INT NOT NULL AUTO_INCREMENT,
  StoreID INT NOT NULL,
  ProductID INT NOT NULL,
  Quantity INT NOT NULL DEFAULT 0,
  ReorderLevel INT NOT NULL DEFAULT 15,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (InventoryID),
  UNIQUE KEY uq_store_product (StoreID, ProductID),
  KEY idx_inventory_product (ProductID),
  CONSTRAINT fk_inventory_store FOREIGN KEY (StoreID) REFERENCES stores (StoreID),
  CONSTRAINT fk_inventory_product FOREIGN KEY (ProductID) REFERENCES products (ProductID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventorymovement (
  MovementID INT NOT NULL AUTO_INCREMENT,
  StoreID INT NOT NULL,
  ProductID INT NOT NULL,
  ClientRequestID VARCHAR(64) NULL,
  OwnerID INT NULL,
  StaffID INT NULL,
  MovementType VARCHAR(50) NOT NULL,
  Quantity INT NOT NULL,
  Reason VARCHAR(255) NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (MovementID),
  UNIQUE KEY uq_movement_client_request (ClientRequestID),
  KEY idx_movement_store (StoreID),
  KEY idx_movement_product (ProductID),
  KEY idx_movement_owner (OwnerID),
  KEY idx_movement_staff (StaffID),
  CONSTRAINT fk_movement_store FOREIGN KEY (StoreID) REFERENCES stores (StoreID),
  CONSTRAINT fk_movement_product FOREIGN KEY (ProductID) REFERENCES products (ProductID),
  CONSTRAINT fk_movement_owner FOREIGN KEY (OwnerID) REFERENCES owner (OwnerID),
  CONSTRAINT fk_movement_staff FOREIGN KEY (StaffID) REFERENCES staff (StaffID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales (
  SaleID INT NOT NULL AUTO_INCREMENT,
  StoreID INT NOT NULL,
  ClientRequestID VARCHAR(64) NULL,
  OwnerID INT NULL,
  StaffID INT NULL,
  SaleDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  TotalAmount DECIMAL(12,2) NOT NULL,
  PaymentMethod VARCHAR(30) NOT NULL,
  AmountPaid DECIMAL(12,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (SaleID),
  UNIQUE KEY uq_sales_client_request (ClientRequestID),
  KEY idx_sales_store (StoreID),
  KEY idx_sales_owner (OwnerID),
  KEY idx_sales_staff (StaffID),
  KEY idx_sales_date (SaleDate),
  CONSTRAINT fk_sale_store FOREIGN KEY (StoreID) REFERENCES stores (StoreID),
  CONSTRAINT fk_sale_owner FOREIGN KEY (OwnerID) REFERENCES owner (OwnerID),
  CONSTRAINT fk_sale_staff FOREIGN KEY (StaffID) REFERENCES staff (StaffID)
) ENGINE=InnoDB;

SET @movement_client_request_exists = (
  SELECT COUNT(*)
    FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'inventorymovement'
     AND COLUMN_NAME = 'ClientRequestID'
);
SET @movement_client_request_migration = IF(
  @movement_client_request_exists = 0,
  'ALTER TABLE inventorymovement ADD COLUMN ClientRequestID VARCHAR(64) NULL AFTER ProductID',
  'SELECT 1'
);
PREPARE movement_client_request_stmt FROM @movement_client_request_migration;
EXECUTE movement_client_request_stmt;
DEALLOCATE PREPARE movement_client_request_stmt;

SET @movement_client_request_index_exists = (
  SELECT COUNT(*)
    FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'inventorymovement'
     AND INDEX_NAME = 'uq_movement_client_request'
);
SET @movement_client_request_index_migration = IF(
  @movement_client_request_index_exists = 0,
  'ALTER TABLE inventorymovement ADD UNIQUE KEY uq_movement_client_request (ClientRequestID)',
  'SELECT 1'
);
PREPARE movement_client_request_index_stmt FROM @movement_client_request_index_migration;
EXECUTE movement_client_request_index_stmt;
DEALLOCATE PREPARE movement_client_request_index_stmt;

SET @sales_client_request_exists = (
  SELECT COUNT(*)
    FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'sales'
     AND COLUMN_NAME = 'ClientRequestID'
);
SET @sales_client_request_migration = IF(
  @sales_client_request_exists = 0,
  'ALTER TABLE sales ADD COLUMN ClientRequestID VARCHAR(64) NULL AFTER StoreID',
  'SELECT 1'
);
PREPARE sales_client_request_stmt FROM @sales_client_request_migration;
EXECUTE sales_client_request_stmt;
DEALLOCATE PREPARE sales_client_request_stmt;

SET @sales_client_request_index_exists = (
  SELECT COUNT(*)
    FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'sales'
     AND INDEX_NAME = 'uq_sales_client_request'
);
SET @sales_client_request_index_migration = IF(
  @sales_client_request_index_exists = 0,
  'ALTER TABLE sales ADD UNIQUE KEY uq_sales_client_request (ClientRequestID)',
  'SELECT 1'
);
PREPARE sales_client_request_index_stmt FROM @sales_client_request_index_migration;
EXECUTE sales_client_request_index_stmt;
DEALLOCATE PREPARE sales_client_request_index_stmt;

CREATE TABLE IF NOT EXISTS salesitem (
  SaleItemID INT NOT NULL AUTO_INCREMENT,
  SaleID INT NOT NULL,
  ProductID INT NOT NULL,
  Quantity INT NOT NULL,
  UnitPrice DECIMAL(12,2) NULL,
  PRIMARY KEY (SaleItemID),
  KEY idx_saleitem_sale (SaleID),
  KEY idx_saleitem_product (ProductID),
  CONSTRAINT fk_saleitem_sale FOREIGN KEY (SaleID) REFERENCES sales (SaleID),
  CONSTRAINT fk_saleitem_product FOREIGN KEY (ProductID) REFERENCES products (ProductID)
) ENGINE=InnoDB;

SET @saleitem_unitprice_exists = (
  SELECT COUNT(*)
    FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'salesitem'
     AND COLUMN_NAME = 'UnitPrice'
);
SET @saleitem_unitprice_migration = IF(
  @saleitem_unitprice_exists = 0,
  'ALTER TABLE salesitem ADD COLUMN UnitPrice DECIMAL(12,2) NULL AFTER Quantity',
  'SELECT 1'
);
PREPARE saleitem_unitprice_stmt FROM @saleitem_unitprice_migration;
EXECUTE saleitem_unitprice_stmt;
DEALLOCATE PREPARE saleitem_unitprice_stmt;

CREATE TABLE IF NOT EXISTS ownersettings (
  OwnerSettingID INT NOT NULL AUTO_INCREMENT,
  OwnerID INT NOT NULL,
  Preferences JSON NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (OwnerSettingID),
  UNIQUE KEY uq_owner_settings_owner (OwnerID),
  CONSTRAINT fk_settings_owner FOREIGN KEY (OwnerID) REFERENCES owner (OwnerID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcements (
  AnnouncementID INT NOT NULL AUTO_INCREMENT,
  AdminID INT NOT NULL,
  Title VARCHAR(191) NOT NULL,
  Message TEXT NOT NULL,
  Audience VARCHAR(50) NOT NULL,
  ShowInApp BOOLEAN NOT NULL DEFAULT TRUE,
  SendByEmail BOOLEAN NOT NULL DEFAULT FALSE,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (AnnouncementID),
  KEY idx_announcement_created (CreatedAt),
  CONSTRAINT fk_announcement_admin FOREIGN KEY (AdminID) REFERENCES admin (AdminID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  NotificationID INT NOT NULL AUTO_INCREMENT,
  AnnouncementID INT NULL,
  OwnerID INT NULL,
  StoreID INT NULL,
  Admin_id INT NULL,
  StaffID INT NULL,
  SupplierID INT NULL,
  Title VARCHAR(191) NULL,
  Message TEXT NULL,
  Type VARCHAR(50) NULL,
  NotificationType VARCHAR(50) NULL,
  IsRead BOOLEAN NOT NULL DEFAULT FALSE,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (NotificationID),
  KEY idx_notification_announcement (AnnouncementID),
  KEY idx_notification_owner (OwnerID),
  KEY idx_notification_store (StoreID),
  KEY idx_notification_admin (Admin_id),
  KEY idx_notification_staff (StaffID),
  KEY idx_notification_supplier (SupplierID),
  CONSTRAINT fk_notification_owner FOREIGN KEY (OwnerID) REFERENCES owner (OwnerID),
  CONSTRAINT fk_notification_store FOREIGN KEY (StoreID) REFERENCES stores (StoreID),
  CONSTRAINT fk_notification_admin FOREIGN KEY (Admin_id) REFERENCES admin (AdminID),
  CONSTRAINT fk_notification_announcement FOREIGN KEY (AnnouncementID) REFERENCES announcements (AnnouncementID)
) ENGINE=InnoDB;

SET @announcement_column_exists = (
  SELECT COUNT(*)
    FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'notifications'
     AND COLUMN_NAME = 'AnnouncementID'
);
SET @announcement_migration = IF(
  @announcement_column_exists = 0,
  'ALTER TABLE notifications
     ADD COLUMN AnnouncementID INT NULL,
     ADD KEY idx_notification_announcement (AnnouncementID),
     ADD CONSTRAINT fk_notification_announcement
       FOREIGN KEY (AnnouncementID) REFERENCES announcements (AnnouncementID)',
  'SELECT 1'
);
PREPARE announcement_migration_stmt FROM @announcement_migration;
EXECUTE announcement_migration_stmt;
DEALLOCATE PREPARE announcement_migration_stmt;

CREATE TABLE IF NOT EXISTS auditlog (
  AuditLogID INT NOT NULL AUTO_INCREMENT,
  Admin_id INT NULL,
  Owner_id INT NULL,
  Staff_id INT NULL,
  Supplier_id INT NULL,
  Action VARCHAR(100) NOT NULL,
  Description TEXT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (AuditLogID),
  KEY idx_audit_action (Action),
  KEY idx_audit_created (CreatedAt),
  CONSTRAINT fk_audit_admin FOREIGN KEY (Admin_id) REFERENCES admin (AdminID),
  CONSTRAINT fk_audit_owner FOREIGN KEY (Owner_id) REFERENCES owner (OwnerID),
  CONSTRAINT fk_audit_staff FOREIGN KEY (Staff_id) REFERENCES staff (StaffID),
  CONSTRAINT fk_audit_supplier FOREIGN KEY (Supplier_id) REFERENCES supplier (SupplierID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS passwordreset (
  ResetID INT NOT NULL AUTO_INCREMENT,
  UserType VARCHAR(30) NOT NULL,
  OwnerID INT NULL,
  AdminID INT NULL,
  StaffID INT NULL,
  SupplierID INT NULL,
  ResetMethod VARCHAR(20) NOT NULL,
  Destination VARCHAR(191) NOT NULL,
  OTPHash VARCHAR(255) NOT NULL,
  ExpiresAt DATETIME NOT NULL,
  IsUsed BOOLEAN NOT NULL DEFAULT FALSE,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ResetID),
  KEY idx_passwordreset_destination (UserType, Destination),
  KEY idx_passwordreset_expiry (ExpiresAt)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS supplierquotes (
  QuoteID INT NOT NULL AUTO_INCREMENT,
  SupplierID INT NOT NULL,
  RequestID INT NULL,
  QuoteDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  TotalAmount DECIMAL(12,2) NOT NULL DEFAULT 0,
  Status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (QuoteID),
  KEY idx_supplierquotes_supplier (SupplierID),
  KEY idx_supplierquotes_status (Status),
  CONSTRAINT fk_supplierquote_supplier FOREIGN KEY (SupplierID) REFERENCES supplier (SupplierID)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS synclog (
  SyncLogID INT NOT NULL AUTO_INCREMENT,
  SyncStatus VARCHAR(50) NULL,
  Description VARCHAR(255) NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (SyncLogID),
  KEY idx_synclog_status (SyncStatus),
  KEY idx_synclog_created (CreatedAt)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- Compatibility for code that uses alternate table/casing names.
-- These views are created only on case-sensitive Linux/Unix MySQL servers.
SET @create_pascal_views = IF(@@lower_case_table_names = 0, 'YES', 'NO');

SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Owner AS SELECT * FROM owner', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Admin AS SELECT * FROM admin', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Staff AS SELECT * FROM staff', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Supplier AS SELECT * FROM supplier', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW STORES AS SELECT * FROM stores', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Stores AS SELECT * FROM stores', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW StoreUsers AS SELECT * FROM storeusers', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Category AS SELECT * FROM category', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW UnitOfMeasure AS SELECT * FROM unitofmeasure', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Products AS SELECT * FROM products', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Inventory AS SELECT * FROM inventory', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW InventoryMovement AS SELECT * FROM inventorymovement', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Sales AS SELECT * FROM sales', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW SalesItem AS SELECT * FROM salesitem', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
CREATE OR REPLACE VIEW SaleItems AS SELECT * FROM salesitem;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW OwnerSettings AS SELECT * FROM ownersettings', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW Notifications AS SELECT * FROM notifications', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@create_pascal_views = 'YES', 'CREATE OR REPLACE VIEW PasswordReset AS SELECT * FROM passwordreset', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
