import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { PosCacheService, PosInitPayload, PosPrecioCliente, PosPromocion } from './pos-cache.service';

describe('PosCacheService (Motor de Promociones y Precios)', () => {
  let service: PosCacheService;

  const basePayload = (
    promociones: Partial<PosPromocion>[] = [],
    preciosCliente: Partial<PosPrecioCliente>[] = []
  ): PosInitPayload => ({
    sucursal: {
      idSucursal: 1,
      sucursal: 'Matriz',
      direccion: null,
      telefono: null,
      manejaIva: 1,
      calculaIvaPos: 1,
      imprimeTicket: 1,
      bloqueoStock: 'estricto'
    },
    caja: { id: 1, caja: 'Caja 1', estatus_predeterminado: 1 },
    productos: [
      { id: 10, nombre: 'Pollo asado', idCategoria: 1, precio: 180, unidad_medida: 'Pza', cantidad: 50, stock_disponible: 50 },
      { id: 11, nombre: 'Medio pollo', idCategoria: 1, precio: 100, unidad_medida: 'Pza', cantidad: 50, stock_disponible: 50 },
      { id: 20, nombre: 'Hamburguesa', idCategoria: 2, precio: 80, unidad_medida: 'Pza', cantidad: 30, stock_disponible: 30 },
      { id: 30, nombre: 'Refresco', idCategoria: 3, precio: 35, unidad_medida: 'Pza', cantidad: 100, stock_disponible: 100 }
    ],
    productos_rapidos: [],
    categorias: [
      { id: 1, nombre: 'Pollos' },
      { id: 2, nombre: 'Hamburguesas' },
      { id: 3, nombre: 'Bebidas' }
    ],
    promociones: promociones.map((p, idx) => ({
      id: p.id ?? idx + 1,
      alcance: p.alcance ?? 'producto',
      idProducto: p.idProducto ?? null,
      idCategoria: p.idCategoria ?? null,
      idSucursal: p.idSucursal ?? null,
      descripcion: p.descripcion ?? 'Promo',
      tipo: p.tipo ?? 'porcentaje',
      valor: p.valor ?? 0,
      cantidad_compra: p.cantidad_compra ?? null,
      cantidad_gratis: p.cantidad_gratis ?? null,
      idProductoRegalo: p.idProductoRegalo ?? null,
      producto_regalo_nombre: p.producto_regalo_nombre ?? null,
      producto_regalo_unidad: p.producto_regalo_unidad ?? null,
      sin_vigencia: p.sin_vigencia ?? true,
      fecha_inicio: p.fecha_inicio ?? null,
      fecha_fin: p.fecha_fin ?? null,
      dias_semana: p.dias_semana ?? null,
      hora_inicio: p.hora_inicio ?? null,
      hora_fin: p.hora_fin ?? null
    })),
    precios_cliente: preciosCliente.map((pc, idx) => ({
      id: pc.id ?? idx + 1,
      idCliente: pc.idCliente ?? 5,
      alcance: pc.alcance ?? 'producto',
      idProducto: pc.idProducto ?? null,
      idCategoria: pc.idCategoria ?? null,
      idSucursal: pc.idSucursal ?? null,
      tipo_ajuste: pc.tipo_ajuste ?? 'fijo',
      valor_ajuste: pc.valor_ajuste ?? 0,
      precio_especial: pc.precio_especial ?? 0,
      cantidad_minima: pc.cantidad_minima ?? null,
      sin_vigencia: pc.sin_vigencia ?? true,
      fecha_inicio: pc.fecha_inicio ?? null,
      fecha_fin: pc.fecha_fin ?? null
    })),
    clientes: [
      { id: 1, nombre: 'Cliente General', limite_credito: 0, saldo_pendiente: 0, credito_disponible: 0 },
      { id: 5, nombre: 'Restaurante VIP', limite_credito: 5000, saldo_pendiente: 1000, credito_disponible: 4000 }
    ],
    canales_venta: [],
    ordenes_pendientes: []
  });

  const hydrate = (payload: PosInitPayload) => {
    (service as any).hydrate(payload);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(PosCacheService);
  });

  it('aplica descuento por porcentaje a partir de cantidad mínima (10+ piezas)', () => {
    hydrate(basePayload([
      { id: 1, idProducto: 10, descripcion: '10+ Pollos -15%', tipo: 'porcentaje', valor: 15, cantidad_compra: 10 }
    ]));

    // Con 9 piezas no aplica
    const carrito9: any[] = [{ id: 10, nombre: 'Pollo asado', cantidad: 9, precio: 180, subtotal: 1620 }];
    service.aplicarPromocionesACarrito(carrito9, 1, 1);
    expect(carrito9[0].precio).toBe(180);
    expect(carrito9[0].subtotal).toBe(1620);
    expect(carrito9[0].promocion).toBe('');

    // Con 10 piezas sí aplica 15% (180 -> 153)
    const carrito10: any[] = [{ id: 10, nombre: 'Pollo asado', cantidad: 10, precio: 180, subtotal: 1800 }];
    service.aplicarPromocionesACarrito(carrito10, 1, 1);
    expect(carrito10[0].precio).toBe(153);
    expect(carrito10[0].subtotal).toBe(1530);
    expect(carrito10[0].promocion).toBe('10+ Pollos -15%');
  });

  it('aplica descuento fijo ($ menos c/u) por categoría', () => {
    hydrate(basePayload([
      { id: 2, alcance: 'categoria', idCategoria: 1, descripcion: '-$20 en Pollos', tipo: 'descuento_fijo', valor: 20 }
    ]));

    const carrito: any[] = [
      { id: 10, nombre: 'Pollo asado', cantidad: 1, precio: 180, subtotal: 180 },
      { id: 11, nombre: 'Medio pollo', cantidad: 2, precio: 100, subtotal: 200 }
    ];
    service.aplicarPromocionesACarrito(carrito, 1, 1);

    expect(carrito[0].precio).toBe(160);
    expect(carrito[0].subtotal).toBe(160);
    expect(carrito[1].precio).toBe(80);
    expect(carrito[1].subtotal).toBe(160);
  });

  it('aplica 2x1 (oferta_dinamica) repartiendo piezas gratis proporcionalmente entre filas con distintas notas', () => {
    hydrate(basePayload([
      { id: 3, idProducto: 10, descripcion: 'Martes 2x1', tipo: 'oferta_dinamica', cantidad_compra: 2, cantidad_gratis: 1 }
    ]));

    // 2 pollos sin nota + 8 pollos "sin chile" = 10 pollos -> 5 gratis en total (1 gratis en fila 1, 4 gratis en fila 2)
    const carrito: any[] = [
      { id: 10, nombre: 'Pollo asado', cantidad: 2, precio: 180, subtotal: 360, notas: '' },
      { id: 10, nombre: 'Pollo asado', cantidad: 8, precio: 180, subtotal: 1440, notas: 'sin chile' }
    ];
    service.aplicarPromocionesACarrito(carrito, 1, 1);

    expect(carrito[0].piezasGratis).toBe(1);
    expect(carrito[0].subtotal).toBe(180);
    expect(carrito[0].promocion).toContain('(1 gratis)');

    expect(carrito[1].piezasGratis).toBe(4);
    expect(carrito[1].subtotal).toBe(720);
    expect(carrito[1].promocion).toContain('(4 gratis)');

    const total = carrito.reduce((s, i) => s + i.subtotal, 0);
    expect(total).toBe(900);
  });

  it('en 2x1 por categoría con precios distintos, regala el producto más barato', () => {
    hydrate(basePayload([
      { id: 4, alcance: 'categoria', idCategoria: 1, descripcion: '2x1 Pollos', tipo: 'oferta_dinamica', cantidad_compra: 2, cantidad_gratis: 1 }
    ]));

    const carrito: any[] = [
      { id: 10, nombre: 'Pollo asado', cantidad: 1, precio: 180, subtotal: 180 },
      { id: 11, nombre: 'Medio pollo', cantidad: 1, precio: 100, subtotal: 100 }
    ];
    service.aplicarPromocionesACarrito(carrito, 1, 1);

    expect(carrito[0].piezasGratis).toBe(0);
    expect(carrito[0].subtotal).toBe(180);
    expect(carrito[1].piezasGratis).toBe(1);
    expect(carrito[1].subtotal).toBe(0);
  });

  it('agrega, actualiza y elimina automáticamente la línea de Producto de Regalo en $0.00', () => {
    hydrate(basePayload([
      {
        id: 5,
        idProducto: 10,
        descripcion: '2 Pollos = 1 Hamburguesa gratis',
        tipo: 'regalo',
        cantidad_compra: 2,
        cantidad_gratis: 1,
        idProductoRegalo: 20
      }
    ]));

    const carrito: any[] = [{ id: 10, nombre: 'Pollo asado', cantidad: 2, precio: 180, subtotal: 360 }];
    const omitidos = new Set<number>();

    // Al llegar a 2 pollos, agrega 1 hamburguesa en $0.00
    service.aplicarPromocionesACarrito(carrito, 1, 1, { regalosOmitidos: omitidos });
    expect(carrito.length).toBe(2);
    expect(carrito[1].id).toBe(20);
    expect(carrito[1].esRegaloPromo).toBeTrue();
    expect(carrito[1].cantidad).toBe(1);
    expect(carrito[1].precio).toBe(0);
    expect(carrito[1].subtotal).toBe(0);

    // Al subir a 4 pollos, actualiza el regalo a 2 hamburguesas
    carrito[0].cantidad = 4;
    service.aplicarPromocionesACarrito(carrito, 1, 1, { regalosOmitidos: omitidos });
    expect(carrito.length).toBe(2);
    expect(carrito[1].cantidad).toBe(2);

    // Si el cajero omite el regalo, se retira del carrito
    omitidos.add(5);
    service.aplicarPromocionesACarrito(carrito, 1, 1, { regalosOmitidos: omitidos });
    expect(carrito.length).toBe(1);

    // Al bajar a 1 pollo se limpia omitidos y no hay regalo
    carrito[0].cantidad = 1;
    service.aplicarPromocionesACarrito(carrito, 1, 1, { regalosOmitidos: omitidos });
    expect(omitidos.has(5)).toBeFalse();
    expect(carrito.length).toBe(1);
  });

  it('elige el mejor precio entre Tarifa Especial de Cliente y Promoción de precio fijo / mayoreo', () => {
    // Tarifa cliente = $150 vs Promo precio fijo = $160 -> gana Tarifa cliente ($150)
    hydrate(
      basePayload(
        [{ id: 6, idProducto: 10, descripcion: 'Promo $160', tipo: 'fijo', valor: 160 }],
        [{ id: 1, idCliente: 5, alcance: 'producto', idProducto: 10, tipo_ajuste: 'fijo', valor_ajuste: 150 }]
      )
    );

    const carrito: any[] = [{ id: 10, nombre: 'Pollo asado', cantidad: 2, precio: 180, subtotal: 360 }];
    service.aplicarPromocionesACarrito(carrito, 1, 5);
    expect(carrito[0].precio).toBe(150);
    expect(carrito[0].promocion).toBe('Precio especial a cliente');

    // Ahora con una promo fija más barata ($135 vs tarifa cliente $150 -> gana Promo $135)
    hydrate(
      basePayload(
        [{ id: 7, idProducto: 10, descripcion: 'Promo $135', tipo: 'fijo', valor: 135 }],
        [{ id: 1, idCliente: 5, alcance: 'producto', idProducto: 10, tipo_ajuste: 'fijo', valor_ajuste: 150 }]
      )
    );
    service.aplicarPromocionesACarrito(carrito, 1, 5);
    expect(carrito[0].precio).toBe(135);
    expect(carrito[0].promocion).toBe('Promo $135');
  });

  it('respeta prioridad de Precio Especial de Cliente: sucursal específica > global y producto > categoría > todo', () => {
    hydrate(
      basePayload([], [
        { id: 1, idCliente: 5, alcance: 'todo', idSucursal: null, tipo_ajuste: 'descuento_porcentaje', valor_ajuste: 5 },
        { id: 2, idCliente: 5, alcance: 'categoria', idCategoria: 1, idSucursal: null, tipo_ajuste: 'descuento_porcentaje', valor_ajuste: 10 },
        { id: 3, idCliente: 5, alcance: 'producto', idProducto: 10, idSucursal: 1, tipo_ajuste: 'fijo', valor_ajuste: 140 }
      ])
    );

    const carrito: any[] = [
      { id: 10, nombre: 'Pollo asado', cantidad: 1, precio: 180, subtotal: 180 },  // producto sucursal 1 -> 140
      { id: 11, nombre: 'Medio pollo', cantidad: 1, precio: 100, subtotal: 100 },  // categoría 1 -> 90
      { id: 30, nombre: 'Refresco', cantidad: 1, precio: 35, subtotal: 35 }        // todo (-5%) -> 33.25
    ];
    service.aplicarPromocionesACarrito(carrito, 1, 5);

    expect(carrito[0].precio).toBe(140);
    expect(carrito[1].precio).toBe(90);
    expect(carrito[2].precio).toBe(33.25);
  });

  it('no sobrescribe el precio cuando una línea tiene precioAutorizado manualmente', () => {
    hydrate(basePayload([
      { id: 8, idProducto: 10, descripcion: '-50% Pollo', tipo: 'porcentaje', valor: 50 }
    ]));

    const carrito: any[] = [
      { id: 10, nombre: 'Pollo asado', cantidad: 2, precio: 120, subtotal: 240, precioAutorizado: true }
    ];
    service.aplicarPromocionesACarrito(carrito, 1, 1);

    expect(carrito[0].precio).toBe(120);
    expect(carrito[0].subtotal).toBe(240);
  });

  it('actualiza stock en RAM y crédito de cliente correctamente tras una venta', () => {
    const payload = basePayload();
    hydrate(payload);

    const productos = [...payload.productos];
    const clientes = [...payload.clientes];

    service.aplicarStockActualizado(
      [{ id: 10, cantidad: 45, stock_disponible: 45 }],
      productos,
      [],
      (p) => p.stock_disponible <= 0
    );
    expect(service.getProducto(10).stock_disponible).toBe(45);
    expect(productos[0].cantidad).toBe(45);

    service.aplicarClienteActualizado(
      { id: 5, limite_credito: 5000, saldo_pendiente: 1500, credito_disponible: 3500 },
      clientes
    );
    expect(service.getCliente(5).credito_disponible).toBe(3500);
    expect(clientes[1].saldo_pendiente).toBe(1500);
  });
});
