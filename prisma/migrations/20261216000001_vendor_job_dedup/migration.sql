CREATE UNIQUE INDEX "VendorJob_one_active_per_connection" ON "VendorJob" ("connectionId") WHERE "status" IN ('PENDING', 'RUNNING');
