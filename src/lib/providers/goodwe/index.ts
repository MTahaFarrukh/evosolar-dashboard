import {
  NotImplementedError,
  type NormalizedAlarm,
  type NormalizedPlant,
  type NormalizedReading,
  type ProviderAdapter,
} from "../types";

export class GoodWeAdapter implements ProviderAdapter {
  async listPlants(): Promise<NormalizedPlant[]> {
    throw new NotImplementedError("GoodWe");
  }

  async getRealtime(_codes: string[]): Promise<NormalizedReading[]> {
    throw new NotImplementedError("GoodWe");
  }

  async getAlarms(
    _codes: string[],
    _from: Date,
    _to: Date,
  ): Promise<NormalizedAlarm[]> {
    throw new NotImplementedError("GoodWe");
  }
}
