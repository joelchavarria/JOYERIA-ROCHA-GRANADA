import { useMemo, useReducer, useState } from "react";
import { ChevronDown, Gem, Search, SlidersHorizontal } from "lucide-react";
import type { Product, StoreData } from "../types/content";
import type { CartItem, Route } from "../domain/storefront";
import { formatPrice } from "../domain/storefront";
import { catalogFilterReducer, initialCatalogFilters, normalize } from "../domain/catalog";
import type { SortOption } from "../domain/catalog";
import { ProductCard } from "../components/ProductCard";
import { ProductDetailModal } from "../components/ProductDetailModal";
import { groupCatalogProducts } from "../domain/catalogGroups";
import { compareProductPrices, matchesAvailability, matchesPriceLimit } from "../domain/productAvailability";
export function CatalogPage({
  data,
  whatsappUrl,
  navigate,
  addToCart,
  cart,
}: {
  data: StoreData;
  whatsappUrl: string;
  navigate: (route: Route) => void;
  addToCart: (product: Product, quantity?: number) => void;
  cart: CartItem[];
}) {
  const [filters, dispatchFilters] = useReducer(catalogFilterReducer, initialCatalogFilters);
  const [openedProduct, setOpenedProduct] = useState<Product | null>(null);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const allGroups = useMemo(() => groupCatalogProducts(data.products), [data.products]);

  const categoryById = useMemo(() => new Map(data.categories.map((category) => [category.id, category])), [data]);
  const materials = useMemo(
    () =>
      Array.from(new Set(data.products.flatMap((product) => product.material.split("/").map((item) => item.trim()))))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [data.products],
  );
  const pricedProducts = useMemo(() => data.products.filter(product => !product.inquiryOnly), [data.products]);
  const currencies = useMemo(() => Array.from(new Set(pricedProducts.map(product => product.currency ?? "USD"))), [pricedProducts]);
  const mixedCurrencies = currencies.length > 1;
  const topPrice = useMemo(() => Math.ceil(Math.max(...pricedProducts.map((product) => product.price), 0)), [pricedProducts]);
  const effectiveMaxPrice = filters.maxPrice ?? topPrice;

  const filteredProducts = useMemo(() => {
    const cleanQuery = normalize(filters.query);
    const nextProducts = data.products.filter((product) => {
      const category = categoryById.get(product.categoryId);
      const searchable = normalize(`${product.name} ${product.productCode ?? ""} ${product.variantLabel ?? ""} ${product.material} ${product.description} ${category?.name ?? ""}`);
      const matchesQuery = cleanQuery ? searchable.includes(cleanQuery) : true;
      const matchesCategory = filters.activeCategory === "todos" || product.categoryId === filters.activeCategory;
      const matchesMaterial =
        filters.activeMaterial === "todos" || normalize(product.material).includes(normalize(filters.activeMaterial));
      return matchesQuery && matchesCategory && matchesMaterial && matchesAvailability(product, filters.availability)
        && matchesPriceLimit(product, mixedCurrencies ? null : filters.maxPrice);
    });

    return [...nextProducts].sort((a, b) => {
      if (!mixedCurrencies && filters.sort === "price-asc") return compareProductPrices(a, b, false);
      if (!mixedCurrencies && filters.sort === "price-desc") return compareProductPrices(a, b, true);
      if (filters.sort === "name") return a.name.localeCompare(b.name);
      return Number(b.featured) - Number(a.featured) || b.stock - a.stock;
    });
  }, [categoryById, data.products, filters, mixedCurrencies]);
  const matchingGroups = useMemo(() => [...groupCatalogProducts(filteredProducts).values()], [filteredProducts]);

  const resetFilters = () => {
    dispatchFilters({ type: "reset" });
  };

  return (
    <>
      <section className="catalog-hero">
        <div>
          <button className="crumb" type="button" onClick={() => navigate("/")}>
            Inicio
          </button>
          <span>/ Catálogo</span>
        </div>
        <h1>Catálogo de joyería</h1>
        <p>
          Explora nuestra selección y encuentra una pieza para cada ocasión.
        </p>
        <div className="catalog-collection-links" aria-label="Explorar colecciones">
          <button type="button" className={filters.activeCategory === "todos" ? "active" : ""} onClick={() => dispatchFilters({ type: "category", value: "todos" })}>Ver toda la colección</button>
          {data.categories.slice(0, 4).map(category => <button key={category.id} type="button" className={filters.activeCategory === category.id ? "active" : ""} onClick={() => dispatchFilters({ type: "category", value: category.id })}>{category.name}</button>)}
        </div>
      </section>

      <section className="catalog-layout">
        <button className="catalog-filter-toggle" type="button" aria-controls="catalog-filters" aria-expanded={filtersExpanded} onClick={() => setFiltersExpanded(value => !value)}><SlidersHorizontal size={17} aria-hidden="true" />{filtersExpanded ? "Ocultar filtros" : "Mostrar filtros"}<ChevronDown size={17} aria-hidden="true" /></button>
        <aside id="catalog-filters" className={`filter-panel catalog-filter-panel${filtersExpanded ? " is-open" : ""}`} aria-label="Filtros del catálogo">
          <div className="filter-title">
            <SlidersHorizontal size={18} aria-hidden="true" />
            Filtros
          </div>

          <label className="search-field">
            <span>Buscar</span>
            <div>
              <Search size={17} aria-hidden="true" />
              <input
                value={filters.query}
                onChange={(event) => dispatchFilters({ type: "query", value: event.target.value })}
                placeholder="Aretes, plata..."
              />
            </div>
          </label>

          <FilterGroup title="Categoría">
            <FilterButton active={filters.activeCategory === "todos"} onClick={() => dispatchFilters({ type: "category", value: "todos" })}>
              Todas
            </FilterButton>
            {data.categories.map((category) => (
              <FilterButton
                key={category.id}
                active={filters.activeCategory === category.id}
                onClick={() => dispatchFilters({ type: "category", value: category.id })}
              >
                {category.name}
              </FilterButton>
            ))}
          </FilterGroup>

          <FilterGroup title="Material">
            <FilterButton active={filters.activeMaterial === "todos"} onClick={() => dispatchFilters({ type: "material", value: "todos" })}>
              Todos
            </FilterButton>
            {materials.map((material) => (
              <FilterButton
                key={material}
                active={filters.activeMaterial === material}
                onClick={() => dispatchFilters({ type: "material", value: material })}
              >
                {material}
              </FilterButton>
            ))}
          </FilterGroup>

          <FilterGroup title="Disponibilidad">
            <FilterButton active={filters.availability === "todos"} onClick={() => dispatchFilters({ type: "availability", value: "todos" })}>
              Todo
            </FilterButton>
            <FilterButton
              active={filters.availability === "disponible"}
              onClick={() => dispatchFilters({ type: "availability", value: "disponible" })}
            >
              Disponible
            </FilterButton>
            <FilterButton
              active={filters.availability === "encargo"}
              onClick={() => dispatchFilters({ type: "availability", value: "encargo" })}
            >
              Por encargo
            </FilterButton>
            {data.products.some(product => product.inquiryOnly) && <FilterButton
              active={filters.availability === "consulta"}
              onClick={() => dispatchFilters({ type: "availability", value: "consulta" })}
            >
              Por consultar
            </FilterButton>}
          </FilterGroup>

          {!mixedCurrencies && pricedProducts.length > 0 && <label className="range-field">
            <span>Precio máximo</span>
            <strong>{formatPrice(effectiveMaxPrice, currencies[0])}</strong>
            <input
              min="0"
              max={topPrice}
              step="5"
              type="range"
              value={effectiveMaxPrice}
              onChange={(event) => dispatchFilters({ type: "maxPrice", value: Number(event.target.value) })}
            />
          </label>}

          <button className="reset-button" type="button" onClick={resetFilters}>
            Limpiar filtros
          </button>
        </aside>

        <div className="catalog-results">
          <div className="catalog-toolbar">
            <div>
              <p>{matchingGroups.length} {matchingGroups.length === 1 ? "producto" : "productos"}</p>
              <h2>{filters.activeCategory === "todos" ? "Todas las piezas" : categoryById.get(filters.activeCategory)?.name}</h2>
            </div>
            <label className="sort-field">
              <span>Ordenar</span>
              <select
                value={filters.sort}
                onChange={(event) => dispatchFilters({ type: "sort", value: event.target.value as SortOption })}
              >
                <option value="featured">Destacados primero</option>
                <option disabled={mixedCurrencies || pricedProducts.length === 0} value="price-asc">Precio menor a mayor</option>
                <option disabled={mixedCurrencies || pricedProducts.length === 0} value="price-desc">Precio mayor a menor</option>
                <option value="name">Nombre A-Z</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          </div>

          {filteredProducts.length > 0 ? (
            <div className="catalog-grid">
              {matchingGroups.map(([product]) => (
                <ProductCard
                  key={product.productId ?? product.id}
                  category={categoryById.get(product.categoryId)}
                  product={product}
                  variants={allGroups.get(product.productId ?? product.id) ?? [product]}
                  onOpen={() => setOpenedProduct(product)}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <Gem size={32} aria-hidden="true" />
              {data.catalogError ? (
                <>
                  <h3>No pudimos cargar el catálogo</h3>
                  <p>Inténtalo más tarde.</p>
                  {whatsappUrl && <a className="primary-action" href={whatsappUrl} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>}
                </>
              ) : data.products.length === 0 ? (
                <>
                  <h3>Estamos preparando nuestra colección</h3>
                  <p>Mientras tanto, escríbenos para conocer las piezas disponibles.</p>
                  {whatsappUrl && <a className="primary-action" href={whatsappUrl} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>}
                </>
              ) : (
                <>
                  <h3>No hay piezas con esos filtros</h3>
                  <p>Prueba otra categoría, material o rango de precio.</p>
                  <button type="button" onClick={resetFilters}>
                    Ver todo
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </section>
      {openedProduct && <ProductDetailModal
        key={openedProduct.productId ?? openedProduct.id}
        product={openedProduct}
        variants={allGroups.get(openedProduct.productId ?? openedProduct.id) ?? [openedProduct]}
        category={categoryById.get(openedProduct.categoryId)}
        cart={cart}
        whatsappUrl={whatsappUrl}
        addToCart={addToCart}
        onClose={() => setOpenedProduct(null)}
        onViewCart={() => { setOpenedProduct(null); navigate("/seleccion"); }}
      />}
    </>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="filter-group">
      <span>{title}</span>
      <div>{children}</div>
    </div>
  );
}

function FilterButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button className={active ? "active" : ""} type="button" onClick={onClick}>
      {children}
    </button>
  );
}

