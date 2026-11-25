-- CreateTable
CREATE TABLE "CustomCakeOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "referenceImage" TEXT,
    "size" TEXT NOT NULL,
    "cakeType" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "inscription" TEXT,
    "otherNotes" TEXT,
    "desiredPrice" INTEGER NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientPhone" TEXT NOT NULL,
    "deliveryAddress" TEXT NOT NULL,
    "deliveryTime" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomCakeOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomCakeOrder_userId_idx" ON "CustomCakeOrder"("userId");

-- AddForeignKey
ALTER TABLE "CustomCakeOrder" ADD CONSTRAINT "CustomCakeOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
