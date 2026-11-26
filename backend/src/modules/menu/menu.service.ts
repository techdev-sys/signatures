import type { SupabaseClient } from '@supabase/supabase-js';

import { supabase } from '../../database/supabase.js';

import type {
  CreateMenuItemInput,
  UpdateMenuItemInput,
} from './menu.types.js';

async function findBranch(
  branchCode: string,
  db: SupabaseClient = supabase,
) {
  const { data: branch, error } = await db
    .from('branches')
    .select('id, name, code, is_open, accepting_orders')
    .eq('code', branchCode)
    .single();

  if (error || !branch) {
    throw new Error('Branch not found');
  }

  return branch;
}

function cleanName(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

function validatePrice(value: number) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Price must be zero or greater');
  }
}

export async function getBranchMenu(
  branchCode: string,
  db: SupabaseClient = supabase,
) {
  const branch = await findBranch(branchCode, db);
  const { data: items, error } = await db
    .from('menu_items')
    .select(`
      id,
      branch_id,
      category_id,
      name,
      description,
      price,
      image_url,
      is_available,
      is_alcoholic,
      created_at,
      updated_at
    `)
    .eq('branch_id', branch.id)
    .order('name');

  if (error) {
    throw new Error(`Failed to load menu: ${error.message}`);
  }

  return { branch, items: items ?? [] };
}

export async function getAvailableCustomerMenu() {
  const { data: branches, error: branchError } = await supabase
    .from('branches')
    .select('id, name, code')
    .eq('is_open', true)
    .eq('accepting_orders', true);

  if (branchError) {
    throw new Error(`Failed to load branches: ${branchError.message}`);
  }

  const openBranches = branches ?? [];

  if (openBranches.length === 0) {
    return [];
  }

  const branchById = new Map(
    openBranches.map((branch) => [branch.id, branch]),
  );
  const { data: items, error: menuError } = await supabase
    .from('menu_items')
    .select(`
      id,
      branch_id,
      name,
      description,
      price,
      image_url,
      is_alcoholic,
      updated_at
    `)
    .in('branch_id', openBranches.map((branch) => branch.id))
    .eq('is_available', true)
    .order('name');

  if (menuError) {
    throw new Error(`Failed to load available menu: ${menuError.message}`);
  }

  const menuByName = new Map<
    string,
    {
      id: string;
      name: string;
      description: string | null;
      price: number;
      imageUrl: string | null;
      isAlcoholic: boolean;
      availableBranches: { id: string; name: string; code: string }[];
      updatedAt: string;
    }
  >();

  for (const item of items ?? []) {
    const branch = branchById.get(item.branch_id);
    if (!branch) continue;

    const key = cleanName(item.name).toLocaleLowerCase();
    const price = Number(item.price);
    const existing = menuByName.get(key);

    if (!existing) {
      menuByName.set(key, {
        id: item.id,
        name: item.name,
        description: item.description,
        price,
        imageUrl: item.image_url,
        isAlcoholic: Boolean(item.is_alcoholic),
        availableBranches: [branch],
        updatedAt: item.updated_at,
      });
      continue;
    }

    existing.availableBranches.push(branch);

    if (price < existing.price) {
      existing.id = item.id;
      existing.price = price;
      existing.description = item.description;
      existing.imageUrl = item.image_url;
      existing.updatedAt = item.updated_at;
    }
  }

  return [...menuByName.values()].sort((left, right) =>
    left.name.localeCompare(right.name),
  );
}

export async function createBranchMenuItem(
  branchCode: string,
  input: CreateMenuItemInput,
  db: SupabaseClient,
) {
  const branch = await findBranch(branchCode, db);
  const name = cleanName(input.name);

  if (!name) {
    throw new Error('Item name is required');
  }

  validatePrice(input.price);

  const { data: existing } = await db
    .from('menu_items')
    .select('id')
    .eq('branch_id', branch.id)
    .ilike('name', name)
    .maybeSingle();

  if (existing) {
    throw new Error('This item already exists on the branch menu');
  }

  const { data: item, error } = await db
    .from('menu_items')
    .insert({
      branch_id: branch.id,
      name,
      description: input.description?.trim() || null,
      price: input.price,
      image_url: input.imageUrl?.trim() || null,
      is_available: input.isAvailable ?? true,
      is_alcoholic: input.isAlcoholic ?? false,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error || !item) {
    throw new Error(`Failed to create menu item: ${error?.message ?? 'Unknown error'}`);
  }

  return item;
}

export async function updateBranchMenuItem(
  branchCode: string,
  menuItemId: string,
  input: UpdateMenuItemInput,
  db: SupabaseClient,
) {
  const branch = await findBranch(branchCode, db);
  const { data: existing, error: findError } = await db
    .from('menu_items')
    .select('id, branch_id')
    .eq('id', menuItemId)
    .eq('branch_id', branch.id)
    .single();

  if (findError || !existing) {
    throw new Error('Menu item not found for this branch');
  }

  const changes: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.name !== undefined) {
    const name = cleanName(input.name);
    if (!name) throw new Error('Item name is required');
    changes.name = name;
  }

  if (input.description !== undefined) {
    changes.description = input.description.trim() || null;
  }

  if (input.price !== undefined) {
    validatePrice(input.price);
    changes.price = input.price;
  }

  if (input.imageUrl !== undefined) {
    changes.image_url = input.imageUrl.trim() || null;
  }

  if (input.isAvailable !== undefined) {
    changes.is_available = input.isAvailable;
  }

  if (input.isAlcoholic !== undefined) {
    changes.is_alcoholic = input.isAlcoholic;
  }

  const { data: item, error } = await db
    .from('menu_items')
    .update(changes)
    .eq('id', existing.id)
    .eq('branch_id', branch.id)
    .select()
    .single();

  if (error || !item) {
    throw new Error(`Failed to update menu item: ${error?.message ?? 'Unknown error'}`);
  }

  return item;
}

/**
 * Public menu for one branch, shaped for the customer app: each dish with its
 * category, department and size/option variants. Unavailable dishes are kept
 * (flagged `available: false`) so the app can show them as sold out.
 */
export async function getPublicBranchMenu(branchCode: string) {
  const branch = await findBranch(branchCode);
  const { data: items, error } = await supabase
    .from('menu_items')
    .select(`
      id,
      name,
      description,
      price,
      image_url,
      is_available,
      is_alcoholic,
      menu_categories ( name, department, sort_order ),
      menu_item_variants ( id, label, price, is_available )
    `)
    .eq('branch_id', branch.id)
    .order('name');

  if (error) {
    throw new Error(`Failed to load menu: ${error.message}`);
  }

  type Category = { name: string | null; department: string | null; sort_order: number | null };
  type Variant = { id: string; label: string; price: number | string; is_available: boolean };
  const one = <T,>(value: T | T[] | null): T | null =>
    Array.isArray(value) ? value[0] ?? null : value;

  const menu = (items ?? []).map((item) => {
    const category = one(item.menu_categories as Category | Category[] | null);
    const variants = (item.menu_item_variants as Variant[] | null) ?? [];

    return {
      id: item.id,
      name: item.name,
      description: item.description ?? '',
      price: Number(item.price),
      image_url: item.image_url ?? '',
      available: Boolean(item.is_available),
      is_alcoholic: Boolean(item.is_alcoholic),
      category: category?.name ?? (item.is_alcoholic ? 'Drinks' : 'Mains'),
      department: category?.department ?? (item.is_alcoholic ? 'Bar' : 'Food'),
      menu_variants: variants
        .filter((variant) => variant.is_available)
        .map((variant) => ({
          id: variant.id,
          label: variant.label,
          price: Number(variant.price),
        })),
    };
  });

  return { branch, items: menu };
}
