import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { resolveBaseUrl } from "@/lib/providers/fusionsolar";
import { withDbRetry } from "@/lib/db-retry";
import { decryptJson, encryptJson } from "@/lib/encryption";
import { prisma } from "@/lib/prisma";
import {
  clearProviderSession,
  createProviderAdapter,
} from "@/lib/providers";
import {
  ProviderAuthError,
  ProviderError,
  ProviderRateLimitError,
} from "@/lib/providers/types";
import {
  backfillConnectionHistory,
  type BackfillOutcome,
} from "@/lib/sync/backfill";
import {
  syncConnection,
  type SyncOutcome,
} from "@/lib/sync/sync";
import { sanitizeSyncError } from "@/lib/sync/utils";
import {
  assertAdminScope,
  DataAccessError,
  type DataScope,
} from "./index";

const BCRYPT_ROUNDS = 12;

export type CreateConnectionInput = {
  platform: "FUSIONSOLAR" | "GOODWE";
  label: string;
  region: string | null;
  baseUrl: string | null;
  userName: string;
  systemCode: string;
};

export type ConnectionTestResult = {
  ok: boolean;
  message: string;
  plantCount?: number;
};

export type CreateClientInput = {
  name: string;
  email: string;
  password: string;
};

function normalizeBaseUrl(value: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  try {
    return resolveBaseUrl(trimmed);
  } catch {
    throw new DataAccessError("Only the approved FusionSolar endpoint is supported.");
  }
}

function extractSecrets(credentials: unknown): string[] {
  if (!credentials || typeof credentials !== "object") return [];
  return Object.values(credentials as Record<string, unknown>).filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}

export async function createConnection(
  scope: DataScope,
  input: CreateConnectionInput,
): Promise<{ id: string; label: string }> {
  assertAdminScope(scope);

  const label = input.label.trim();
  if (label.length < 2) {
    throw new DataAccessError("Connection label is too short.");
  }
  if (!input.userName.trim() || !input.systemCode) {
    throw new DataAccessError("Username and password or system code are required.");
  }

  const connection = await prisma.connection.create({
    data: {
      platform: input.platform,
      label,
      region: input.region?.trim() || null,
      baseUrl: input.platform === "FUSIONSOLAR" ? normalizeBaseUrl(input.baseUrl) : null,
      credentialsEnc: encryptJson(input.platform === "GOODWE"
        ? { userName: input.userName.trim(), password: input.systemCode }
        : { userName: input.userName.trim(), systemCode: input.systemCode }),
    },
    select: { id: true, label: true },
  });

  return connection;
}

export async function testConnection(
  scope: DataScope,
  connectionId: string,
): Promise<ConnectionTestResult> {
  assertAdminScope(scope);

  const connection = await withDbRetry(() =>
    prisma.connection.findUnique({
      where: { id: connectionId, ownerClientId: null },
      select: {
        id: true,
        platform: true,
        baseUrl: true,
        credentialsEnc: true,
      },
    }),
  );

  if (!connection) {
    throw new DataAccessError("Connection not found.");
  }

  let secrets: string[] = [];

  try {
    const credentials = decryptJson<unknown>(connection.credentialsEnc);
    secrets = extractSecrets(credentials);

    const adapter = createProviderAdapter({
      id: connection.id,
      platform: connection.platform,
      baseUrl: connection.baseUrl,
      credentials,
    });

    const plants = await adapter.listPlants();

    await withDbRetry(() =>
      prisma.connection.update({
        where: { id: connection.id },
        data: { status: "OK", lastError: null },
      }),
    );

    return {
      ok: true,
      plantCount: plants.length,
      message:
        plants.length === 0
          ? "Connected, but this account returned no plants."
          : `Connected. ${plants.length} plant${
              plants.length === 1 ? "" : "s"
            } found.`,
    };
  } catch (error) {
    const status =
      error instanceof ProviderAuthError
        ? "AUTH_ERROR"
        : error instanceof ProviderRateLimitError
          ? "RATE_LIMITED"
          : "ERROR";
    const message = sanitizeSyncError(error, secrets);

    if (error instanceof ProviderAuthError) {
      clearProviderSession(connection.id);
    }

    await prisma.connection
      .update({
        where: { id: connection.id },
        data: { status, lastError: message },
      })
      .catch(() => undefined);

    return {
      ok: false,
      message:
        error instanceof ProviderError && error.platform === "GOODWE"
          ? message
          : status === "AUTH_ERROR"
          ? "Authentication failed. Check the account credentials."
          : status === "RATE_LIMITED"
            ? "The provider is rate limiting requests. Try again later."
            : "Connection test failed. Check the endpoint and credentials.",
    };
  }
}

export async function backfillConnectionNow(
  scope: DataScope,
  connectionId: string,
): Promise<BackfillOutcome> {
  assertAdminScope(scope);

  const connection = await withDbRetry(() =>
    prisma.connection.findUnique({
      where: { id: connectionId, ownerClientId: null },
      select: { id: true },
    }),
  );

  if (!connection) {
    throw new DataAccessError("Connection not found.");
  }

  return backfillConnectionHistory(connection.id);
}

export async function syncConnectionNow(
  scope: DataScope,
  connectionId: string,
): Promise<SyncOutcome> {
  assertAdminScope(scope);

  const connection = await withDbRetry(() =>
    prisma.connection.findUnique({
      where: { id: connectionId, ownerClientId: null },
      select: { id: true },
    }),
  );

  if (!connection) {
    throw new DataAccessError("Connection not found.");
  }

  return syncConnection(connection.id, { force: true });
}

export async function deleteConnection(
  scope: DataScope,
  connectionId: string,
): Promise<void> {
  assertAdminScope(scope);

  const connection = await withDbRetry(() =>
    prisma.connection.findUnique({
      where: { id: connectionId, ownerClientId: null },
      select: { id: true },
    }),
  );

  if (!connection) {
    throw new DataAccessError("Connection not found.");
  }

  try {
    await withDbRetry(() =>
      prisma.connection.delete({ where: { id: connection.id } }),
    );
  } catch (error) {
    // If the first attempt reached the database before the connection
    // dropped, the retry finds nothing to delete. That still means deleted.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return;
    }
    throw error;
  }
}

export async function createClientWithUser(
  scope: DataScope,
  input: CreateClientInput,
): Promise<{ clientId: string; userId: string }> {
  assertAdminScope(scope);

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 2) {
    throw new DataAccessError("Client name is too short.");
  }
  if (input.password.length < 10) {
    throw new DataAccessError("Password must be at least 10 characters.");
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    return await prisma.$transaction(async (tx) => {
      const client = await tx.client.create({ data: { name } });
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: "CLIENT",
          clientId: client.id,
        },
      });
      return { clientId: client.id, userId: user.id };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new DataAccessError("A user with that email already exists.");
    }
    throw error;
  }
}

export async function assignPlantToClient(
  scope: DataScope,
  input: { plantId: string; clientId: string | null },
): Promise<void> {
  assertAdminScope(scope);

  const clientId = input.clientId;
  if (clientId) {
    const client = await withDbRetry(() =>
      prisma.client.findUnique({
        where: { id: clientId },
        select: { id: true },
      }),
    );
    if (!client) {
      throw new DataAccessError("Client not found.");
    }
  }

  const result = await withDbRetry(() =>
    prisma.plant.updateMany({
      where: { id: input.plantId, connection: { ownerClientId: null } },
      data: { clientId },
    }),
  );

  if (result.count === 0) {
    throw new DataAccessError("Plant not found.");
  }
}
