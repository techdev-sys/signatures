import { supabase } from '../../database/supabase.js';
import { branchRoutingByCode } from '../../config/branchRouting.js';

export async function getBranches() {
  const { data, error } = await supabase
    .from('branches')
    .select(`
      id,
      name,
      code,
      address,
      city,
      country,
      phone,
      is_open,
      accepting_orders
    `)
    .order('name');

  if (error) {
    throw new Error(error.message);
  }

  // Public map position and delivery radius, so the app can sort branches by
  // distance. Null when the branch has no routing configuration yet.
  return (data ?? []).map((branch) => {
    const routing = branchRoutingByCode[branch.code];
    return {
      ...branch,
      latitude: routing?.latitude ?? null,
      longitude: routing?.longitude ?? null,
      service_radius_km: routing?.serviceRadiusKm ?? null,
    };
  });
}
