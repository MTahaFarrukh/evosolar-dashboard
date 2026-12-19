ALTER TABLE "Connection"
  ADD COLUMN "ownerClientId" TEXT,
  ADD COLUMN "privateStationCode" TEXT;

ALTER TABLE "Connection"
  ADD CONSTRAINT "Connection_ownerClientId_fkey"
    FOREIGN KEY ("ownerClientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Connection_private_station_check" CHECK (
    ("ownerClientId" IS NULL AND "privateStationCode" IS NULL)
    OR ("ownerClientId" IS NOT NULL AND "privateStationCode" IS NOT NULL
      AND length(trim("privateStationCode")) > 0 AND "platform" = 'FUSIONSOLAR')
  );

CREATE UNIQUE INDEX "Connection_ownerClientId_privateStationCode_key"
  ON "Connection"("ownerClientId", "privateStationCode");
