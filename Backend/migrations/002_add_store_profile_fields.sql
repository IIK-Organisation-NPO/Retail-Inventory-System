ALTER TABLE Stores
  ADD COLUMN StoreCategory VARCHAR(100) NULL AFTER StoreName,
  ADD COLUMN StoreDescription TEXT NULL AFTER StoreCategory;
