INSERT INTO UnitOfMeasure (UnitName)
SELECT DISTINCT pu.UnitName
FROM productunits pu
WHERE NOT EXISTS (
  SELECT 1
  FROM UnitOfMeasure u
  WHERE u.UnitName = pu.UnitName
);

ALTER TABLE PurchaseRequestItem
  DROP FOREIGN KEY FK_PurchaseRequestItem_Unit;

UPDATE PurchaseRequestItem pri
JOIN productunits pu ON pu.Unit_id = pri.UnitOfMeasure
JOIN UnitOfMeasure u ON u.UnitName = pu.UnitName
SET pri.UnitOfMeasure = u.UnitOfMeasureID;

ALTER TABLE PurchaseRequestItem
  ADD CONSTRAINT FK_PurchaseRequestItem_UnitOfMeasure
  FOREIGN KEY (UnitOfMeasure) REFERENCES UnitOfMeasure (UnitOfMeasureID)
  ON DELETE RESTRICT ON UPDATE CASCADE;
