-- SupplierQuotes.RequestID stores the AggregatedDemand.Demand_id used by the supplier quote flow.
ALTER TABLE SupplierQuotes
  DROP FOREIGN KEY FK_SupplierQuotes_PurchaseRequest;

ALTER TABLE SupplierQuotes
  ADD CONSTRAINT FK_SupplierQuotes_AggregatedDemand
  FOREIGN KEY (RequestID) REFERENCES AggregatedDemand (Demand_id)
  ON DELETE RESTRICT ON UPDATE CASCADE;
