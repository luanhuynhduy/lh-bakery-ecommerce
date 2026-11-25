-- AlterTable
ALTER TABLE "CustomCakeOrder" ADD COLUMN     "adminNote" TEXT,
ADD COLUMN     "finalPrice" INTEGER;

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'banh-kem',
    "categoryLabel" TEXT NOT NULL DEFAULT 'Bánh kem',
    "priceNumber" INTEGER NOT NULL DEFAULT 0,
    "priceText" TEXT NOT NULL DEFAULT '0 ₫',
    "stock" INTEGER NOT NULL DEFAULT 10,
    "isOutOfStock" BOOLEAN NOT NULL DEFAULT false,
    "badge" TEXT,
    "image" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);
