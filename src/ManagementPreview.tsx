import type { StoreData } from "./types/content";

/** Local-only preview: production access must be implemented with server-enforced authentication. */
export function ManagementPreview({ data }: { data: StoreData }) {
  return (
    <main className="management-preview">
      <header>
        <p>Joyería Rocha · vista de desarrollo</p>
        <h1>Administración</h1>
        <p>Prototipo local de solo lectura. El acceso seguro y el guardado estarán disponibles cuando se conecte el servicio.</p>
      </header>
      <section aria-labelledby="management-products">
        <h2 id="management-products">Productos actuales</h2>
        {data.products.length ? (
          <div className="management-list">
            {data.products.map((product) => (
              <article key={product.id}>
                <strong>{product.name}</strong>
                <span>{product.material} · {product.stock} disponibles</span>
              </article>
            ))}
          </div>
        ) : <p>Aún no hay productos en la fuente de datos configurada.</p>}
        <p>Las variantes y sus existencias individuales se conectarán con la base de datos.</p>
      </section>
      <section aria-labelledby="management-next">
        <h2 id="management-next">Funciones por conectar</h2>
        <ul>
          <li>Productos, fotos y variantes con inventario individual.</li>
          <li>Solicitudes de pedidos y seguimiento por WhatsApp.</li>
          <li>Entradas, salidas y ajustes de inventario.</li>
          <li>Ventas rápidas y comprobantes digitales.</li>
        </ul>
      </section>
      <a href="/">Volver a la tienda</a>
    </main>
  );
}
