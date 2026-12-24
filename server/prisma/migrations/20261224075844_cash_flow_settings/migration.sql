-- CreateTable
CREATE TABLE "CashFlowSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "currentBalance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "balanceAsOf" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "monthlyExpenses" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "expenseDayOfMonth" INTEGER,
    "minimumBuffer" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashFlowSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CashFlowSettings_organizationId_key" ON "CashFlowSettings"("organizationId");

-- AddForeignKey
ALTER TABLE "CashFlowSettings" ADD CONSTRAINT "CashFlowSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
