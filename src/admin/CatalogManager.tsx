import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { adminClient } from './client';
import { displayMinor, minorInteger, parseMinor } from './money';
import { ProductPhotos } from './ProductPhotos';

type Product = { id: string; name: string; slug: string; description: string; material: string | null; category_id: string | null; featured: boolean; status: string };
type Category = { id: string; name: string };
type Variant = { id: string; product_id: string; sku: string | null; color: string | null; size: string | null; price_minor: number; currency: string; made_to_order: boolean; active: boolean };
type Start = (name: 'save_product' | 'save_variant' | 'set_product_photos' | 'set_product_publication' | 'save_category', args: Record<string, unknown>, description: string) => void;
type Props = { online: boolean; busy: boolean; start: Start; version: number };

function variantName(item: Variant) { return [item.color, item.size, item.sku].filter(Boolean).join(' · ') || 'Sin color ni talla'; }
function slugFromName(name: string) { return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

export function CatalogManager({ online, busy, start, version }: Props) {
  const [products, setProducts] = useState<Product[]>([]); const [variants, setVariants] = useState<Variant[]>([]);
  const [categories, setCategories] = useState<Category[]>([]); const [categoryId, setCategoryId] = useState(''); const [newCategory, setNewCategory] = useState('');
  const [productId, setProductId] = useState(''); const [variantId, setVariantId] = useState('');
  const [name, setName] = useState(''); const [slug, setSlug] = useState(''); const [description, setDescription] = useState(''); const [material, setMaterial] = useState(''); const [featured, setFeatured] = useState(false);
  const [sku, setSku] = useState(''); const [color, setColor] = useState(''); const [size, setSize] = useState(''); const [price, setPrice] = useState(''); const [currency, setCurrency] = useState('USD'); const [madeToOrder, setMadeToOrder] = useState(false); const [active, setActive] = useState(true);
  const [error, setError] = useState('');
  // Select newly created records only after a successful refresh confirms them.
  const selectedProduct = useRef('');
  const selectedVariant = useRef('');
  const pendingProduct = useRef<string | null>(null);
  const pendingVariant = useRef<{ id: string; productId: string } | null>(null);
  const refresh = useCallback(async () => {
    if (!adminClient || !online) return;
    const [productResult, variantResult, categoryResult] = await Promise.all([
      adminClient.from('products').select('id,name,slug,description,material,category_id,featured,status').order('name'),
      adminClient.from('product_variants').select('id,product_id,sku,color,size,price_minor,currency,made_to_order,active').order('created_at'),
      adminClient.from('categories').select('id,name').order('name'),
    ]);
    if (productResult.error || variantResult.error || categoryResult.error) { setError('No fue posible cargar los productos o categorías. Comprueba el acceso de esta cuenta.'); return; }
    const nextProducts = (productResult.data ?? []) as Product[]; const nextVariants = (variantResult.data ?? []) as Variant[];
    setProducts(nextProducts); setVariants(nextVariants);
    setCategories((categoryResult.data ?? []) as Category[]);
    if (pendingProduct.current) {
      const created = nextProducts.find(item => item.id === pendingProduct.current);
      if (created && !selectedProduct.current) {
        selectedProduct.current = created.id; selectedVariant.current = ''; setProductId(created.id); setVariantId('');
        setName(created.name); setSlug(created.slug); setDescription(created.description); setMaterial(created.material ?? ''); setFeatured(created.featured); setCategoryId(created.category_id ?? '');
        setSku(''); setColor(''); setSize(''); setPrice(''); setCurrency('USD'); setMadeToOrder(false); setActive(true);
      }
      if (created) pendingProduct.current = null;
    }
    if (pendingVariant.current) {
      const created = nextVariants.find(item => item.id === pendingVariant.current?.id);
      if (created && selectedProduct.current === pendingVariant.current.productId && !selectedVariant.current) { selectedVariant.current = created.id; setVariantId(created.id); }
      if (created) pendingVariant.current = null;
    }
  }, [online]);
  useEffect(() => { void refresh(); }, [refresh, version]);
  function chooseProduct(id: string) {
    selectedProduct.current = id; selectedVariant.current = ''; setProductId(id); setVariantId(''); setError('');
    const p = products.find(item => item.id === id);
    setName(p?.name ?? ''); setSlug(p?.slug ?? ''); setDescription(p?.description ?? ''); setMaterial(p?.material ?? ''); setFeatured(p?.featured ?? false);
    setCategoryId(p?.category_id ?? '');
    setSku(''); setColor(''); setSize(''); setPrice(''); setCurrency('USD'); setMadeToOrder(false); setActive(true);
  }
  function chooseVariant(id: string) {
    selectedVariant.current = id; setVariantId(id); setError(''); const v = variants.find(item => item.id === id);
    setSku(v?.sku ?? ''); setColor(v?.color ?? ''); setSize(v?.size ?? ''); setPrice(v && minorInteger(v.price_minor) !== null ? displayMinor(minorInteger(v.price_minor)!, v.currency) : ''); setCurrency(v?.currency ?? 'USD'); setMadeToOrder(v?.made_to_order ?? false); setActive(v?.active ?? true);
  }
  function saveProduct(event: FormEvent) {
    event.preventDefault(); setError(''); const finalSlug = slug.trim() || slugFromName(name);
    if (!name.trim() || finalSlug.length > 200 || description.length > 5000 || material.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(finalSlug)) { setError('Comprueba el nombre y usa una dirección corta con letras minúsculas, números y guiones.'); return; }
    const existing = products.find(item => item.id === productId);
    const id = existing?.id ?? crypto.randomUUID();
    if (!existing) pendingProduct.current = id;
    start('save_product', { p_id: id, p_name: name.trim(), p_slug: finalSlug, p_description: description.trim(), p_material: material.trim() || null, p_category_id: categoryId || null, p_featured: featured }, existing ? `Guardar producto: ${name.trim()}` : `Crear producto: ${name.trim()}`);
  }
  function saveVariant(event: FormEvent) {
    event.preventDefault(); setError(''); let minor: number | null = null;
    try { minor = parseMinor(price, currency); } catch { /* Unsupported currency. */ }
    if (!productId || minor === null || !/^[A-Z]{3}$/.test(currency) || [sku, color, size].some(value => value.length > 80)) { setError('Selecciona un producto e introduce un precio válido y un código de moneda de tres letras.'); return; }
    const id = variantId || crypto.randomUUID();
    if (!variantId) pendingVariant.current = { id, productId };
    start('save_variant', { p_id: id, p_product_id: productId, p_sku: sku.trim() || null, p_color: color.trim() || null, p_size: size.trim() || null, p_price_minor: minor, p_currency: currency, p_made_to_order: madeToOrder, p_active: active }, variantId ? 'Guardar variante' : 'Crear variante');
  }
  return <section><h2>Productos y variantes</h2><p>Los productos nuevos se guardan como borradores hasta que los publiques.</p>{error && <p className="admin-notice" role="status">{error}</p>}
    <form onSubmit={event => { event.preventDefault(); const categorySlug = slugFromName(newCategory); if (!categorySlug || newCategory.trim().length > 120) { setError('Escribe un nombre válido para la categoría.'); return; } start('save_category', { p_id: crypto.randomUUID(), p_name: newCategory.trim(), p_slug: categorySlug }, `Crear categoría: ${newCategory.trim()}`); }}><h3>Crear categoría</h3><label>Nombre de la categoría<input required maxLength={120} value={newCategory} onChange={event => setNewCategory(event.target.value)} /></label><button disabled={!online || busy}>Crear categoría</button></form>
    <label>Producto<select value={productId} onChange={event => chooseProduct(event.target.value)}><option value="">Crear producto nuevo</option>{products.map(item => <option key={item.id} value={item.id}>{item.name} · {item.status === 'draft' ? 'Borrador' : item.status === 'published' ? 'Publicado' : 'Archivado'}</option>)}</select></label>
    <form onSubmit={saveProduct}><h3>{productId ? 'Editar producto' : 'Crear borrador'}</h3><label>Nombre<input value={name} maxLength={200} required onChange={e => setName(e.target.value)} /></label><label>Categoría<select value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">Sin categoría</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Dirección corta<input value={slug} onChange={e => setSlug(e.target.value)} placeholder="Se genera a partir del nombre" /></label><label>Descripción<textarea value={description} onChange={e => setDescription(e.target.value)} /></label><label>Material<input value={material} onChange={e => setMaterial(e.target.value)} /></label><label><span><input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} /> Destacado</span></label><button disabled={!online || busy}>Guardar producto</button></form>
    {productId && <form onSubmit={saveVariant}><h3>Variante</h3><label>Elegir variante<select value={variantId} onChange={event => chooseVariant(event.target.value)}><option value="">Crear variante nueva</option>{variants.filter(item => item.product_id === productId).map(item => <option key={item.id} value={item.id}>{variantName(item)}</option>)}</select></label><label>Referencia o SKU<input value={sku} onChange={e => setSku(e.target.value)} /></label><label>Color<input value={color} onChange={e => setColor(e.target.value)} /></label><label>Talla<input value={size} onChange={e => setSize(e.target.value)} /></label><label>Precio<input inputMode="decimal" required value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" /></label><label>Moneda<input required minLength={3} maxLength={3} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label><label><span><input type="checkbox" checked={madeToOrder} onChange={e => setMadeToOrder(e.target.checked)} /> Disponible por encargo</span></label><label><span><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Variante activa</span></label><p>Una variante nueva inicia sin existencias; puedes registrar entradas en Inventario.</p><button disabled={!online || busy}>Guardar variante</button></form>}
    {productId && <p>Si tu iPhone guarda una foto en formato HEIC y no permite seleccionarla, expórtala como JPEG o PNG antes de subirla.</p>}
    {products.filter(item => item.id === productId).map(item => <ProductPhotos key={item.id} productId={item.id} productName={item.name} status={item.status} hasActiveVariant={variants.some(v => v.product_id === item.id && v.active)} online={online} busy={busy} version={version} start={start} />)}
  </section>;
}
