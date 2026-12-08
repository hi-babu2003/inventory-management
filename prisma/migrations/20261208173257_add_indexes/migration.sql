-- CreateIndex
CREATE INDEX "Payment_saleId_idx" ON "Payment"("saleId");

-- CreateIndex
CREATE INDEX "Payment_paidAt_idx" ON "Payment"("paidAt");

-- CreateIndex
CREATE INDEX "Sale_vendorId_idx" ON "Sale"("vendorId");

-- CreateIndex
CREATE INDEX "Sale_createdAt_idx" ON "Sale"("createdAt");

-- CreateIndex
CREATE INDEX "Sale_creditAmount_idx" ON "Sale"("creditAmount");

-- CreateIndex
CREATE INDEX "SaleItem_saleId_idx" ON "SaleItem"("saleId");

-- CreateIndex
CREATE INDEX "SaleItem_fishId_idx" ON "SaleItem"("fishId");

-- CreateIndex
CREATE INDEX "Vendor_active_isFavorite_idx" ON "Vendor"("active", "isFavorite");
