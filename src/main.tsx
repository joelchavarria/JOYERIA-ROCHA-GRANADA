import { StrictMode, useEffect, useMemo, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronDown,
  Gem,
  Instagram,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { loadStoreData } from "./lib/content";
import { ManagementPreview } from "./ManagementPreview";
import type { Category, Product, StoreData } from "./types/content";
import type { CSSProperties } from "react";
import "./styles.css";

const currency = new Intl.NumberFormat("es-NI", {
  style: "currency",
  currency: "USD",
});

type Route = "/" | "/catalogo" | "/seleccion";
type CartItem = { product: Product; quantity: number };
type SortOption = "featured" | "price-asc" | "price-desc" | "name";

type CatalogFilters = {
  query: string;
  activeCategory: string;
  activeMaterial: string;
  availability: string;
  sort: SortOption;
  maxPrice: number | null;
};

type CatalogFilterAction =
  | { type: "query"; value: string }
  | { type: "category"; value: string }
  | { type: "material"; value: string }
  | { type: "availability"; value: string }
  | { type: "sort"; value: SortOption }
  | { type: "maxPrice"; value: number }
  | { type: "reset" };

const initialCatalogFilters: CatalogFilters = {
  query: "",
  activeCategory: "todos",
  activeMaterial: "todos",
  availability: "todos",
  sort: "featured",
  maxPrice: null,
};

function catalogFilterReducer(state: CatalogFilters, action: CatalogFilterAction): CatalogFilters {
  switch (action.type) {
    case "query":
      return { ...state, query: action.value };
    case "category":
      return { ...state, activeCategory: action.value };
    case "material":
      return { ...state, activeMaterial: action.value };
    case "availability":
      return { ...state, availability: action.value };
    case "sort":
      return { ...state, sort: action.value };
    case "maxPrice":
      return { ...state, maxPrice: action.value };
    case "reset":
      return initialCatalogFilters;
    default:
      return state;
  }
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const getRoute = (): Route => {
  if (window.location.pathname === "/catalogo") return "/catalogo";
  if (window.location.pathname === "/seleccion") return "/seleccion";
  return "/";
};

const getLeadSource = () => {
  const params = new URLSearchParams(window.location.search);
  const utmSource = normalize(params.get("utm_source") ?? "");
  const referrer = normalize(document.referrer);

  if (utmSource.includes("facebook") || params.has("fbclid") || referrer.includes("facebook.com")) {
    return "Facebook";
  }

  if (
    utmSource.includes("instagram") ||
    utmSource.includes("ig") ||
    params.has("igsh") ||
    referrer.includes("instagram.com")
  ) {
    return "Instagram";
  }

  if (utmSource) return params.get("utm_source") ?? "campaña digital";

  return "web oficial de Joyería Rocha";
};

const buildProductMessage = (product: Product, category?: Category) => {
  const source = getLeadSource();
  const originText = source === "web oficial de Joyería Rocha" ? `Vengo desde la ${source}.` : `Vengo desde ${source}.`;
  const imageUrl = new URL(product.imageUrl, window.location.origin).toString();

  return encodeURIComponent(
    [
      "Hola Joyería Rocha, me gustaría cotizar esta pieza.",
      originText,
      "",
      `Producto: ${product.name}`,
      `Categoría: ${category?.name ?? "Joyería"}`,
      `Material: ${product.material}`,
      `Precio visto en la web: ${currency.format(product.price)}`,
      `Disponibilidad: ${product.stock > 0 ? `${product.stock} disponibles` : "Por encargo"}`,
      `Foto: ${imageUrl}`,
      "",
      "¿Me pueden confirmar disponibilidad, forma de pago y tiempo de entrega?",
      `Página: ${window.location.href}`,
    ].join("\n"),
  );
};

function App() {
  const [data, setData] = useState<StoreData | null>(null);
  const [route, setRoute] = useState<Route>(getRoute);
  const [cart, setCart] = useState<CartItem[]>([]);
  const addToCart = (product: Product) => {
    setCart((items) => {
      const existing = items.find((item) => item.product.id === product.id);
      return existing
        ? items.map((item) => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)
        : [...items, { product, quantity: 1 }];
    });
  };

  useEffect(() => {
    loadStoreData().then(setData);
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(getRoute());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (nextRoute: Route) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState(null, "", nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!data) {
    return (
      <main className="loading">
        <Gem aria-hidden="true" />
        <span>Cargando tienda...</span>
      </main>
    );
  }

  if (import.meta.env.DEV && window.location.pathname === "/gestion-vista-previa") {
    return <ManagementPreview data={data} />;
  }

  const whatsapp = data.home.whatsapp ?? "";
  const whatsappUrl = `https://wa.me/${whatsapp.replace(/\D/g, "")}`;
  const appStyle = {
    "--primary": data.theme.primary,
    "--accent": data.theme.accent,
    "--ink": data.theme.ink,
    "--bg": data.theme.background,
    "--surface": data.theme.surface,
  } as CSSProperties;

  return (
    <main style={appStyle}>
      <Header data={data} route={route} navigate={navigate} cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)} />
      {route === "/seleccion" ? (
        <CartPage cart={cart} setCart={setCart} navigate={navigate} />
      ) : route === "/catalogo" ? (
        <CatalogPage data={data} whatsappUrl={whatsappUrl} navigate={navigate} addToCart={addToCart} />
      ) : (
        <HomePage data={data} whatsappUrl={whatsappUrl} navigate={navigate} addToCart={addToCart} />
      )}
      <Footer data={data} />
    </main>
  );
}

function Header({
  data,
  route,
  navigate,
  cartCount,
}: {
  data: StoreData;
  route: Route;
  navigate: (route: Route) => void;
  cartCount: number;
}) {
  return (
    <header className="topbar">
      <button className="brand" type="button" onClick={() => navigate("/")} aria-label="Joyería Rocha inicio">
        <span className="brand-mark">
          <Gem size={20} aria-hidden="true" />
        </span>
        <span>{data.home.brand}</span>
      </button>
      <nav aria-label="Navegación principal">
        <button className={route === "/" ? "active" : ""} type="button" onClick={() => navigate("/")}>
          Inicio
        </button>
        <button className={route === "/catalogo" ? "active" : ""} type="button" onClick={() => navigate("/catalogo")}>
          Catálogo
        </button>
        <button type="button" className={route === "/seleccion" ? "active" : ""} onClick={() => navigate("/seleccion")}>Selección ({cartCount})</button>
        <a href="/#pagos">Pagos</a>
      </nav>
      <a className="icon-link" href={data.home.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
        <Instagram size={20} aria-hidden="true" />
      </a>
    </header>
  );
}

function HomePage({
  data,
  whatsappUrl,
  navigate,
  addToCart,
}: {
  data: StoreData;
  whatsappUrl: string;
  navigate: (route: Route) => void;
  addToCart: (product: Product) => void;
}) {
  const heroImage = data.home.hero_image;
  const featuredProducts = data.products.filter((product) => product.featured).slice(0, 4);
  const categoryById = useMemo(() => new Map(data.categories.map((category) => [category.id, category])), [data]);

  return (
    <>
      <section className="hero" id="inicio">
        <img src={heroImage} alt="Joyas finas de Joyería Rocha" />
        <div className="hero-content">
          <p>{data.home.eyebrow}</p>
          <h1>{data.home.brand}</h1>
          <strong>{data.home.headline}</strong>
          <span>{data.home.subheadline}</span>
          <div className="hero-actions">
            <button className="primary-action" type="button" onClick={() => navigate("/catalogo")}>
              Ver catálogo
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            <a className="secondary-action" href={whatsappUrl} target="_blank" rel="noreferrer">
              <MessageCircle size={20} aria-hidden="true" />
              Cotizar por WhatsApp
            </a>
          </div>
        </div>
      </section>

      <section className="trust-strip" aria-label="Servicios destacados">
        <div>
          <Sparkles size={18} aria-hidden="true" />
          Diseños a medida
        </div>
        <div>
          <ShieldCheck size={18} aria-hidden="true" />
          Oro, plata, acero y reparación
        </div>
        <div>
          <MapPin size={18} aria-hidden="true" />
          {data.home.location}
        </div>
      </section>

      <section className="section showroom">
        <div className="section-heading">
          <p>Selección destacada</p>
          <h2>Piezas listas para consultar</h2>
        </div>
        <div className="home-grid">
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.id}
              category={categoryById.get(product.categoryId)}
              product={product}
              whatsappUrl={whatsappUrl}
              addToCart={addToCart}
            />
          ))}
        </div>
        <button className="wide-action" type="button" onClick={() => navigate("/catalogo")}>
          Explorar todo el catálogo
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </section>

      <section className="section atelier" id="personalizados">
        <div>
          <p className="eyebrow">Trabajo artesanal</p>
          <h2>Una joya con intención, material y acabado definidos</h2>
          <p>
            Joyería Rocha trabaja piezas por encargo, reparación y recreación de diseños. El catálogo ayuda a iniciar la
            conversación con referencia, material y presupuesto claro.
          </p>
          <a className="primary-action compact" href={whatsappUrl} target="_blank" rel="noreferrer">
            <MessageCircle size={18} aria-hidden="true" />
            Enviar idea
          </a>
        </div>
        <div className="process-list">
          <span>
            <Search size={18} aria-hidden="true" />
            Búsqueda por categoría, material y precio
          </span>
          <span>
            <Gem size={18} aria-hidden="true" />
            Piezas en oro, plata, acero y acabados especiales
          </span>
          <span>
            <ShieldCheck size={18} aria-hidden="true" />
            Consulta directa para disponibilidad y encargo
          </span>
        </div>
      </section>

      <section className="banner">
        <p>{data.home.banner_text}</p>
      </section>

      <PaymentsSection data={data} />
    </>
  );
}

function CatalogPage({
  data,
  whatsappUrl,
  navigate,
  addToCart,
}: {
  data: StoreData;
  whatsappUrl: string;
  navigate: (route: Route) => void;
  addToCart: (product: Product) => void;
}) {
  const [filters, dispatchFilters] = useReducer(catalogFilterReducer, initialCatalogFilters);

  const categoryById = useMemo(() => new Map(data.categories.map((category) => [category.id, category])), [data]);
  const materials = useMemo(
    () =>
      Array.from(new Set(data.products.flatMap((product) => product.material.split("/").map((item) => item.trim()))))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [data.products],
  );
  const topPrice = useMemo(() => Math.ceil(Math.max(...data.products.map((product) => product.price), 0)), [data.products]);
  const effectiveMaxPrice = filters.maxPrice ?? topPrice;

  const filteredProducts = useMemo(() => {
    const cleanQuery = normalize(filters.query);
    const nextProducts = data.products.filter((product) => {
      const category = categoryById.get(product.categoryId);
      const searchable = normalize(`${product.name} ${product.material} ${product.description} ${category?.name ?? ""}`);
      const matchesQuery = cleanQuery ? searchable.includes(cleanQuery) : true;
      const matchesCategory = filters.activeCategory === "todos" || product.categoryId === filters.activeCategory;
      const matchesMaterial =
        filters.activeMaterial === "todos" || normalize(product.material).includes(normalize(filters.activeMaterial));
      const matchesAvailability =
        filters.availability === "todos" ||
        (filters.availability === "disponible" ? product.stock > 0 : product.stock <= 0);
      return matchesQuery && matchesCategory && matchesMaterial && matchesAvailability && product.price <= effectiveMaxPrice;
    });

    return [...nextProducts].sort((a, b) => {
      if (filters.sort === "price-asc") return a.price - b.price;
      if (filters.sort === "price-desc") return b.price - a.price;
      if (filters.sort === "name") return a.name.localeCompare(b.name);
      return Number(b.featured) - Number(a.featured) || b.stock - a.stock;
    });
  }, [categoryById, data.products, effectiveMaxPrice, filters]);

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
          Explora piezas por categoría, material, precio y disponibilidad. Cada producto está conectado al contenido
          editable de Joyería Rocha.
        </p>
      </section>

      <section className="catalog-layout">
        <aside className="filter-panel" aria-label="Filtros del catálogo">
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
          </FilterGroup>

          <label className="range-field">
            <span>Precio máximo</span>
            <strong>{currency.format(effectiveMaxPrice)}</strong>
            <input
              min="0"
              max={topPrice}
              step="5"
              type="range"
              value={effectiveMaxPrice}
              onChange={(event) => dispatchFilters({ type: "maxPrice", value: Number(event.target.value) })}
            />
          </label>

          <button className="reset-button" type="button" onClick={resetFilters}>
            Limpiar filtros
          </button>
        </aside>

        <div className="catalog-results">
          <div className="catalog-toolbar">
            <div>
              <p>{filteredProducts.length} productos</p>
              <h2>{filters.activeCategory === "todos" ? "Todas las piezas" : categoryById.get(filters.activeCategory)?.name}</h2>
            </div>
            <label className="sort-field">
              <span>Ordenar</span>
              <select
                value={filters.sort}
                onChange={(event) => dispatchFilters({ type: "sort", value: event.target.value as SortOption })}
              >
                <option value="featured">Destacados primero</option>
                <option value="price-asc">Precio menor a mayor</option>
                <option value="price-desc">Precio mayor a menor</option>
                <option value="name">Nombre A-Z</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          </div>

          {filteredProducts.length > 0 ? (
            <div className="catalog-grid">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  category={categoryById.get(product.categoryId)}
                  product={product}
                  whatsappUrl={whatsappUrl}
                  addToCart={addToCart}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <Gem size={32} aria-hidden="true" />
              {data.products.length === 0 ? (
                <>
                  <h3>Catálogo pendiente de Google Sheets</h3>
                  <p>La web está lista, pero Google todavía no está entregando la pestaña productos como CSV público.</p>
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

function ProductCard({
  product,
  category,
  whatsappUrl,
  addToCart,
}: {
  product: Product;
  category?: Category;
  whatsappUrl: string;
  addToCart: (product: Product) => void;
}) {
  const message = buildProductMessage(product, category);

  return (
    <article className="product-card">
      <div className="product-image">
        <img
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.dataset.failed = "true";
          }}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth === 0) {
              event.currentTarget.dataset.failed = "true";
            }
          }}
        />
        {product.featured && <span>Destacado</span>}
      </div>
      <div className="product-body">
        <div className="product-kicker">
          <p>{category?.name ?? "Joyería"}</p>
          <small>{product.stock > 0 ? `${product.stock} disp.` : "Encargo"}</small>
        </div>
        <h3>{product.name}</h3>
        <span>{product.description}</span>
        <dl className="product-specs">
          <div>
            <dt>Material</dt>
            <dd>{product.material}</dd>
          </div>
          <div>
            <dt>Precio</dt>
            <dd>{currency.format(product.price)}</dd>
          </div>
        </dl>
        <button className="cart-add" type="button" onClick={() => addToCart(product)}>Agregar a mi selección</button>
        <a href={`${whatsappUrl}?text=${message}`} target="_blank" rel="noreferrer">
          <MessageCircle size={18} aria-hidden="true" />
          Consultar
        </a>
      </div>
    </article>
  );
}

function CartPage({ cart, setCart, navigate }: {
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  navigate: (route: Route) => void;
}) {
  const total = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  return (
    <section className="section cart-page">
      <p className="eyebrow">Tus piezas favoritas</p>
      <h1>Mi selección</h1>
      {cart.length === 0 ? <p>Tu selección está vacía.</p> : <>
        <div className="cart-list">
          {cart.map(({ product, quantity }) => <article key={product.id} className="cart-row">
            <img src={product.imageUrl} alt="" />
            <div><strong>{product.name}</strong><p>{currency.format(product.price)} · Cantidad: {quantity}</p></div>
            <div className="cart-controls">
              <button type="button" aria-label={`Quitar una unidad de ${product.name}`} onClick={() => setCart((items) => items.flatMap((item) => item.product.id !== product.id ? [item] : item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : []))}>−</button>
              <button type="button" aria-label={`Agregar una unidad de ${product.name}`} onClick={() => setCart((items) => items.map((item) => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))}>+</button>
            </div>
          </article>)}
        </div>
        <p><strong>Total estimado: {currency.format(total)}</strong></p>
        <p>Los precios y la disponibilidad se confirman con la tienda. Tu selección permanece en esta página mientras navegas.</p>
        <p>El formulario de pedido estará disponible cuando se complete la conexión de la tienda.</p>
      </>}
      <button className="primary-action compact" type="button" onClick={() => navigate("/catalogo")}>Seguir viendo el catálogo</button>
    </section>
  );
}

function PaymentsSection({ data }: { data: StoreData }) {
  return (
    <section className="section payments" id="pagos">
      <div className="section-heading">
        <p>Datos bancarios editables</p>
        <h2>Opciones de pago</h2>
      </div>
      <div className="bank-grid">
        {data.bank.map((bank) => (
          <article key={`${bank.bank}-${bank.accountNumber}`}>
            <h3>{bank.bank}</h3>
            <dl>
              <div>
                <dt>Nombre</dt>
                <dd>{bank.accountName}</dd>
              </div>
              <div>
                <dt>Cuenta</dt>
                <dd>{bank.accountNumber}</dd>
              </div>
              <div>
                <dt>Moneda</dt>
                <dd>{bank.currency}</dd>
              </div>
            </dl>
            <p>{bank.note}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Footer({ data }: { data: StoreData }) {
  return (
    <footer>
      <strong>{data.home.brand}</strong>
      <div>
        {data.socials.map((social) => (
          <a key={social.url} href={social.url} target="_blank" rel="noreferrer">
            {social.label}
          </a>
        ))}
      </div>
    </footer>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
