export type BranchRoutingConfig = {
  latitude: number;
  longitude: number;
  serviceRadiusKm: number;
  averageTravelSpeedKph: number;
};

/*
 * Routing coordinates live in server configuration until the branches table
 * gains location columns. A branch without routing configuration is excluded
 * rather than guessed.
 */
export const branchRoutingByCode: Record<
  string,
  BranchRoutingConfig
> = {
  'SIG-CHT-001': {
    latitude: -17.99625,
    longitude: 31.0745,
    serviceRadiusKm: 30,
    averageTravelSpeedKph: 28,
  },
  'SIG-HAT-001': {
    latitude: -17.87917,
    longitude: 31.07417,
    serviceRadiusKm: 25,
    averageTravelSpeedKph: 28,
  },
  'SIG-CBD-001': {
    latitude: -17.82917,
    longitude: 31.05222,
    serviceRadiusKm: 25,
    averageTravelSpeedKph: 24,
  },
  'SIG-COP-001': {
    latitude: -17.8335,
    longitude: 31.039,
    serviceRadiusKm: 25,
    averageTravelSpeedKph: 24,
  },
};
