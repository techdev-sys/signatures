import {
  Beer,
  Coffee,
  Edit3,
  GlassWater,
  Plus,
  Search,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  createMenuItem,
  getBranchMenu,
  updateMenuItem,
  type ApiMenuItem,
} from '../../services/menuApi';
import './MenuPage.css';

type Department = 'Food' | 'Drinks';

type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  department: Department;
  available: boolean;
};

type MenuDraft = Omit<MenuItem, 'id'>;

function mapApiItem(item: ApiMenuItem): MenuItem {
  return {
    id: item.id,
    name: item.name,
    description: item.description ?? '',
    price: Number(item.price),
    imageUrl: item.image_url ?? '',
    department: item.is_alcoholic ? 'Drinks' : 'Food',
    available: item.is_available,
  };
}

export function MenuPage() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [branchName, setBranchName] = useState('Your branch');
  const [department, setDepartment] = useState<Department>('Food');
  const [availability, setAvailability] =
    useState<'All' | 'Available' | 'Sold out'>('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [addingItem, setAddingItem] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadMenu() {
      try {
        setLoading(true);
        setLoadError(null);
        const response = await getBranchMenu();

        if (!cancelled) {
          setItems(response.data.map(mapApiItem));
          setBranchName(response.branch.name);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Could not load this branch menu.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadMenu();
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();

    return items.filter((item) => {
      const matchesAvailability =
        availability === 'All' ||
        (availability === 'Available' && item.available) ||
        (availability === 'Sold out' && !item.available);

      return (
        item.department === department &&
        matchesAvailability &&
        (!query ||
          item.name.toLocaleLowerCase().includes(query) ||
          item.description.toLocaleLowerCase().includes(query))
      );
    });
  }, [availability, department, items, search]);

  const departmentCount = (value: Department) =>
    items.filter((item) => item.department === value).length;

  const toggleAvailability = async (item: MenuItem) => {
    const nextAvailable = !item.available;
    setSavingId(item.id);
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, available: nextAvailable } : entry,
      ),
    );

    try {
      const updated = await updateMenuItem(item.id, {
        isAvailable: nextAvailable,
      });
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? mapApiItem(updated) : entry,
        ),
      );
    } catch (error) {
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, available: item.available } : entry,
        ),
      );
      window.alert(
        error instanceof Error ? error.message : 'Could not update availability.',
      );
    } finally {
      setSavingId(null);
    }
  };

  const addItem = async (draft: MenuDraft) => {
    setSavingId('new');

    try {
      const created = await createMenuItem({
        name: draft.name,
        description: draft.description,
        price: draft.price,
        imageUrl: draft.imageUrl,
        isAvailable: draft.available,
        isAlcoholic: draft.department === 'Drinks',
      });
      const item = mapApiItem(created);
      setItems((current) => [item, ...current]);
      setDepartment(item.department);
      setAddingItem(false);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : 'Could not add the menu item.',
      );
    } finally {
      setSavingId(null);
    }
  };

  const saveItem = async (draft: MenuDraft) => {
    if (!editingItem) return;
    setSavingId(editingItem.id);

    try {
      const updated = await updateMenuItem(editingItem.id, {
        name: draft.name,
        description: draft.description,
        price: draft.price,
        imageUrl: draft.imageUrl,
        isAvailable: draft.available,
        isAlcoholic: draft.department === 'Drinks',
      });
      setItems((current) =>
        current.map((item) =>
          item.id === editingItem.id ? mapApiItem(updated) : item,
        ),
      );
      setEditingItem(null);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : 'Could not save the menu item.',
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="menu-workspace">
      <section className="menu-heading">
        <div>
          <span className="eyebrow">LIVE BRANCH INVENTORY</span>
          <h1>Menu Management</h1>
          <p>
            {branchName} · changes immediately affect customers and branch
            assignment.
          </p>
        </div>
        <button className="menu-add-button" onClick={() => setAddingItem(true)}>
          <Plus size={17} />
          Add menu item
        </button>
      </section>

      <section className="department-switcher">
        {(['Food', 'Drinks'] as Department[]).map((value) => (
          <button
            key={value}
            className={department === value ? 'department-active' : ''}
            onClick={() => setDepartment(value)}
          >
            <div className="department-icon">
              {value === 'Food' ? (
                <UtensilsCrossed size={20} />
              ) : (
                <Beer size={21} />
              )}
            </div>
            <div>
              <strong>{value}</strong>
              <span>{departmentCount(value)} menu items</span>
            </div>
          </button>
        ))}
      </section>

      <section className="menu-toolbar">
        <div className="menu-categories">
          {(['All', 'Available', 'Sold out'] as const).map((value) => (
            <button
              key={value}
              className={availability === value ? 'menu-category-active' : ''}
              onClick={() => setAvailability(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="menu-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${department.toLocaleLowerCase()}...`}
          />
        </div>
      </section>

      <div className="menu-results-heading">
        <div>
          <span>Live {department}</span>
          <strong>{visibleItems.length} items</strong>
        </div>
      </div>

      {loading ? (
        <EmptyState
          icon={<Coffee size={28} />}
          title="Loading menu..."
          message="Fetching live branch inventory."
        />
      ) : loadError ? (
        <EmptyState
          icon={<X size={28} />}
          title="Unable to load menu"
          message={loadError}
        />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={<Coffee size={28} />}
          title="No menu items found"
          message="Add an item or try another filter."
        />
      ) : (
        <section className="menu-grid">
          {visibleItems.map((item) => (
            <article
              className={`menu-product ${
                !item.available ? 'menu-product-unavailable' : ''
              }`}
              key={item.id}
            >
              <div className="menu-product-top">
                <div className="menu-product-icon">
                  {item.department === 'Food' ? (
                    <UtensilsCrossed size={19} />
                  ) : (
                    <GlassWater size={19} />
                  )}
                </div>
                <button className="menu-edit" onClick={() => setEditingItem(item)}>
                  <Edit3 size={15} />
                </button>
              </div>
              <div className="menu-product-category">{item.department}</div>
              <h3>{item.name}</h3>
              <p>{item.description || 'No description supplied.'}</p>
              <div className="menu-product-bottom">
                <strong>${item.price.toFixed(2)}</strong>
                <div className="availability-control">
                  <span>{item.available ? 'Available' : 'Sold out'}</span>
                  <button
                    className={`availability-toggle ${
                      item.available ? 'availability-on' : ''
                    }`}
                    onClick={() => void toggleAvailability(item)}
                    disabled={savingId === item.id}
                    aria-label={`Mark ${item.name} ${
                      item.available ? 'sold out' : 'available'
                    }`}
                  >
                    <span />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {editingItem && (
        <MenuEditor
          title="Edit menu item"
          initial={editingItem}
          saving={savingId === editingItem.id}
          onClose={() => setEditingItem(null)}
          onSave={(draft) => void saveItem(draft)}
        />
      )}
      {addingItem && (
        <MenuEditor
          title="Add menu item"
          initial={{
            name: '',
            description: '',
            price: 0,
            imageUrl: '',
            department,
            available: true,
          }}
          saving={savingId === 'new'}
          onClose={() => setAddingItem(false)}
          onSave={(draft) => void addItem(draft)}
        />
      )}
    </div>
  );
}

function EmptyState({
  icon,
  title,
  message,
}: {
  icon: ReactNode;
  title: string;
  message: string;
}) {
  return (
    <div className="menu-empty">
      {icon}
      <h3>{title}</h3>
      <p>{message}</p>
    </div>
  );
}

function MenuEditor({
  title,
  initial,
  saving,
  onClose,
  onSave,
}: {
  title: string;
  initial: MenuDraft;
  saving: boolean;
  onClose: () => void;
  onSave: (draft: MenuDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);

  const submit = () => {
    if (!draft.name.trim() || !Number.isFinite(draft.price) || draft.price < 0) {
      return;
    }
    onSave({
      ...draft,
      name: draft.name.trim(),
      description: draft.description.trim(),
    });
  };

  return (
    <>
      <button
        className="menu-modal-overlay"
        onClick={onClose}
        aria-label="Close editor"
      />
      <aside className="menu-editor">
        <header>
          <div>
            <span>LIVE BRANCH MENU</span>
            <h2>{title}</h2>
          </div>
          <button onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="menu-editor-content">
          <label>
            Department
            <select
              value={draft.department}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  department: event.target.value as Department,
                }))
              }
            >
              <option value="Food">Food</option>
              <option value="Drinks">Drinks</option>
            </select>
          </label>
          <label>
            Item name
            <input
              value={draft.name}
              onChange={(event) =>
                setDraft((current) => ({ ...current, name: event.target.value }))
              }
            />
          </label>
          <label>
            Price
            <div className="price-input">
              <span>$</span>
              <input
                type="number"
                min="0"
                step="0.50"
                value={draft.price}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    price: Number(event.target.value),
                  }))
                }
              />
            </div>
          </label>
          <label>
            Description
            <textarea
              rows={5}
              value={draft.description}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
          </label>
          <label>
            Image URL
            <input
              value={draft.imageUrl}
              onChange={(event) =>
                setDraft((current) => ({ ...current, imageUrl: event.target.value }))
              }
            />
          </label>
          <div className="new-item-availability">
            <div>
              <strong>Available to customers</strong>
              <span>Sold-out items disappear from the customer menu.</span>
            </div>
            <button
              type="button"
              className={`availability-toggle ${
                draft.available ? 'availability-on' : ''
              }`}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  available: !current.available,
                }))
              }
            >
              <span />
            </button>
          </div>
        </div>
        <footer>
          <button className="editor-cancel" onClick={onClose}>
            Cancel
          </button>
          <button className="editor-save" onClick={submit} disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </footer>
      </aside>
    </>
  );
}
