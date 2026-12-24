-- Invoice numbers become unique per organization instead of across all of TraqBill.
-- Safe on existing data: anything globally unique is also unique per organization.
DROP INDEX "Invoice_invoiceNumber_key";
DROP INDEX "Invoice_organizationId_idx"; -- covered by the new index's first column
CREATE UNIQUE INDEX "Invoice_organizationId_invoiceNumber_key" ON "Invoice"("organizationId", "invoiceNumber");
