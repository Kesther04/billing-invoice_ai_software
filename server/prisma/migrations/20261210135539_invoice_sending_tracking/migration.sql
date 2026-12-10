ALTER TYPE "InvoiceStatus" ADD VALUE 'viewed';

ALTER TABLE "Invoice" ADD COLUMN "publicToken" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "paymentLink" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "flutterwaveReference" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "sentAt" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN "viewedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Invoice_publicToken_key" ON "Invoice"("publicToken");
