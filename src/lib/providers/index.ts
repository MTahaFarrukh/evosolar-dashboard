import { FusionSolarAdapter } from "./fusionsolar";
import { clearSession } from "./fusionsolar/session";
import { GoodWeAdapter } from "./goodwe";
import { MockAdapter } from "./mock";
import { SolisAdapter } from "./solis";
import type { ProviderAdapter, ProviderPlatform } from "./types";

export type ProviderConnectionInput = {
  id: string;
  platform: ProviderPlatform;
  baseUrl: string | null;
  credentials: unknown;
};

export type ProviderPlatformInfo = {
  id: ProviderPlatform;
  name: string;
  description: string;
  available: boolean;
};

export const PROVIDER_PLATFORMS: readonly ProviderPlatformInfo[] = [
  {
    id: "FUSIONSOLAR",
    name: "FusionSolar (Huawei)",
    description: "Huawei FusionSolar Northbound API",
    available: true,
  },
  {
    id: "SOLIS",
    name: "SolisCloud",
    description: "SolisCloud API - coming soon",
    available: false,
  },
  {
    id: "GOODWE",
    name: "GoodWe",
    description: "GoodWe SEMS+ (unofficial)",
    available: true,
  },
];

export function isMockProvidersEnabled(): boolean {
  return process.env.MOCK_PROVIDERS === "true";
}

export function createProviderAdapter(
  connection: ProviderConnectionInput,
  options?: { mock?: boolean },
): ProviderAdapter {
  const mock = options?.mock ?? isMockProvidersEnabled();

  switch (connection.platform) {
    case "FUSIONSOLAR":
      if (mock) {
        return new MockAdapter(connection.id);
      }
      return new FusionSolarAdapter({
        connectionId: connection.id,
        credentials: connection.credentials,
        baseUrl: connection.baseUrl,
      });
    case "SOLIS":
      return new SolisAdapter();
    case "GOODWE":
      if (mock) {
        return new MockAdapter(connection.id);
      }
      return new GoodWeAdapter(connection.credentials);
    default: {
      const exhaustive: never = connection.platform;
      throw new Error(`Unsupported provider platform: ${String(exhaustive)}`);
    }
  }
}

export function clearProviderSession(connectionId: string): void {
  clearSession(connectionId);
}

export * from "./types";
