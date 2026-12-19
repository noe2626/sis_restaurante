export interface ManualStep {
  title: string;
  detail: string;
}

export interface ManualTip {
  type: 'tip' | 'warning' | 'info';
  text: string;
}

export interface ManualFaq {
  question: string;
  answer: string;
}

export interface ManualSection {
  id: string;
  category: string;
  categoryIcon: string;
  title: string;
  icon: string;
  iconColor: string;
  route?: string;
  routePrefixes?: string[];
  /** Si es null, visible para cualquier usuario autenticado */
  permisoKey: string | null;
  summary: string;
  steps: ManualStep[];
  tips: ManualTip[];
  faqs: ManualFaq[];
  keywords: string[];
  tourId?: string;
}

export interface TourStep {
  selector: string | null;
  title: string;
  description: string;
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'center';
}

export interface TourDefinition {
  id: string;
  title: string;
  route: string;
  permisoKey: string | null;
  steps: TourStep[];
}

export const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'flujo-general',
    category: 'Inicio Rápido',
    categoryIcon: 'bi-rocket-takeoff-fill',
    title: 'Flujo completo de operación diaria',
    icon: 'bi-diagram-3-fill',
    iconColor: '#f97316',
    permisoKey: null,
    summary: 'Resumen de punta a punta sobre cómo opera el restaurante cada día desde la apertura de caja hasta el corte final.',
    steps: [
      {
        title: '1. Inicia sesión y elige sucursal',
        detail: 'Ingresa con tu usuario y contraseña. Si tienes varias sucursales asignadas, selecciona la sucursal en la que trabajarás hoy.'
      },
      {
        title: '2. Abre caja en Punto de Venta',
        detail: 'Al iniciar turno, el cajero abre su caja indicando el fondo inicial de efectivo. Con una caja abierta ya se pueden cobrar ventas y levantar comandas.'
      },
      {
        title: '3. Levanta pedidos en Comandero o directo en POS',
        detail: 'Para mesas y barra usa el Comandero (envía cada ronda automáticamente a Cocina/Barra). Para ventas rápidas de mostrador usa directamente el Punto de Venta.'
      },
      {
        title: '4. Prepara en el Monitor KDS',
        detail: 'El personal de cocina/barra recibe las rondas en tiempo real, pulsa "Preparar" y luego "Marcar Listo" para avisar al mesero.'
      },
      {
        title: '5. Cierra cuentas y cobra en Caja',
        detail: 'Al pedir la cuenta, el mesero cierra la mesa y la envía a Caja. El cajero la recupera desde "Pedidos Pendientes" en POS, cobra (efectivo, tarjeta, transferencia o pago dividido) e imprime el ticket.'
      },
      {
        title: '6. Arqueo y Cierre de Caja',
        detail: 'Al final del turno, pulsa "Cerrar Caja", cuenta los billetes y monedas físicos y confirma el arqueo para registrar el corte del día.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Puedes usar el botón de Ayuda (?) en cualquier pantalla para abrir directamente la guía de esa sección o iniciar un recorrido interactivo.'
      },
      {
        type: 'info',
        text: 'Los menús y guías que ves aquí se filtran automáticamente según tu rol y permisos asignados.'
      }
    ],
    faqs: [
      {
        question: '¿Puedo usar el sistema desde una tablet o celular en el restaurante?',
        answer: 'Sí. Estando conectados a la misma red Wi-Fi del servidor, abre el navegador de la tablet en la dirección IP del servidor (ej. http://192.168.1.X:8000) e inicia sesión normalmente.'
      },
      {
        question: '¿Qué pasa si cambio de sucursal con una caja abierta?',
        answer: 'Tu caja en la sucursal anterior permanece abierta de forma segura para que puedas retomarla al volver.'
      }
    ],
    keywords: ['inicio', 'flujo', 'pasos', 'empezar', 'operacion', 'turno', 'tablet', 'red', 'guia'],
    tourId: 'panel'
  },
  {
    id: 'dashboard',
    category: 'Inicio Rápido',
    categoryIcon: 'bi-rocket-takeoff-fill',
    title: 'Panel Principal (Dashboard)',
    icon: 'bi-grid-1x2-fill',
    iconColor: '#0b1e3d',
    route: '/panel/dashboard',
    routePrefixes: ['/panel/dashboard'],
    permisoKey: 'dashboard',
    summary: 'Vista ejecutiva con los indicadores clave de ventas, ingresos y actividad diaria de la sucursal.',
    steps: [
      {
        title: 'Consulta el resumen del día',
        detail: 'Visualiza de inmediato total vendido, número de ventas, utilidad estimada y comportamiento del día.'
      },
      {
        title: 'Cambia de sucursal desde la barra superior',
        detail: 'Si cuentas con acceso a más de una sucursal, usa el selector de sucursal en la parte superior derecha para consultar sus cifras.'
      },
      {
        title: 'Navega por los módulos desde la barra lateral',
        detail: 'Haz clic en los íconos de la barra lateral azul marino para desplegar sus submenús y saltar a cualquier módulo.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Para análisis por rangos de fechas, productos más vendidos o cortes históricos, entra al módulo de Reportes.'
      }
    ],
    faqs: [],
    keywords: ['dashboard', 'inicio', 'panel', 'resumen', 'graficas', 'ventas del dia'],
    tourId: 'panel'
  },
  {
    id: 'pos',
    category: 'Ventas y Caja',
    categoryIcon: 'bi-cart-fill',
    title: 'Punto de Venta (POS) y Caja',
    icon: 'bi-shop',
    iconColor: '#f97316',
    route: '/ventas',
    routePrefixes: ['/ventas'],
    permisoKey: 'pos',
    summary: 'Pantalla de cobro rápido a pantalla completa para atender ventas de mostrador, pedidos pendientes del comandero y control de efectivo en caja.',
    steps: [
      {
        title: 'Apertura de caja',
        detail: 'Si aún no tienes sesión activa, selecciona tu caja e ingresa el fondo inicial de efectivo para comenzar a operar.'
      },
      {
        title: 'Selecciona cliente y canal de venta',
        detail: 'Por defecto usa Público General y el canal principal (Comedor / Para Llevar). Si eliges un cliente con precios especiales o crédito, se aplican automáticamente.'
      },
      {
        title: 'Agrega productos al carrito',
        detail: 'Usa el buscador por nombre/código o haz clic en las tarjetas de Selección Rápida (productos más vendidos). Ajusta cantidades con los botones - y +.'
      },
      {
        title: 'Recupera cuentas del Comandero',
        detail: 'Pulsa "Pedidos Pendientes" arriba a la derecha para cargar y cobrar cuentas cerradas por meseros o ventas guardadas en espera.'
      },
      {
        title: 'Finaliza venta y cobra',
        detail: 'Pulsa "Finalizar Venta" para elegir Pago Único (Efectivo, Tarjeta, Transferencia), Pago Dividido o Crédito, y genera el ticket automáticamente.'
      },
      {
        title: 'Depósitos, Retiros y Cierre de Caja',
        detail: 'En la barra superior usa Depositar o Retirar para movimientos de efectivo, y Cerrar Caja para hacer el arqueo por denominaciones al finalizar el turno.'
      }
    ],
    tips: [
      {
        type: 'warning',
        text: 'Modificar el precio de un producto en POS o quitar platillos de una comanda ya enviada requiere autorización con usuario y contraseña de Administrador o Supervisor, y queda registrado en auditoría.'
      },
      {
        type: 'tip',
        text: 'Usa el botón "Recargar catálogo" si el administrador agregó productos o cambió precios mientras ya estabas en caja.'
      }
    ],
    faqs: [
      {
        question: '¿Cómo cobro parte en efectivo y parte con tarjeta?',
        answer: 'Al pulsar "Finalizar Venta", cambia la pestaña superior del modal a "Dividir Pago", agrega el monto de cada método de pago hasta cubrir el total y confirma.'
      },
      {
        question: '¿Cómo veo el cambio que debo regresar?',
        answer: 'En método Efectivo puedes escribir el monto recibido o tocar los botones rápidos de billetes ($50, $100, $200, $500, $1,000); el cambio se calcula al instante.'
      }
    ],
    keywords: ['pos', 'punto de venta', 'caja', 'cobrar', 'arqueo', 'deposito', 'retiro', 'ticket', 'pago dividido', 'efectivo', 'tarjeta', 'precio'],
    tourId: 'pos'
  },
  {
    id: 'ventas',
    category: 'Ventas y Caja',
    categoryIcon: 'bi-cart-fill',
    title: 'Historial de Ventas',
    icon: 'bi-list-stars',
    iconColor: '#16a34a',
    route: '/panel/ventas',
    routePrefixes: ['/panel/ventas'],
    permisoKey: 'ventas',
    summary: 'Consulta todas las ventas registradas, reimprime tickets, revisa pagos/abonos o cancela ventas cuando sea necesario.',
    steps: [
      {
        title: 'Filtra y busca ventas',
        detail: 'Localiza cualquier venta por folio, cliente, estatus o fecha desde la tabla principal.'
      },
      {
        title: 'Ver detalle y reimprimir ticket',
        detail: 'Usa el botón de detalle (ojo) para revisar productos, pagos y reimprimir el ticket o comanda. En órdenes pendientes también tienes acceso directo para imprimir la Precuenta.'
      },
      {
        title: 'Cancelar ventas',
        detail: 'Usa la acción de cancelación para anular una venta errónea; el sistema revertirá el inventario y, si fue cobrada en efectivo, descontará el monto de caja. Si la venta tiene CFDI vigente, cancela primero la factura en el módulo de Facturación.'
      }
    ],
    tips: [
      {
        type: 'info',
        text: 'Las ventas a crédito muestran su saldo pendiente y permiten registrar abonos parciales hasta liquidarlas.'
      }
    ],
    faqs: [],
    keywords: ['historial', 'ventas', 'folio', 'reimprimir', 'cancelar venta', 'credito', 'abonos']
  },
  {
    id: 'clientes',
    category: 'Ventas y Caja',
    categoryIcon: 'bi-cart-fill',
    title: 'Clientes y Crédito',
    icon: 'bi-people-fill',
    iconColor: '#0284c7',
    route: '/panel/clientes',
    routePrefixes: ['/panel/clientes'],
    permisoKey: 'clientes',
    summary: 'Registra clientes frecuentes, administra límites de crédito, adeudos, abonos y sus datos fiscales CFDI 4.0.',
    steps: [
      {
        title: 'Registra un nuevo cliente',
        detail: 'Haz clic en Nuevo Cliente e ingresa nombre, teléfono, correo y, si aplica, su límite de crédito autorizado.'
      },
      {
        title: 'Captura Datos Fiscales CFDI 4.0 (opcional)',
        detail: 'Puedes guardar RFC, Razón Social, Código Postal fiscal, Régimen Fiscal y Uso de CFDI para que al facturar sus ventas se precarguen automáticamente.'
      },
      {
        title: 'Asocia precios especiales',
        detail: 'Puedes combinar el cliente con el módulo de "Precios Especiales" para que en POS siempre se le respete su tarifa preferencial.'
      }
    ],
    tips: [
      {
        type: 'warning',
        text: 'El cliente "Público General" es el predeterminado del sistema para ventas rápidas y no debe eliminarse.'
      }
    ],
    faqs: [],
    keywords: ['clientes', 'credito', 'adeudo', 'limite', 'publico general', 'rfc', 'datos fiscales', 'cfdi']
  },
  {
    id: 'facturacion',
    category: 'Ventas y Caja',
    categoryIcon: 'bi-cart-fill',
    title: 'Facturación Electrónica CFDI 4.0',
    icon: 'bi-file-earmark-text-fill',
    iconColor: '#16a34a',
    route: '/panel/facturacion',
    routePrefixes: ['/panel/facturacion'],
    permisoKey: 'facturacion',
    summary: 'Emite CFDIs 4.0 individuales y Facturas Globales ante el SAT con tu cuenta de Facturama (API Web), descarga PDF/XML, envía por correo y cancela comprobantes.',
    steps: [
      {
        title: '1. Configura tu cuenta de Facturama y el manejo de IVA',
        detail: 'En Configuración del Sistema → pestaña "Facturación CFDI", elige Sandbox o Producción, captura usuario, contraseña y C.P. de expedición, prueba la conexión y activa el módulo. Además, en Sucursales define si la sucursal maneja IVA y si lo desglosa en POS o solo al emitir CFDI; en Productos → Precios puedes marcar por artículo/sucursal si aplica IVA, si ya está incluido o se suma, y su porcentaje (con aplicación masiva en 1 clic).'
      },
      {
        title: '2. Factura ventas individuales',
        detail: 'Desde "Historial de Ventas" o justo al finalizar el cobro en POS, pulsa "Facturar". Verifica o captura RFC, Razón Social (sin régimen societario), C.P., Régimen Fiscal y Uso de CFDI del cliente y haz clic en "Timbrar CFDI 4.0".'
      },
      {
        title: '3. Emite Facturas Globales (Público en General)',
        detail: 'Dentro del módulo Facturación pulsa "Nueva Factura Global", elige sucursal y rango de fechas, busca las ventas completadas pendientes de facturar, selecciona periodicidad/mes/año y forma de pago predominante y timbra.'
      },
      {
        title: '4. Descarga PDF/XML, envía correo o cancela ante el SAT',
        detail: 'En el historial de Facturación puedes copiar el UUID, descargar PDF y XML, reenviar el comprobante al correo del cliente o cancelar con el motivo SAT (01 a 04, incluyendo UUID sustituto si es motivo 01).'
      }
    ],
    tips: [
      {
        type: 'info',
        text: 'El menú Facturación y los botones de facturar en Ventas y POS permanecen ocultos hasta que habilites tu cuenta de Facturama en Configuración del Sistema.'
      },
      {
        type: 'tip',
        text: 'En Productos puedes ajustar la Clave SAT (por defecto 90101501 - Servicios de restaurantes), Clave Unidad SAT y Objeto de Impuesto si algún artículo requiere una clave específica.'
      },
      {
        type: 'warning',
        text: 'Antes de timbrar, asegúrate de haber subido tus Sellos Digitales (CSD) y dado de alta tu Lugar de Expedición (mismo Código Postal) dentro de tu portal de Facturama.'
      }
    ],
    faqs: [
      {
        question: '¿Por qué me aparece el error "ExpeditionPlace debe existir en tu Perfil Fiscal"?',
        answer: 'Significa que el Código Postal de expedición capturado en POSComandex no coincide con ningún Lugar de Expedición registrado en tu cuenta de Facturama. Regístralo en Facturama → Perfil Fiscal → Lugares de Expedición o captura el mismo C.P. en POSComandex.'
      },
      {
        question: '¿Cómo funciona el IVA en POS y al emitir CFDI?',
        answer: 'Se controla en dos niveles: en Sucursales activas "Maneja IVA" y decides si se desglosa en POS o solo al facturar CFDI. En Productos → Precios indicas por producto/sucursal si aplica IVA, si el precio ya lo incluye o se suma aparte, y su tasa (16%, 8%, 0%, etc.). Cuando la sucursal usa IVA solo al facturar, el CFDI siempre desglosa el IVA hacia adentro del monto cobrado para que coincida exactamente con el ticket.'
      },
      {
        question: '¿Quién puede acceder al módulo de Facturación?',
        answer: 'Al módulo completo (listado, Factura Global y cancelaciones) acceden Administrador, Contador y usuarios Personalizados con permiso "Facturación". Además, Cajeros y Supervisores pueden timbrar y descargar facturas individuales directamente desde POS y Ventas.'
      },
      {
        question: '¿Si cancelo un CFDI puedo volver a facturar esa venta?',
        answer: 'Sí. Al cancelarse el comprobante ante el SAT desde el módulo de Facturación, las ventas asociadas se liberan automáticamente para poder refacturarlas.'
      }
    ],
    keywords: ['facturacion', 'factura', 'cfdi', 'sat', 'facturama', 'timbrar', 'xml', 'pdf', 'global', 'uuid', 'cancelar cfdi', 'rfc', 'contador', 'csd'],
    tourId: 'facturacion'
  },
  {
    id: 'comandero',
    category: 'Comandas y Servicio',
    categoryIcon: 'bi-receipt-cutoff',
    title: 'Comandero / Mesas',
    icon: 'bi-journal-check',
    iconColor: '#2563eb',
    route: '/panel/comandero',
    routePrefixes: ['/panel/comandero'],
    permisoKey: 'comandero',
    summary: 'Tablero táctil a pantalla completa para meseros: abre mesas o cuentas libres, envía rondas a cocina/barra, divide o transfiere cuentas y envía a caja.',
    steps: [
      {
        title: 'Abrir una mesa o cuenta libre',
        detail: 'Toca cualquier mesa en verde ("Libre") para abrirla, o pulsa "+ Nueva Cuenta Libre" para barra/clientes sin mesa asignada.'
      },
      {
        title: 'Capturar la ronda y enviar a preparación',
        detail: 'Selecciona productos del buscador o Selección Rápida, agrega notas de cocina tocando el ícono de lápiz si hace falta (ej. "Sin cebolla") y pulsa "Enviar Comanda a Preparación".'
      },
      {
        title: 'Agregar rondas adicionales',
        detail: 'Toca la mesa ocupada para ver sus consumos y pulsa "+ Nueva ronda" cada vez que el comensal pida más platillos o bebidas.'
      },
      {
        title: 'Dividir, transferir o imprimir precuenta',
        detail: 'Dentro del detalle de la cuenta tienes los 4 botones de acción rápida: Precuenta (ticket informativo), Dividir (separar platillos a otra cuenta), Transferir (mover a otra mesa) y Cancelar cuenta.'
      },
      {
        title: 'Cerrar cuenta y enviar a caja',
        detail: 'Cuando los comensales vayan a pagar, pulsa el botón verde "Cerrar cuenta y enviar a caja". La orden aparecerá lista para cobro en "Pedidos Pendientes" del Punto de Venta.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Puedes abrir varias cuentas independientes en una misma mesa usando el botón "+ Otra cuenta en esta mesa" dentro del detalle.'
      },
      {
        type: 'info',
        text: 'El indicador "En línea" actualiza automáticamente el estado de las rondas (Pendiente, En preparación, Lista) sin que tengas que recargar la página.'
      }
    ],
    faqs: [
      {
        question: '¿Por qué me aparece aviso de que no hay caja abierta?',
        answer: 'Para evitar ventas huérfanas sin corte, primero debe haber al menos una caja abierta en el Punto de Venta de la sucursal.'
      },
      {
        question: '¿Cómo separo una mesa en varias cuentas para pagar por separado?',
        answer: 'Abre el detalle de la mesa, pulsa "Dividir", selecciona qué productos y cantidades se van a la nueva cuenta y confirma.'
      }
    ],
    keywords: ['comandero', 'mesas', 'mesero', 'ronda', 'dividir cuenta', 'transferir', 'precuenta', 'barra', 'comanda'],
    tourId: 'comandero'
  },
  {
    id: 'preparacion',
    category: 'Comandas y Servicio',
    categoryIcon: 'bi-receipt-cutoff',
    title: 'Monitor de Preparación (KDS)',
    icon: 'bi-fire',
    iconColor: '#dc2626',
    route: '/panel/preparacion',
    routePrefixes: ['/panel/preparacion', '/panel/cocina'],
    permisoKey: 'preparacion',
    summary: 'Pantalla en vivo para Cocina, Barra o Cafetería que ordena las rondas entrantes por antigüedad y avisa al mesero cuando están listas.',
    steps: [
      {
        title: 'Revisa las columnas Pendientes y En Preparación',
        detail: 'Las rondas nuevas llegan automáticamente a "Pendientes" ordenadas de la más antigua a la más reciente, mostrando minutos transcurridos y notas especiales.'
      },
      {
        title: 'Inicia la preparación',
        detail: 'Pulsa "Preparar" para mover la tarjeta a la columna "En Preparación" e indicar que ya está en fuego/armado.'
      },
      {
        title: 'Marca como listo',
        detail: 'Cuando el pedido salga de cocina/barra, pulsa "Marcar Listo". El Comandero del mesero recibirá el aviso para recoger y entregar.'
      },
      {
        title: 'Consulta el historial de Listas Hoy',
        detail: 'Usa el selector superior "Listas Hoy" o haz clic en la tarjeta verde "Listas por entregar" para revisar órdenes ya despachadas.'
      }
    ],
    tips: [
      {
        type: 'info',
        text: 'Los usuarios con rol Preparación ven únicamente la estación que tienen asignada (ej. solo Cocina o solo Barra).'
      },
      {
        type: 'tip',
        text: 'Los productos con "No requiere preparación" no saturan este monitor: salen como entrega directa.'
      }
    ],
    faqs: [],
    keywords: ['cocina', 'kds', 'preparacion', 'monitor', 'barra', 'comandas', 'listo', 'pendientes'],
    tourId: 'preparacion'
  },
  {
    id: 'reservaciones',
    category: 'Comandas y Servicio',
    categoryIcon: 'bi-receipt-cutoff',
    title: 'Reservaciones',
    icon: 'bi-calendar2-check',
    iconColor: '#16a34a',
    route: '/panel/reservaciones',
    routePrefixes: ['/panel/reservaciones'],
    permisoKey: 'reservaciones',
    summary: 'Agenda reservaciones de mesas con fecha, hora y número de comensales; avisa automáticamente en el Comandero antes de la llegada.',
    steps: [
      {
        title: 'Agenda una reservación',
        detail: 'Registra nombre del cliente, mesa deseada, fecha, hora, personas y observaciones.'
      },
      {
        title: 'Seguimiento en el Comandero',
        detail: 'El Comandero muestra un aviso con la antelación configurada en Configuración del Sistema y permite abrir la cuenta de la mesa reservada en un clic.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Puedes ajustar con cuántos minutos de anticipación avisa el Comandero desde Configuración del Sistema.'
      }
    ],
    faqs: [],
    keywords: ['reservaciones', 'reservar', 'mesa', 'agenda', 'comensales']
  },
  {
    id: 'productos',
    category: 'Inventario y Catálogo',
    categoryIcon: 'bi-box-seam-fill',
    title: 'Productos, Categorías y Carga Excel',
    icon: 'bi-box-seam',
    iconColor: '#2563eb',
    route: '/panel/productos',
    routePrefixes: ['/panel/productos', '/panel/categorias'],
    permisoKey: 'productos',
    summary: 'Administra platillos e insumos: categorías con color e ícono, alta individual, carga masiva desde Excel, precios, stock, imágenes, recetas y componentes.',
    steps: [
      {
        title: 'Organiza tus Categorías',
        detail: 'Desde Inventario → Categorías (o el botón "Categorías" en Productos) crea grupos como Entradas, Platillos, Bebidas o Postres con color, ícono, orden y visibilidad para el Menú.'
      },
      {
        title: 'Alta individual de producto',
        detail: 'Pulsa "Nuevo Producto", captura nombre, clave, unidad de medida (Pza, Kg, Lts), categoría, si se inventaría/vende/compra, sección de preparación e imagen opcional.'
      },
      {
        title: 'Carga masiva desde Excel (.xlsx / .csv)',
        detail: 'Pulsa "Importar Excel", descarga la plantilla oficial (incluye columna opcional "Categoria"), llénala y súbela para previsualizar. Las categorías nuevas se crean automáticamente y todo se aplica a todas las sucursales.'
      },
      {
        title: 'Configura precios y stock',
        detail: 'En la columna Acciones usa el ícono $ para asignar precio por sucursal y el ícono de cajas para ajustar stock inicial y stock mínimo.'
      },
      {
        title: 'Recetas y componentes',
        detail: 'Asocia ingredientes/insumos a un platillo para que el inventario descuente automáticamente al vender o fabricar.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Las categorías activas con productos vendibles aparecen automáticamente como botones de filtro rápido en el Punto de Venta y el Comandero.'
      },
      {
        type: 'tip',
        text: 'Al importar desde Excel, los productos quedan por defecto en "No requiere preparación" y se crean con stock 0 y precio $0.00 en todas las sucursales.'
      },
      {
        type: 'info',
        text: 'Puedes subir archivos Excel varias veces: el modal te permite elegir entre omitir duplicados o actualizar los existentes.'
      }
    ],
    faqs: [
      {
        question: '¿Cómo hago para que un producto salga con foto en la Selección Rápida del POS?',
        answer: 'Edita el producto y en la sección "Imagen para Selección Rápida" sube una foto desde tu PC (se comprime automáticamente) o pega una URL directa/enlace público de Google Drive.'
      },
      {
        question: '¿Si elimino una categoría se borran sus productos?',
        answer: 'No. Los productos se conservan intactos y pasan automáticamente a "Sin categoría".'
      }
    ],
    keywords: ['productos', 'categorias', 'categoria', 'excel', 'importar', 'plantilla', 'recetas', 'componentes', 'imagen', 'precio', 'codigo', 'unidad'],
    tourId: 'productos'
  },
  {
    id: 'menu-pdf',
    category: 'Inventario y Catálogo',
    categoryIcon: 'bi-box-seam-fill',
    title: 'Creador de Menú (PDF)',
    icon: 'bi-journal-richtext',
    iconColor: '#16a34a',
    route: '/panel/menu',
    routePrefixes: ['/panel/menu'],
    permisoKey: 'productos',
    summary: 'Diseña e imprime o guarda en PDF la carta de tu restaurante sincronizada con tus categorías, fotos, descripciones y precios por sucursal.',
    steps: [
      {
        title: '1. Elige el tipo de diseño',
        detail: 'Selecciona entre Sencillo (solo texto: nombre, descripción y precio), Con Imágenes (incluye automáticamente las fotos de los platillos) o Personalizado (elige distribución de 1 columna, 2 columnas o tarjetas y decide producto por producto si lleva imagen).'
      },
      {
        title: '2. Selecciona los platillos por categoría',
        detail: 'En la pestaña Platillos aparecen únicamente los productos con la bandera "Se vende en POS" habilitada. Marca o desmarca categorías completas o platillos individuales, y usa el ícono de lápiz para editar su descripción corta.'
      },
      {
        title: '3. Personaliza estilo, colores y textos',
        detail: 'Escoge una paleta (Elegante, Moderno, Minimalista o Parrilla), ajusta colores, tamaño de texto, título, subtítulo y pie de página.'
      },
      {
        title: '4. Guarda en PDF o imprime',
        detail: 'Pulsa "Guardar PDF / Imprimir", elige "Guardar como PDF" en el diálogo de impresión y activa gráficos de fondo para conservar colores y encabezado.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'El diseño y la selección de platillos se guardan automáticamente por sucursal para que, cuando actualices precios, solo entres y exportes tu PDF al instante.'
      },
      {
        type: 'info',
        text: 'En el modo Personalizado, el botón de imagen junto a cada platillo te permite destacar con foto solo tus especialidades y dejar el resto en texto limpio.'
      }
    ],
    faqs: [
      {
        question: '¿Por qué un producto no aparece en la lista del Creador de Menú?',
        answer: 'El menú solo muestra productos con la opción "Se vende en Punto de Venta" activada, para evitar que se mezclen insumos o materia prima.'
      }
    ],
    keywords: ['menu', 'carta', 'pdf', 'imprimir', 'sencillo', 'imagenes', 'personalizado', 'diseno', 'platillos', 'precios']
  },
  {
    id: 'inventarios',
    category: 'Inventario y Catálogo',
    categoryIcon: 'bi-box-seam-fill',
    title: 'Inventarios, Mermas y Fabricación',
    icon: 'bi-journal-text',
    iconColor: '#0284c7',
    route: '/panel/inventarios',
    routePrefixes: ['/panel/inventarios', '/panel/mermas', '/panel/fabricaciones'],
    permisoKey: 'inventarios',
    summary: 'Controla existencias en tiempo real por sucursal, registra mermas justificadas y transforma materia prima en productos fabricados.',
    steps: [
      {
        title: 'Consulta y ajusta existencias',
        detail: 'En Inventarios revisa el stock actual, alertas de stock mínimo y realiza ajustes de inventario con motivo registrado.'
      },
      {
        title: 'Registra Mermas',
        detail: 'En Inventario → Mermas descuenta productos caducados, dañados o desperdiciados para mantener el inventario exacto y auditable.'
      },
      {
        title: 'Registra Fabricaciones',
        detail: 'En Inventario → Fabricación produce lotes de productos con receta (ej. salsas, masas, preparados): descuenta insumos y suma el producto terminado.'
      }
    ],
    tips: [
      {
        type: 'info',
        text: 'El bloqueo de stock (estricto o flexible) se configura por sucursal en Config. → Sucursales.'
      }
    ],
    faqs: [],
    keywords: ['inventario', 'stock', 'existencias', 'mermas', 'fabricacion', 'produccion', 'ajustes']
  },
  {
    id: 'compras',
    category: 'Compras y Egresos',
    categoryIcon: 'bi-bag-fill',
    title: 'Compras, Gastos Operativos y Proveedores',
    icon: 'bi-bag-check',
    iconColor: '#2563eb',
    route: '/panel/compras',
    routePrefixes: ['/panel/compras', '/panel/gastos', '/panel/proveedores'],
    permisoKey: 'compras',
    summary: 'Registra compras de insumos, abonos a proveedores y gastos operativos fijos o diarios (renta, luz, gas, nómina, limpieza) para calcular tu Utilidad Neta Real.',
    steps: [
      {
        title: 'Da de alta tus proveedores',
        detail: 'En Compras → Proveedores guarda nombre, teléfono, correo y RFC de tus proveedores.'
      },
      {
        title: 'Registra una compra de insumos',
        detail: 'En Compras → Historial de Compras agrega los productos marcados como "Se compra", sus costos y cantidades; el inventario se incrementa al guardar.'
      },
      {
        title: 'Registra Gastos Operativos',
        detail: 'En Compras → Gastos Operativos captura egresos no inventariables (renta, luz, agua, gas, nómina, mantenimiento, limpieza) por categoría, sucursal y método de pago; marca los gastos fijos mensuales y crea categorías adicionales si lo necesitas.'
      },
      {
        title: 'Gestiona abonos',
        detail: 'Para compras a crédito registra abonos parciales hasta liquidar el saldo pendiente.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Todos los gastos operativos activos se descuentan automáticamente junto con las compras de insumos en el Reporte General para mostrar tu Utilidad Neta Real.'
      },
      {
        type: 'info',
        text: 'Tanto Administradores y Supervisores como el rol Contador tienen acceso a Gastos Operativos (restringido a sus sucursales asignadas).'
      }
    ],
    faqs: [],
    keywords: ['compras', 'gastos', 'egresos', 'renta', 'luz', 'gas', 'nomina', 'utilidad neta', 'proveedores', 'insumos', 'abonos', 'costos', 'contador']
  },
  {
    id: 'reportes',
    category: 'Reportes y Análisis',
    categoryIcon: 'bi-bar-chart-fill',
    title: 'Reportes y Estadísticas',
    icon: 'bi-bar-chart-fill',
    iconColor: '#7c3aed',
    route: '/panel/reportes',
    routePrefixes: ['/panel/reportes'],
    permisoKey: 'reportes',
    summary: 'Genera reportes detallados de ventas, cajas, compras, inventarios, históricos y comandas filtrables por fecha y sucursal, listos para imprimir.',
    steps: [
      {
        title: 'Selecciona el tipo de reporte y filtros',
        detail: 'Elige reporte general, cajas, ventas detalladas, análisis de ventas, compras, inventario, histórico o comandas, y ajusta el rango de fechas y sucursal.'
      },
      {
        title: 'Imprime o guarda en PDF',
        detail: 'Usa el botón de impresión para generar una vista limpia en papel o guardar como PDF desde el diálogo del sistema.'
      }
    ],
    tips: [
      {
        type: 'info',
        text: 'Los administradores pueden consultar "Todas las Sucursales"; supervisores y usuarios personalizados solo ven sus sucursales asignadas.'
      }
    ],
    faqs: [],
    keywords: ['reportes', 'estadisticas', 'corte', 'imprimir', 'pdf', 'utilidad', 'ventas', 'inventario']
  },
  {
    id: 'admin-operacion',
    category: 'Administración',
    categoryIcon: 'bi-sliders2',
    title: 'Promociones, Precios, Mesas y Sesiones',
    icon: 'bi-sliders2',
    iconColor: '#d97706',
    route: '/panel/mesas',
    routePrefixes: ['/panel/promociones', '/panel/precios-cliente', '/panel/sesiones-caja', '/panel/mesas', '/panel/secciones-preparacion'],
    permisoKey: 'mesas',
    summary: 'Configura reglas comerciales y operativas de tu restaurante: promociones, tarifas por cliente, mesas, estaciones de preparación y cajas abiertas.',
    steps: [
      {
        title: 'Promociones y Precios Especiales',
        detail: 'Crea descuentos fijos, porcentajes o 2x1 por vigencia, y asigna tarifas especiales para clientes frecuentes o mayoristas.'
      },
      {
        title: 'Mesas y Secciones de Preparación',
        detail: 'Da de alta las mesas de cada sucursal y las estaciones de preparación adicionales a Cocina (ej. Barra, Cafetería, Parrilla).'
      },
      {
        title: 'Sesiones de Caja',
        detail: 'Supervisa qué cajas están abiertas actualmente y realiza cierres forzados en caso de que un cajero olvidara cerrar turno.'
      }
    ],
    tips: [
      {
        type: 'warning',
        text: 'La sección "Cocina" es la estación base protegida del sistema y no se puede eliminar.'
      }
    ],
    faqs: [],
    keywords: ['promociones', 'precios especiales', 'mesas', 'secciones', 'cocina', 'barra', 'sesiones de caja', 'forzar cierre']
  },
  {
    id: 'asistencia',
    category: 'Administración',
    categoryIcon: 'bi-sliders2',
    title: 'Control de Asistencia y Turnos',
    icon: 'bi-clock-fill',
    iconColor: '#0284c7',
    route: '/panel/asistencia',
    routePrefixes: ['/panel/asistencia'],
    permisoKey: 'asistencia',
    summary: 'Registra entradas, descansos y salidas únicamente desde computadoras físicamente autorizadas en el restaurante (con PIN por empleado) y genera resúmenes semanales/quincenales para nómina.',
    steps: [
      {
        title: '1. Autoriza la PC del restaurante (una sola vez)',
        detail: 'Entra a Admin → Control de Asistencia desde la computadora de Caja o Recepción y pulsa "Autorizar este equipo como Checador". Así evitas que empleados chequen desde su casa en versión web.'
      },
      {
        title: '2. Checador de Personal con PIN (incluso desde el Login)',
        detail: 'Solo en los equipos autorizados aparecerá el botón "Checador de Personal" en la pantalla de Login y en la barra superior (POS, Comandero y Preparación). Cada empleado selecciona su nombre, ingresa su PIN (4–6 dígitos) o contraseña y marca Entrada, Descanso, Regreso o Salida.'
      },
      {
        title: '3. Revocación instantánea de equipos',
        detail: 'Si cambias de computadora o ya no quieres que un equipo funcione como checador, revócalo en 1 clic desde la lista de Terminales activas.'
      },
      {
        title: '4. Historial, correcciones y Resumen para Nómina',
        detail: 'En Historial revisa o corrige turnos olvidados (con auditoría de quién editó). En Resumen Nómina filtra por semana, quincena o mes para ver horas netas trabajadas y estimado por hora listo para imprimir o guardar en PDF.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Configura opcionalmente un PIN de 4 a 6 dígitos y una tarifa por hora en Config. → Usuarios para agilizar las checadas y calcular estimados de pago.'
      },
      {
        type: 'info',
        text: 'El rol Contador también tiene acceso a Control de Asistencia y Resumen de Nómina de sus sucursales.'
      }
    ],
    faqs: [
      {
        question: '¿Qué pasa si un empleado olvida marcar su salida?',
        answer: 'Un Administrador o Supervisor puede entrar a Historial, tocar el botón de editar en el turno abierto y capturar la hora real de salida con el motivo del ajuste.'
      }
    ],
    keywords: ['asistencia', 'turnos', 'horas', 'checador', 'entrada', 'salida', 'descanso', 'pin', 'nomina', 'personal', 'login']
  },
  {
    id: 'usuarios',
    category: 'Configuración',
    categoryIcon: 'bi-gear-fill',
    title: 'Usuarios, Roles y Permisos Personalizados',
    icon: 'bi-person-gear',
    iconColor: '#475569',
    route: '/panel/usuarios',
    routePrefixes: ['/panel/usuarios'],
    permisoKey: 'usuarios',
    summary: 'Crea cuentas para tu equipo asignando roles fijos o el rol Personalizado con selección exacta de pantallas y sucursales.',
    steps: [
      {
        title: 'Roles estándar disponibles',
        detail: 'Administrador (acceso total), Supervisor (gestión operativa de sus sucursales), Cajero (POS, clientes y comandas), Preparación (solo su estación KDS), Mesero (solo Comandero) y Contador (Facturación, Ventas, Compras, Clientes, Proveedores y Reportes de sus sucursales).'
      },
      {
        title: 'Rol Personalizado (a la medida)',
        detail: 'Al elegir "Personalizado", selecciona exactamente qué pantallas y menús puede ver ese usuario. Puedes usar los atajos "Base Cajero", "Base Supervisor" o "Base Contador" como punto de partida.'
      },
      {
        title: 'Asigna sucursales y estatus',
        detail: 'Marca a qué sucursales tiene acceso cada usuario y da de baja/reactiva empleados sin perder su historial de ventas.'
      }
    ],
    tips: [
      {
        type: 'info',
        text: 'Si modificas los permisos de un usuario que ya tenía sesión abierta, sus nuevos accesos se aplicarán en cuanto cierre sesión y vuelva a entrar.'
      }
    ],
    faqs: [],
    keywords: ['usuarios', 'roles', 'permisos', 'personalizado', 'mesero', 'cajero', 'cocina', 'supervisor', 'contador', 'contabilidad', 'contrasena']
  },
  {
    id: 'configuracion',
    category: 'Configuración',
    categoryIcon: 'bi-gear-fill',
    title: 'Configuración del Sistema y Respaldos BD',
    icon: 'bi-gear-wide-connected',
    iconColor: '#0b1e3d',
    route: '/panel/configuracion',
    routePrefixes: ['/panel/configuracion', '/panel/sucursales', '/panel/cajas', '/panel/canales-venta'],
    permisoKey: 'configuracion',
    summary: 'Personaliza el nombre del negocio, logotipo y formato de tickets, y administra respaldos completos (.zip / .sql) de tu base de datos.',
    steps: [
      {
        title: 'Pestaña General y Marca',
        detail: 'Configura nombre comercial, RFC, logotipo (archivo o URL), ancho del ticket térmico (58mm/80mm), pie de ticket, tiempo de aviso de reservaciones e intervalo de actualización.'
      },
      {
        title: 'Pestaña Facturación CFDI (Facturama)',
        detail: 'Configura tus credenciales de Facturama API Web (Sandbox o Producción), Código Postal de expedición y serie, prueba la conexión y activa/desactiva el módulo de Facturación.'
      },
      {
        title: 'Pestaña Respaldos y BD — Exportar',
        detail: 'Descarga un Respaldo Completo (.zip con base de datos + imágenes/logos) o Solo Base de Datos (.sql) para guardarlo en USB o en la nube.'
      },
      {
        title: 'Pestaña Respaldos y BD — Importar / Restaurar',
        detail: 'Sube un respaldo .zip o .sql y confirma con tu contraseña. El sistema valida el archivo, guarda un respaldo preventivo automático antes de sobrescribir y aplica rollback si algo falla.'
      },
      {
        title: 'Pestaña Acerca de y Licencia',
        detail: 'Consulta versión, modo de operación, espacio usado por la base de datos/archivos y vigencia de tu licencia, o aplica una nueva clave de activación.'
      }
    ],
    tips: [
      {
        type: 'tip',
        text: 'Recomendamos descargar un Respaldo Completo (.zip) al menos una vez por semana y guardarlo fuera de la PC del restaurante.'
      },
      {
        type: 'info',
        text: 'En Config. también administras Sucursales (IVA, ticket, bloqueo de stock), Cajas y Canales de Venta (comisiones y envíos).'
      }
    ],
    faqs: [
      {
        question: '¿Si subo un respaldo equivocado o dañado pierdo mis datos actuales?',
        answer: 'No. Primero se valida que el archivo pertenezca a POSComandex, luego se crea un respaldo preventivo automático en el servidor y, si falla la restauración, el sistema revierte automáticamente al estado anterior.'
      }
    ],
    keywords: ['configuracion', 'logo', 'ticket', 'facturacion', 'facturama', 'cfdi', 'licencia', 'acerca de', 'respaldo', 'backup', 'exportar', 'importar', 'restaurar', 'zip', 'sql', 'base de datos', 'sucursales', 'cajas', 'canales'],
    tourId: 'configuracion'
  }
];

export const TOURS_GUIADOS: Record<string, TourDefinition> = {
  panel: {
    id: 'panel',
    title: 'Recorrido del Panel Principal',
    route: '/panel/dashboard',
    permisoKey: 'dashboard',
    steps: [
      {
        selector: '.pcx-sidebar',
        title: 'Menú lateral de módulos',
        description: 'Aquí están todos los módulos habilitados para tu usuario. Haz clic en cualquier ícono para entrar o desplegar sus submenús.',
        placement: 'right'
      },
      {
        selector: '.pcx-topbar-right',
        title: 'Sucursal, Ayuda y Cuenta',
        description: 'Cambia de sucursal (si tienes varias asignadas), abre este manual contextual con el botón "?" o cierra sesión de forma segura.',
        placement: 'bottom'
      },
      {
        selector: '.pcx-main-stage',
        title: 'Área de trabajo principal',
        description: 'Aquí se cargan tus reportes, catálogos y estadísticas. Solo esta área hace scroll para mantener siempre visible la navegación.',
        placement: 'center'
      }
    ]
  },
  pos: {
    id: 'pos',
    title: 'Recorrido del Punto de Venta (POS)',
    route: '/ventas',
    permisoKey: 'pos',
    steps: [
      {
        selector: 'app-nav-caja nav',
        title: 'Barra de control de Caja',
        description: 'Desde aquí regresas al panel, realizas Depósitos o Retiros de efectivo y ejecutas el Cierre / Arqueo de Caja al terminar turno.',
        placement: 'bottom'
      },
      {
        selector: '.pos-btn-pending',
        title: 'Pedidos Pendientes del Comandero',
        description: 'Cuando un mesero cierra una mesa y la envía a caja, aparece aquí lista para seleccionarla y cobrarla en segundos.',
        placement: 'bottom'
      },
      {
        selector: '.pos-quick-grid-wrap',
        title: 'Selección Rápida de Productos',
        description: 'Toca cualquiera de los productos más vendidos para agregarlos al carrito al instante, o usa el buscador de arriba por nombre o código.',
        placement: 'right'
      },
      {
        selector: '.pos-cart-card',
        title: 'Carrito y Cobro Final',
        description: 'Revisa cantidades, edita precios (con autorización si se requiere) y pulsa Finalizar Venta para cobrar con pago único o dividido.',
        placement: 'left'
      }
    ]
  },
  comandero: {
    id: 'comandero',
    title: 'Recorrido del Comandero / Mesas',
    route: '/panel/comandero',
    permisoKey: 'comandero',
    steps: [
      {
        selector: '.cmd-kpi-grid',
        title: 'Resumen del servicio en vivo',
        description: 'Visualiza de un vistazo cuántas mesas están ocupadas, cuentas abiertas y cuántas comandas ya están listas en cocina para entregar.',
        placement: 'bottom'
      },
      {
        selector: '.btn-pcx-orange',
        title: 'Nueva Cuenta Libre',
        description: 'Usa este botón para clientes en barra, para llevar o cualquier cuenta que no ocupe una mesa fija.',
        placement: 'bottom'
      },
      {
        selector: '.cmd-cards-grid',
        title: 'Tarjetas de Mesas',
        description: 'Toca una mesa verde (Libre) para abrir cuenta y enviar la Ronda #1, o toca una mesa naranja (Ocupada) para ver consumos, agregar rondas, dividir, transferir o enviar a caja.',
        placement: 'top'
      }
    ]
  },
  preparacion: {
    id: 'preparacion',
    title: 'Recorrido del Monitor de Preparación',
    route: '/panel/preparacion',
    permisoKey: 'preparacion',
    steps: [
      {
        selector: '.kds-kpi-grid',
        title: 'Indicadores interactivos',
        description: 'Muestran cuántas rondas están Pendientes, En preparación y Listas. Puedes tocar las tarjetas para alternar entre activas y listas.',
        placement: 'bottom'
      },
      {
        selector: '.kds-view-switcher',
        title: 'Activas vs Listas Hoy',
        description: 'Alterna entre las comandas por preparar y el historial de órdenes ya despachadas durante el día.',
        placement: 'bottom'
      },
      {
        selector: '.kds-kanban-grid',
        title: 'Tablero de Preparación en vivo',
        description: 'Las rondas nuevas llegan a la izquierda (Pendientes). Pulsa "Preparar" al empezar y "Marcar Listo" al terminar para notificar al mesero.',
        placement: 'top'
      }
    ]
  },
  productos: {
    id: 'productos',
    title: 'Recorrido de Productos y Carga Excel',
    route: '/panel/productos',
    permisoKey: 'productos',
    steps: [
      {
        selector: '.search-container',
        title: 'Buscador rápido de catálogo',
        description: 'Filtra productos al instante por nombre o código/clave.',
        placement: 'bottom'
      },
      {
        selector: 'button[data-bs-target="#importarProductosModal"]',
        title: 'Importación Masiva desde Excel',
        description: 'Descarga la plantilla .xlsx, llena tus productos y cárgalos en bloque para todas las sucursales con vista previa.',
        placement: 'bottom'
      },
      {
        selector: 'button[data-bs-target="#productosModal"]',
        title: 'Alta individual de producto',
        description: 'Registra un producto manualmente con su unidad de medida, sección de preparación e imagen para el POS.',
        placement: 'bottom'
      },
      {
        selector: 'table[mat-table]',
        title: 'Acciones por producto',
        description: 'Desde cada fila puedes editar datos, ajustar stock, configurar precios por sucursal y vincular recetas o componentes.',
        placement: 'top'
      }
    ]
  },
  facturacion: {
    id: 'facturacion',
    title: 'Recorrido de Facturación CFDI 4.0',
    route: '/panel/facturacion',
    permisoKey: 'facturacion',
    steps: [
      {
        selector: '.pcx-page-actions',
        title: 'Actualizar y Nueva Factura Global',
        description: 'Desde aquí refrescas tu listado de comprobantes o abres el asistente para emitir una Factura Global agrupando ventas completadas pendientes.',
        placement: 'bottom'
      },
      {
        selector: '.fact-kpi-card',
        title: 'Indicadores de facturación',
        description: 'Resume al instante cuántos CFDIs están timbrados, el monto total facturado y los comprobantes cancelados en el periodo filtrado.',
        placement: 'bottom'
      },
      {
        selector: '.pcx-card table',
        title: 'Historial de comprobantes CFDI',
        description: 'Copia el UUID con un clic, descarga PDF y XML, envía por correo electrónico al cliente o solicita la cancelación SAT.',
        placement: 'top'
      }
    ]
  },
  configuracion: {
    id: 'configuracion',
    title: 'Recorrido de Configuración y Respaldos',
    route: '/panel/configuracion',
    permisoKey: 'configuracion',
    steps: [
      {
        selector: '.cfg-tabs-pill',
        title: 'General, Facturación, Respaldos y Acerca de',
        description: 'Alterna entre la configuración general, las credenciales de Facturación CFDI (Facturama), los Respaldos de BD (.zip / .sql) y la información de licencia en Acerca de.',
        placement: 'bottom'
      },
      {
        selector: '.ticket-preview',
        title: 'Vista previa en vivo',
        description: 'Cualquier cambio en el nombre del negocio, logotipo, RFC o pie de ticket se refleja aquí antes de guardar.',
        placement: 'left'
      }
    ]
  }
};
