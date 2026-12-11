-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "licenseExpiry" TIMESTAMP(3),
ADD COLUMN     "licenseNo" TEXT;

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "authorityNotes" TEXT,
ADD COLUMN     "cargoDescription" TEXT,
ADD COLUMN     "cargoMarks" TEXT,
ADD COLUMN     "carrierReservations" TEXT,
ADD COLUMN     "consigneeName" TEXT,
ADD COLUMN     "consigneePhone" TEXT,
ADD COLUMN     "declaredValue" DECIMAL(12,3),
ADD COLUMN     "expectedDeliveryAt" TIMESTAMP(3),
ADD COLUMN     "hazardClass" TEXT,
ADD COLUMN     "hazardous" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "packageType" TEXT,
ADD COLUMN     "packages" INTEGER,
ADD COLUMN     "payer" TEXT NOT NULL DEFAULT 'SENDER',
ADD COLUMN     "reservationPhotos" TEXT[],
ADD COLUMN     "unNumber" TEXT,
ADD COLUMN     "waybillCopies" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "waybillIssuedAt" TIMESTAMP(3),
ADD COLUMN     "waybillNo" TEXT,
ADD COLUMN     "waybillPlace" TEXT,
ADD COLUMN     "waybillSnapshot" JSONB,
ADD COLUMN     "naqlDocumentNo" TEXT,
ADD COLUMN     "naqlStatus" TEXT;

-- CreateTable
CREATE TABLE "ShipmentCharge" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(12,3) NOT NULL,
    "addedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShipmentCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShipmentCharge_shipmentId_idx" ON "ShipmentCharge"("shipmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_waybillNo_key" ON "Shipment"("waybillNo");

-- AddForeignKey
ALTER TABLE "ShipmentCharge" ADD CONSTRAINT "ShipmentCharge_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

