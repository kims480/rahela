-- PRD v0.1 FR-010: vehicle categories are Pickup, Car Carrier and Dyna.
ALTER TYPE "TruckType" RENAME VALUE 'RIGID_7T' TO 'DYNA';
ALTER TYPE "TruckType" RENAME VALUE 'FLATBED_12M' TO 'PICKUP';
ALTER TYPE "TruckType" RENAME VALUE 'TRAILER' TO 'CAR_CARRIER';
-- Car carriers move vehicles.
ALTER TYPE "CargoType" ADD VALUE 'VEHICLES';
