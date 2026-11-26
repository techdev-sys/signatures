/*
 * Seeds the Signature food menu (scripts/data/signature-menu.json) into
 * branches, grouped into menu categories. Safe to re-run: existing dishes
 * (matched by name, case-insensitive) and categories are left alone, apart
 * from linking an uncategorised dish to its category.
 *
 *   npx tsx scripts/seed-menu.ts                 # dry run, open branches
 *   npx tsx scripts/seed-menu.ts --apply         # write, open branches
 *   npx tsx scripts/seed-menu.ts --apply SIG-CBD-001 SIG-HAT-001
 *
 * Photos are not stored: the customer app picks one by dish name until the
 * branch uploads its own image_url from the branch dashboard.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient } from '@supabase/supabase-js';

type Dish = { name: string; category: string; price: number; description: string | null };
const data = JSON.parse(readFileSync(join(__dirname, 'data', 'signature-menu.json'), 'utf8')) as { categories: string[]; dishes: Dish[] };

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const codes = args.filter((arg) => !arg.startsWith('--'));

const db = createClient(process.env.SUPABASE_URL!, (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const clean = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

async function main() {
  let query = db.from('branches').select('id, code, name, is_open').order('name');
  query = codes.length ? query.in('code', codes) : query.eq('is_open', true);
  const { data: branches, error } = await query;
  if (error) throw error;
  if (!branches?.length) throw new Error('No matching branches');

  console.log(`${apply ? 'APPLYING' : 'DRY RUN'} — ${data.dishes.length} dishes into: ${branches.map((b) => b.code).join(', ')}`);

  for (const branch of branches) {
    const { data: existingCats, error: catError } = await db.from('menu_categories').select('id, name').eq('branch_id', branch.id).eq('department', 'food');
    if (catError) throw catError;
    const catId = new Map((existingCats ?? []).map((c) => [clean(c.name), c.id as string]));

    let newCats = 0;
    for (const [index, name] of data.categories.entries()) {
      if (catId.has(clean(name))) continue;
      newCats++;
      if (!apply) continue;
      const { data: created, error: insertError } = await db.from('menu_categories')
        .insert({ branch_id: branch.id, name, department: 'food', sort_order: index + 1 })
        .select('id').single();
      if (insertError) throw insertError;
      catId.set(clean(name), created.id);
    }

    const { data: existingItems, error: itemError } = await db.from('menu_items').select('id, name, category_id').eq('branch_id', branch.id);
    if (itemError) throw itemError;
    const itemByName = new Map((existingItems ?? []).map((i) => [clean(i.name), i]));

    let added = 0;
    let linked = 0;
    const now = new Date().toISOString();
    const rows = [];
    for (const dish of data.dishes) {
      const existing = itemByName.get(clean(dish.name));
      const category = catId.get(clean(dish.category)) ?? null;
      if (existing) {
        if (!existing.category_id && category) {
          linked++;
          if (apply) {
            const { error: linkError } = await db.from('menu_items').update({ category_id: category }).eq('id', existing.id);
            if (linkError) throw linkError;
          }
        }
        continue;
      }
      added++;
      rows.push({
        branch_id: branch.id, category_id: category, name: dish.name, description: dish.description,
        price: dish.price, image_url: null, is_available: true, is_alcoholic: false, updated_at: now,
      });
    }
    if (apply && rows.length) {
      const { error: insertError } = await db.from('menu_items').insert(rows);
      if (insertError) throw insertError;
    }
    console.log(`  ${branch.code} ${branch.name}: +${newCats} categories, +${added} dishes, ${linked} existing dishes categorised`);
  }
  if (!apply) console.log('Nothing written. Re-run with --apply to save.');
}

main().catch((error) => {
  console.error('Seed failed:', error.message ?? error);
  process.exit(1);
});
