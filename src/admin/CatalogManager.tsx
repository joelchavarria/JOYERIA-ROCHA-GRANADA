import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { adminClient } from '../lib/supabase/adminClient';
import { displayMinor, minorInteger, parseMinor } from '../domain/money';
import { ProductPhotos } from './ProductPhotos';
import { NewProductPhotos } from './NewProductPhotos';
import { compressPhoto } from './compressPhoto';
import { uploadNewProductPhotos, type QueuedProductPhoto } from './createProductPhotos';
import { Button } from '../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { AdminConfirmDialog } from './AdminConfirmDialog';

type Product = { id: string; name: string; product_code: string | null; slug: string; description: string; material: string | null; category_id: string | null; featured: boolean; status: string };
type Category = { id: string; name: string };
type Variant = { id: string; product_id: string; sku: string | null; color: string | null; size: string | null; price_minor: number; currency: string; made_to_order: boolean; active: boolean };
type Start = (name: 'save_product' | 'save_variant' | 'set_product_photos' | 'set_product_publication' | 'save_category', args: Record<string, unknown>, description: string) => void;
type Props = { online: boolean; busy: boolean; start: Start; version: number; onUploadBusy: (busy: boolean) => void; onPhotoPending: (pending: boolean) => void };

function variantName(item: Variant) { return [item.color, item.size, item.sku].filter(Boolean).join(' · ') || 'Sin color ni talla'; }
function slugFromName(name: string) { return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

export function CatalogManager({ online, busy, start, version, onUploadBusy, onPhotoPending }: Props) {
  const [products, setProducts] = useState<Product[]>([]); const [variants, setVariants] = useState<Variant[]>([]);
  const [categories, setCategories] = useState<Category[]>([]); const [categoryId, setCategoryId] = useState(''); const [newCategory, setNewCategory] = useState(''); const [editingCategoryId, setEditingCategoryId] = useState('');
  const [productSearchInput, setProductSearchInput] = useState(''); const [productSearch, setProductSearch] = useState(''); const [productCategoryFilter, setProductCategoryFilter] = useState('');
  const [productPickerQuery, setProductPickerQuery] = useState(''); const [productPickerOpen, setProductPickerOpen] = useState(false); const [variantPickerQuery, setVariantPickerQuery] = useState(''); const [variantPickerOpen, setVariantPickerOpen] = useState(false);
  const [productId, setProductId] = useState(''); const [variantId, setVariantId] = useState('');
  const [name, setName] = useState(''); const [productCode, setProductCode] = useState(''); const [slug, setSlug] = useState(''); const [description, setDescription] = useState(''); const [material, setMaterial] = useState(''); const [featured, setFeatured] = useState(false);
  const [sku, setSku] = useState(''); const [color, setColor] = useState(''); const [size, setSize] = useState(''); const [price, setPrice] = useState(''); const [currency, setCurrency] = useState('USD'); const [madeToOrder, setMadeToOrder] = useState(false); const [active, setActive] = useState(true);
  const [error, setError] = useState('');
  const [catalogTab, setCatalogTab] = useState<'create' | 'categories' | 'edit'>('create');
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [newPhotos, setNewPhotos] = useState<QueuedProductPhoto[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMessage, setPhotoMessage] = useState('');
  const [discardPhotosConfirmation, setDiscardPhotosConfirmation] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const productSaveVersion = useRef<number | null>(null);
  const [creationId, setCreationId] = useState('');
  const creation = useRef<{ productId: string; photos: QueuedProductPhoto[] } | null>(null);
  const autoUploadStarted = useRef(false);
  const uploadInFlight = useRef(false);
  useEffect(() => { onPhotoPending(newPhotos.length > 0 || !!creationId); return () => onPhotoPending(false); }, [newPhotos.length, creationId, onPhotoPending]);
  useEffect(() => { const timer = window.setTimeout(() => setProductSearch(productSearchInput.trim()), 300); return () => window.clearTimeout(timer); }, [productSearchInput]);
  useEffect(() => {
    if (!newPhotos.length && !creationId) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [newPhotos.length, creationId]);
  const finishCreationPhotos = useCallback(async () => {
    const batch = creation.current; const client = adminClient;
    if (!batch || !client || !online || busy || uploadInFlight.current) return;
    uploadInFlight.current = true; setPhotoBusy(true); onUploadBusy(true); setPhotoMessage('Comprimiendo y guardando las fotos…');
    try {
      await uploadNewProductPhotos(batch.productId, batch.photos, {
        upload: async (path, blob) => { const result = await client.storage.from('product-photos').upload(path, blob, { contentType: blob.type, upsert: false }); if (result.error) throw result.error; },
        download: async path => { const result = await client.storage.from('product-photos').download(path); if (result.error || !result.data) throw new Error('No disponible'); return result.data; },
        register: async paths => { const result = await client.rpc('set_product_photos', { p_product_id: batch.productId, p_expected_paths: [], p_storage_paths: paths }); if (result.error) throw new Error('No se confirmó el registro de las fotos. Reintenta para comprobarlo sin duplicarlas.'); },
      }, compressPhoto);
      creation.current = null; setCreationId(''); setNewPhotos([]); setPhotoVersion(value => value + 1);
      setPhotoMessage('Producto y fotos guardados. Agrega sus variantes y luego publícalo cuando esté listo.');
    } catch (cause) { setPhotoMessage(cause instanceof Error ? cause.message : 'No se pudieron guardar las fotos. Conservamos tu selección para reintentar.'); }
    finally { uploadInFlight.current = false; setPhotoBusy(false); onUploadBusy(false); }
  }, [online, busy, onUploadBusy]);
  useEffect(() => {
    if (online && productId && creation.current?.productId === productId && !busy && !autoUploadStarted.current) { autoUploadStarted.current = true; void finishCreationPhotos(); }
  }, [productId, online, busy, finishCreationPhotos]);
  // Select newly created records only after a successful refresh confirms them.
  const selectedProduct = useRef('');
  const selectedVariant = useRef('');
  const pendingProduct = useRef<string | null>(null);
  const pendingVariant = useRef<{ id: string; productId: string } | null>(null);
  const refresh = useCallback(async () => {
    if (!adminClient || !online) return;
    const escapedSearch = productSearch.replace(/[%,_]/g, character => `\\${character}`);
    let productQuery = adminClient.from('products').select('id,name,product_code,slug,description,material,category_id,featured,status').order('name').limit(100);
    if (escapedSearch) productQuery = productQuery.or(`name.ilike.%${escapedSearch}%,product_code.ilike.%${escapedSearch}%`);
    if (productCategoryFilter) productQuery = productQuery.eq('category_id', productCategoryFilter);
    const productResult = await productQuery;
    const productIds = (productResult.data ?? []).map(item => item.id as string);
    const [variantResult, categoryResult] = await Promise.all([
      productIds.length ? adminClient.from('product_variants').select('id,product_id,sku,color,size,price_minor,currency,made_to_order,active').in('product_id', productIds).order('created_at') : Promise.resolve({ data: [], error: null }),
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
        setName(created.name); setProductCode(created.product_code ?? ''); setSlug(created.slug); setDescription(created.description); setMaterial(created.material ?? ''); setFeatured(created.featured); setCategoryId(created.category_id ?? '');
        setSku(''); setColor(''); setSize(''); setPrice(''); setCurrency('USD'); setMadeToOrder(false); setActive(true);
      }
      if (created) pendingProduct.current = null;
    }
    if (pendingVariant.current) {
      const created = nextVariants.find(item => item.id === pendingVariant.current?.id);
      if (created && selectedProduct.current === pendingVariant.current.productId && !selectedVariant.current) { selectedVariant.current = created.id; setVariantId(created.id); }
      if (created) pendingVariant.current = null;
    }
  }, [online, productSearch, productCategoryFilter]);
  useEffect(() => { void refresh(); }, [refresh, version]);
  useEffect(() => {
    if (!productId || creationId || products.length === 0 || products.some(item => item.id === productId)) return;
    selectedProduct.current = '';
    selectedVariant.current = '';
    setProductId('');
    setVariantId('');
    setProductPickerQuery('');
    setProductPickerOpen(false);
    setProductDialogOpen(false);
    setError('');
  }, [creationId, productId, products]);
  useEffect(() => {
    if (productSaveVersion.current === null) return;
    if (version === productSaveVersion.current) {
      if (!busy) productSaveVersion.current = null;
      return;
    }
    productSaveVersion.current = null;
    setProductDialogOpen(false);
    setPhotoMessage('Producto guardado correctamente.');
  }, [busy, version]);
  function chooseProduct(id: string) {
    selectedProduct.current = id; selectedVariant.current = ''; setProductId(id); setVariantId(''); setError('');
    const p = products.find(item => item.id === id);
    setProductPickerQuery(p ? `${p.name}${p.product_code ? ` · ${p.product_code}` : ''}` : '');
    setProductPickerOpen(false);
    setName(p?.name ?? ''); setProductCode(p?.product_code ?? ''); setSlug(p?.slug ?? ''); setDescription(p?.description ?? ''); setMaterial(p?.material ?? ''); setFeatured(p?.featured ?? false);
    setCategoryId(p?.category_id ?? '');
    setSku(''); setColor(''); setSize(''); setPrice(''); setCurrency('USD'); setMadeToOrder(false); setActive(true);
    setVariantPickerQuery(''); setVariantPickerOpen(false);
    setProductDialogOpen(true);
  }
  function chooseVariant(id: string) {
    selectedVariant.current = id; setVariantId(id); setError(''); const v = variants.find(item => item.id === id);
    setVariantPickerQuery(v ? variantName(v) : ''); setVariantPickerOpen(false);
    setSku(v?.sku ?? ''); setColor(v?.color ?? ''); setSize(v?.size ?? ''); setPrice(v && minorInteger(v.price_minor) !== null ? displayMinor(minorInteger(v.price_minor)!, v.currency) : ''); setCurrency(v?.currency ?? 'USD'); setMadeToOrder(v?.made_to_order ?? false); setActive(v?.active ?? true);
  }
  function saveProduct(event: FormEvent) {
    event.preventDefault(); setError(''); const finalSlug = slug.trim() || slugFromName(name);
    if (!name.trim() || productCode.length > 120 || finalSlug.length > 200 || description.length > 5000 || material.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(finalSlug)) { setError('Comprueba el nombre, el código (máximo 120 caracteres) y usa una dirección corta con letras minúsculas, números y guiones.'); return; }
    const existing = products.find(item => item.id === productId);
    if (!existing && (newPhotos.length < 1 || newPhotos.length > 4)) { setError('Para crear el producto, selecciona al menos una foto y como máximo cuatro.'); return; }
    const id = existing?.id ?? creation.current?.productId ?? crypto.randomUUID();
    if (!existing) { pendingProduct.current = id; creation.current ??= { productId: id, photos: newPhotos }; setCreationId(id); autoUploadStarted.current = false; }
    productSaveVersion.current = version;
    start('save_product', { p_id: id, p_name: name.trim(), p_slug: finalSlug, p_description: description.trim(), p_material: material.trim() || null, p_category_id: categoryId || null, p_featured: featured, p_product_code: productCode.trim() || null }, existing ? `Guardar producto: ${name.trim()}` : `Crear producto: ${name.trim()}`);
  }
  function saveVariant(event: FormEvent) {
    event.preventDefault(); setError(''); let minor: number | null = null;
    try { minor = parseMinor(price, currency); } catch { /* Unsupported currency. */ }
    if (!productId || minor === null || !/^[A-Z]{3}$/.test(currency) || [sku, color, size].some(value => value.length > 80)) { setError('Selecciona un producto e introduce un precio válido y un código de moneda de tres letras.'); return; }
    const id = variantId || crypto.randomUUID();
    if (!variantId) pendingVariant.current = { id, productId };
    start('save_variant', { p_id: id, p_product_id: productId, p_sku: sku.trim() || null, p_color: color.trim() || null, p_size: size.trim() || null, p_price_minor: minor, p_currency: currency, p_made_to_order: madeToOrder, p_active: active }, variantId ? 'Guardar variante' : 'Crear variante');
  }
  function startNewProduct() {
    selectedProduct.current = ''; selectedVariant.current = ''; setProductId(''); setVariantId(''); setProductPickerQuery(''); setProductPickerOpen(false); setVariantPickerQuery(''); setVariantPickerOpen(false); setName(''); setProductCode(''); setSlug(''); setDescription(''); setMaterial(''); setCategoryId(''); setFeatured(false); setSku(''); setColor(''); setSize(''); setPrice(''); setCurrency('USD'); setMadeToOrder(false); setActive(true); setError(''); setPhotoMessage(''); setProductDialogOpen(true);
  }
  function discardPhotoSelection() {
    creation.current = null; pendingProduct.current = null; setCreationId(''); setNewPhotos([]); setPhotoVersion(value => value + 1); setPhotoMessage('Selección descartada. Revisa las fotos guardadas del producto antes de agregar otras.'); void refresh();
  }
  const matchingProducts = products.filter(item => {
    const query = productPickerQuery.trim().toLocaleLowerCase();
    return !query || `${item.name} ${item.product_code ?? ''}`.toLocaleLowerCase().includes(query);
  }).slice(0, 12);
  const productLabel = (item: Product) => `${item.name}${item.product_code ? ` · ${item.product_code}` : ''}`;
  const matchingVariants = variants.filter(item => item.product_id === productId && (!variantPickerQuery.trim() || variantName(item).toLocaleLowerCase().includes(variantPickerQuery.trim().toLocaleLowerCase())));
  return <section>
    <div className="admin-catalog-heading"><div><h2>Catálogo</h2><p>Organiza tus productos y categorías desde espacios separados.</p></div></div>
    <div className="admin-catalog-tabs" role="tablist" aria-label="Gestión del catálogo">
      <button type="button" role="tab" aria-selected={catalogTab === 'create'} className={catalogTab === 'create' ? 'is-active' : ''} onClick={() => setCatalogTab('create')}>1. Crear producto</button>
      <button type="button" role="tab" aria-selected={catalogTab === 'categories'} className={catalogTab === 'categories' ? 'is-active' : ''} onClick={() => setCatalogTab('categories')}>2. Crear / editar categoría</button>
      <button type="button" role="tab" aria-selected={catalogTab === 'edit'} className={catalogTab === 'edit' ? 'is-active' : ''} onClick={() => setCatalogTab('edit')}>3. Editar producto</button>
    </div>
    {error && <p className="admin-notice" role="status">{error}</p>}
    {catalogTab === 'categories' ? <div className="admin-catalog-tab-content">
      <div><h3>Crear categoría</h3><p>Las categorías ayudan a ordenar y filtrar tus productos.</p></div>
      <form className="admin-category-form" onSubmit={event => { event.preventDefault(); const categorySlug = slugFromName(newCategory); if (!categorySlug || newCategory.trim().length > 120) { setError('Escribe un nombre válido para la categoría.'); return; } const categoryIdToSave = editingCategoryId || crypto.randomUUID(); start('save_category', { p_id: categoryIdToSave, p_name: newCategory.trim(), p_slug: categorySlug }, `${editingCategoryId ? 'Editar' : 'Crear'} categoría: ${newCategory.trim()}`); setNewCategory(''); setEditingCategoryId(''); }}><label>{editingCategoryId ? 'Editar categoría' : 'Nombre de la categoría'}<input required maxLength={120} value={newCategory} onChange={event => setNewCategory(event.target.value)} placeholder="Ej. Aretes" /></label><div>{editingCategoryId && <button type="button" className="admin-button-secondary" disabled={busy} onClick={() => { setNewCategory(''); setEditingCategoryId(''); }}>Cancelar</button>}<button disabled={!online || busy}>{editingCategoryId ? 'Guardar cambios' : <><Plus size={16} aria-hidden="true" />Crear categoría</>}</button></div></form>
      <div className="admin-category-list"><h3>Categorías existentes</h3>{categories.length ? <ul>{categories.map(category => <li key={category.id}><span>{category.name}</span><button type="button" className="admin-button-secondary" disabled={busy} onClick={() => { setEditingCategoryId(category.id); setNewCategory(category.name); }}>Editar</button></li>)}</ul> : <p>Aún no hay categorías creadas.</p>}</div>
    </div> : catalogTab === 'create' ? <div className="admin-catalog-tab-content admin-create-product-tab"><div><h3>Crear un producto nuevo</h3><p>Registra la información, el código, las fotos y la primera variante de tu producto.</p></div><div className="admin-create-product-steps"><span><strong>1</strong><b>Información</b><small>Nombre, código y categoría</small></span><span><strong>2</strong><b>Fotos</b><small>Hasta cuatro fotografías</small></span><span><strong>3</strong><b>Variantes</b><small>Precio, talla y color</small></span></div><Button type="button" onClick={() => { startNewProduct(); setCatalogTab('edit'); }}><Plus className="size-4" aria-hidden="true" />Comenzar creación</Button></div> : <>
      <div className="admin-product-actions"><div><h3>{productId ? 'Producto seleccionado' : 'Editar producto existente'}</h3><p>{productId ? 'Edita sus datos, fotos y variantes cuando lo necesites.' : 'Busca una pieza por nombre, código o ID para editarla.'}</p></div>{productId && <Button type="button" variant="outline" onClick={() => setProductDialogOpen(true)}><ChevronDown className="size-4" aria-hidden="true" />Editar datos del producto</Button>}</div>
      <div className="admin-product-filters"><label>Buscar producto<input type="search" value={productSearchInput} onChange={event => setProductSearchInput(event.target.value)} placeholder="Nombre, código o ID…" /></label><label>Filtrar por categoría<select value={productCategoryFilter} onChange={event => setProductCategoryFilter(event.target.value)}><option value="">Todas las categorías</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label></div>
      <div className="admin-product-picker"><label htmlFor="existing-product-search">Buscar y seleccionar producto</label><div className="admin-product-picker-input"><input id="existing-product-search" type="search" disabled={busy || photoBusy || !!creationId} value={productPickerQuery} onFocus={() => setProductPickerOpen(true)} onChange={event => { setProductPickerQuery(event.target.value); setProductPickerOpen(true); setProductSearchInput(event.target.value); }} onBlur={() => window.setTimeout(() => setProductPickerOpen(false), 150)} placeholder="Escribe el nombre, código o ID…" autoComplete="off" />{productId && <button type="button" className="admin-picker-clear" disabled={busy || photoBusy || !!creationId} onMouseDown={event => event.preventDefault()} onClick={() => { selectedProduct.current = ''; selectedVariant.current = ''; setProductId(''); setVariantId(''); setProductPickerQuery(''); setProductPickerOpen(false); }}>Limpiar</button>}</div>{productPickerOpen && <div className="admin-product-picker-results" role="listbox" aria-label="Productos encontrados">{matchingProducts.length ? matchingProducts.map(item => <button type="button" role="option" aria-selected={item.id === productId} key={item.id} onMouseDown={event => event.preventDefault()} onClick={() => chooseProduct(item.id)}><span>{productLabel(item)}</span><small>{item.status === 'draft' ? 'Borrador' : item.status === 'published' ? 'Publicado' : 'Archivado'}</small></button>) : <p>No encontramos productos con esa búsqueda.</p>}</div>}</div><p className="admin-filter-hint">{products.length === 100 ? 'Mostrando los primeros 100 resultados. Afina la búsqueda para encontrar una pieza.' : `${products.length} producto${products.length === 1 ? '' : 's'} encontrado${products.length === 1 ? '' : 's'}.`}</p>
      {(photoMessage || creationId) && <div className="admin-photo-progress" role="status"><p>{photoMessage || 'Tus fotos están preparadas. Termina de guardar el producto para subirlas.'}</p>{creationId && !photoBusy && productId === creationId && <button type="button" disabled={busy || !online} onClick={() => void finishCreationPhotos()}>Reintentar fotos del producto</button>}{creationId && !photoBusy && <button className="admin-button-secondary" type="button" disabled={busy} onClick={() => setDiscardPhotosConfirmation(true)}>Descartar selección de fotos</button>}</div>}
      <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}><DialogContent className="rocha-admin-dialog max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{productId ? 'Editar producto' : 'Crear nuevo producto'}</DialogTitle><DialogDescription>{productId ? 'Actualiza los datos de la pieza y guarda los cambios.' : 'Completa los datos y añade entre una y cuatro fotos antes de guardar.'}</DialogDescription></DialogHeader><form onSubmit={saveProduct}><h3>{productId ? 'Información de la pieza' : 'Información del nuevo producto'}</h3><label>Nombre<input value={name} maxLength={200} required onChange={e => setName(e.target.value)} /></label><label>Código o ID del producto<input value={productCode} maxLength={120} onChange={e => setProductCode(e.target.value)} placeholder="Ej. AN-001" /><small>Es el código que usa tu emprendimiento; es opcional y debe ser único.</small></label><label>Categoría<select value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">Sin categoría</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Dirección corta<input value={slug} onChange={e => setSlug(e.target.value)} placeholder="Se genera a partir del nombre" /></label><label>Descripción<textarea value={description} onChange={e => setDescription(e.target.value)} /></label><label>Material<input value={material} onChange={e => setMaterial(e.target.value)} /></label><label><span><input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} /> Destacado</span></label>{(!productId || creationId === productId) && <NewProductPhotos photos={newPhotos} disabled={busy || photoBusy || !!creationId} onChange={setNewPhotos} />}<button disabled={!online || busy || photoBusy || (productId !== '' && !!creationId)}>{productId ? 'Guardar producto' : 'Guardar producto y fotos'}</button></form></DialogContent></Dialog>
      {productId && <form onSubmit={saveVariant}><h3>Variante</h3><div className="admin-product-picker"><label htmlFor="variant-search">Buscar variante</label><div className="admin-product-picker-input"><input id="variant-search" type="search" value={variantPickerQuery} onFocus={() => setVariantPickerOpen(true)} onChange={event => { setVariantPickerQuery(event.target.value); setVariantPickerOpen(true); }} onBlur={() => window.setTimeout(() => setVariantPickerOpen(false), 150)} placeholder="Color, talla o SKU…" autoComplete="off" />{variantId && <button type="button" className="admin-picker-clear" onMouseDown={event => event.preventDefault()} onClick={() => { setVariantId(''); setVariantPickerQuery(''); setVariantPickerOpen(false); setSku(''); setColor(''); setSize(''); setPrice(''); }}>Nueva</button>}</div>{variantPickerOpen && <div className="admin-product-picker-results" role="listbox" aria-label="Variantes encontradas"><button type="button" role="option" aria-selected={!variantId} onMouseDown={event => event.preventDefault()} onClick={() => { setVariantId(''); setVariantPickerQuery(''); setVariantPickerOpen(false); setSku(''); setColor(''); setSize(''); setPrice(''); }}>Crear variante nueva</button>{matchingVariants.map(item => <button type="button" role="option" aria-selected={item.id === variantId} key={item.id} onMouseDown={event => event.preventDefault()} onClick={() => chooseVariant(item.id)}>{variantName(item)}</button>)}</div>}</div><label>Referencia o SKU<input value={sku} onChange={e => setSku(e.target.value)} /></label><label>Color<input value={color} onChange={e => setColor(e.target.value)} /></label><label>Talla<input value={size} onChange={e => setSize(e.target.value)} /></label><label>Precio<input inputMode="decimal" required value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" /></label><label>Moneda<input required minLength={3} maxLength={3} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label><label><span><input type="checkbox" checked={madeToOrder} onChange={e => setMadeToOrder(e.target.checked)} /> Disponible por encargo</span></label><label><span><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Variante activa</span></label><p>Una variante nueva inicia sin existencias; puedes registrar entradas en Inventario.</p><button disabled={!online || busy}>Guardar variante</button></form>}
      {productId && <p>Si tu iPhone guarda una foto en formato HEIC y no permite seleccionarla, expórtala como JPEG o PNG antes de subirla.</p>}
      {products.filter(item => item.id === productId).map(item => <ProductPhotos key={item.id} productId={item.id} productName={item.name} status={item.status} hasActiveVariant={variants.some(v => v.product_id === item.id && v.active)} online={online} busy={busy || photoBusy || !!creationId} version={version + photoVersion} start={start} />)}
    </>}
    <AdminConfirmDialog open={discardPhotosConfirmation} onOpenChange={setDiscardPhotosConfirmation} title="Descartar selección de fotos" description="El producto y los archivos que ya se guardaron se conservarán. Podrás agregar otras fotos después." confirmLabel="Descartar selección" onConfirm={discardPhotoSelection} destructive />
  </section>;
}
