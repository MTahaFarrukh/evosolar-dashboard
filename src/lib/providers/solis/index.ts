import {
  NotImplementedError,
  type NormalizedAlarm,
  type NormalizedPlant,
  type NormalizedReading,
  type ProviderAdapter,
} from "../types";

export class SolisAdapter implements ProviderAdapter {
  async listPlants(): Promise<NormalizedPlant[]> {
    throw new NotImplementedError("SolisCloud");
  }

  async getRealtime(_codes: string[]): Promise<NormalizedReading[]> {
    throw new NotImplementedError("SolisCloud");
  }

  async getAlarms(
    _codes: string[],
    _from: Date,
    _to: Date,
  ): Promise<NormalizedAlarm[]> {
    throw new NotImplementedError("SolisCloud");
  }
}
