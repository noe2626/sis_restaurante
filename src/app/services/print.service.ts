import { Injectable } from '@angular/core';
import { ConfiguracionSistemaService } from './configuracion-sistema.service';

export interface LocalPrinterConfig {
  deviceName: string;             // '' = Impresora predeterminada de Windows
  abrirCajonAuto: boolean;        // true = enviar pulso ESC/POS al cobrar efectivo / depósito / retiro
  cajonPin: 2 | 5;                // 2 = estándar (mayoría de impresoras), 5 = alternativo
  margenIzquierdoPx: number | null; // null = automático (0 px en 58mm, 8 px en 80mm); 0..40 = ajuste manual por PC
}

export interface LocalPrinterDevice {
  name: string;
  displayName: string;
  isDefault: boolean;
  status?: number;
}

const LOCAL_PRINTER_STORAGE_KEY = 'pcx_printer_config';

export interface TicketItem {
  nombre: string;
  cantidad: number;
  precio: number;
  total: number;
  promocion?: string;
  notas?: string | null;
}

export interface TicketData {
  folio: string;
  fecha: string;
  cliente: string;
  cajero: string;
  canal: string;
  metodo_pago: string;
  subtotal: number;
  descuentos: number;
  extras: number;
  iva: number;
  total: number;
  pago?: number | null;
  cambio?: number | null;
  pagos?: Array<{ metodo_pago: string; monto: number; recibido?: number }>;
  canal_costo_tercero?: number | null;
  canal_cargo_cliente?: number | null;
  descuenta_caja?: boolean | null;
  notas?: string;
  referencia?: string;
  productos: TicketItem[];
}

@Injectable({
  providedIn: 'root'
})
export class PrintService {

  constructor(private configService: ConfiguracionSistemaService) {}

  formatCantidad(cantidad: number): string {
    return parseFloat(Number(cantidad).toFixed(2)).toString();
  }

  private escapeHtml(str: string): string {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private getBrandContext() {
    const cfg = this.configService.getConfigSync();
    const nombreNegocio = cfg.nombre_negocio || 'Mi Restaurante';
    const sucursalNombre = localStorage.getItem('sucursal') || '';
    const sucursalDireccion = localStorage.getItem('direccionSucursal') || '';
    const sucursalTelefono = localStorage.getItem('telefonoSucursal') || '';
    const anchoCaja = Number(localStorage.getItem('anchoTicketCaja') || 0);
    const anchoPx = (anchoCaja >= 140 && anchoCaja <= 320) ? anchoCaja : (cfg.ancho_ticket_px || 170);
    const localPrinter = this.getLocalPrinterConfig();
    const es80mm = anchoPx >= 240;
    const margenIzqPx = localPrinter.margenIzquierdoPx !== null
      ? localPrinter.margenIzquierdoPx
      : (es80mm ? 8 : 0);
    const margenDerPx = es80mm ? 4 : 2;
    const bodyPadding = `2px ${margenDerPx}px 2px ${margenIzqPx}px`;
    const logoMaxWidth = Math.max(80, anchoPx - margenIzqPx - margenDerPx - 2);
    const logoUrl = cfg.ticket_mostrar_logo ? (cfg.logo_url_resuelta || null) : null;
    const rfc = cfg.rfc || '';
    const mensajePie = cfg.ticket_mensaje_pie || '¡Gracias por su preferencia!\nVuelve pronto';
    const mensajePieHtml = this.escapeHtml(mensajePie).replace(/\r?\n/g, '<br/>');
    const mostrarSucursalSeparada = Boolean(
      sucursalNombre && sucursalNombre.trim().toLowerCase() !== nombreNegocio.trim().toLowerCase()
    );

    return {
      nombreNegocio,
      sucursalNombre,
      sucursalDireccion,
      sucursalTelefono,
      anchoPx,
      margenIzqPx,
      bodyPadding,
      logoMaxWidth,
      logoUrl,
      rfc,
      mensajePieHtml,
      mostrarSucursalSeparada
    };
  }

  private obtenerIframe(idSuffix: string = 'default'): { iframe: HTMLIFrameElement; doc: Document } | null {
    const iframeId = `print-ticket-iframe-${idSuffix}`;
    let iframe = document.getElementById(iframeId) as HTMLIFrameElement;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = iframeId;
      iframe.style.position = 'absolute';
      iframe.style.width = '0px';
      iframe.style.height = '0px';
      iframe.style.border = 'none';
      iframe.style.top = '-9999px';
      iframe.style.left = '-9999px';
      document.body.appendChild(iframe);
    }

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      console.error('No se pudo obtener el documento del iframe de impresión.');
      return null;
    }
    return { iframe, doc };
  }

  private imprimirHtml(htmlContent: string, iframeKey: string = 'default'): void {
    const win = window as any;
    if (win.electronAPI && win.electronAPI.printSilent) {
      const cfg = this.getLocalPrinterConfig();
      win.electronAPI.printSilent(htmlContent, { deviceName: cfg.deviceName || '' });
      return;
    }

    const target = this.obtenerIframe(iframeKey);
    if (!target) return;

    target.doc.open();
    target.doc.write(htmlContent);
    target.doc.close();

    setTimeout(() => {
      if (target.iframe.contentWindow) {
        target.iframe.contentWindow.focus();
        target.iframe.contentWindow.print();
      }
    }, 450);
  }

  isElectronDesktop(): boolean {
    if (typeof window === 'undefined') return false;
    const win = window as any;
    return Boolean(win.electronAPI && typeof win.electronAPI.isElectron === 'function' && win.electronAPI.isElectron());
  }

  getLocalPrinterConfig(): LocalPrinterConfig {
    const defaults: LocalPrinterConfig = {
      deviceName: '',
      abrirCajonAuto: false,
      cajonPin: 2,
      margenIzquierdoPx: null
    };
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
      return defaults;
    }
    try {
      const raw = localStorage.getItem(LOCAL_PRINTER_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const rawMargen = parsed?.margenIzquierdoPx;
      const margenValido = rawMargen !== null && rawMargen !== undefined && rawMargen !== '' && !isNaN(Number(rawMargen))
        ? Math.max(0, Math.min(40, Math.round(Number(rawMargen))))
        : null;
      return {
        deviceName: typeof parsed?.deviceName === 'string' ? parsed.deviceName : '',
        abrirCajonAuto: Boolean(parsed?.abrirCajonAuto),
        cajonPin: Number(parsed?.cajonPin) === 5 ? 5 : 2,
        margenIzquierdoPx: margenValido
      };
    } catch {
      return defaults;
    }
  }

  saveLocalPrinterConfig(partial: Partial<LocalPrinterConfig>): LocalPrinterConfig {
    const merged: LocalPrinterConfig = {
      ...this.getLocalPrinterConfig(),
      ...partial
    };
    merged.cajonPin = Number(merged.cajonPin) === 5 ? 5 : 2;
    merged.abrirCajonAuto = Boolean(merged.abrirCajonAuto);
    merged.deviceName = typeof merged.deviceName === 'string' ? merged.deviceName : '';
    const rawMargen: any = merged.margenIzquierdoPx;
    merged.margenIzquierdoPx = rawMargen !== null && rawMargen !== undefined && rawMargen !== '' && !isNaN(Number(rawMargen))
      ? Math.max(0, Math.min(40, Math.round(Number(rawMargen))))
      : null;

    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_PRINTER_STORAGE_KEY, JSON.stringify(merged));
      } catch {}
    }
    return merged;
  }

  async listarImpresorasLocales(): Promise<LocalPrinterDevice[]> {
    if (!this.isElectronDesktop()) return [];
    const win = window as any;
    if (!win.electronAPI?.getPrinters) return [];
    try {
      const list = await win.electronAPI.getPrinters();
      return Array.isArray(list) ? list : [];
    } catch (e) {
      console.error('Error al listar impresoras locales:', e);
      return [];
    }
  }

  async abrirCajonFisico(forzar: boolean = false): Promise<{ ok: boolean; message?: string; printer?: string }> {
    if (!this.isElectronDesktop()) {
      return { ok: false, message: 'La apertura directa de cajón físico solo está disponible en la app de escritorio (Windows).' };
    }
    const cfg = this.getLocalPrinterConfig();
    if (!forzar && !cfg.abrirCajonAuto) {
      return { ok: false, message: 'Apertura automática de cajón deshabilitada.' };
    }
    const win = window as any;
    if (!win.electronAPI?.openCashDrawer) {
      return { ok: false, message: 'Tu versión de escritorio no soporta apertura directa de cajón.' };
    }
    try {
      return await win.electronAPI.openCashDrawer({
        deviceName: cfg.deviceName || '',
        pin: cfg.cajonPin
      });
    } catch (err: any) {
      return { ok: false, message: err?.message || 'Error al enviar pulso de apertura al cajón.' };
    }
  }

  imprimirTicketPrueba(): void {
    const brand = this.getBrandContext();
    const localCfg = this.getLocalPrinterConfig();
    const ahora = new Date().toLocaleString('es-MX');
    const html = `
      <!doctype html>
      <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { margin: 0; }
          * { box-sizing: border-box; }
          body { margin: 0; padding: ${brand.bodyPadding}; font-family: Arial, Helvetica, sans-serif; width: ${brand.anchoPx}px; color: #000; font-size: 11px; }
          .c { text-align: center; }
          .b { font-weight: bold; }
          .hr { border-top: 1px dashed #000; margin: 6px 0; }
        </style>
      </head>
      <body>
        <div class="c b" style="font-size: 13px;">${this.escapeHtml(brand.nombreNegocio)}</div>
        <div class="c">TICKET DE PRUEBA</div>
        <div class="hr"></div>
        <div><strong>Impresora:</strong> ${this.escapeHtml(localCfg.deviceName || 'Predeterminada de Windows')}</div>
        <div><strong>Ancho:</strong> ${brand.anchoPx} px</div>
        <div><strong>Margen izq.:</strong> ${brand.margenIzqPx} px${localCfg.margenIzquierdoPx === null ? ' (Auto)' : ''}</div>
        <div><strong>Cajón físico:</strong> ${localCfg.abrirCajonAuto ? ('Habilitado (Pin ' + localCfg.cajonPin + ')') : 'Deshabilitado'}</div>
        <div><strong>Fecha:</strong> ${this.escapeHtml(ahora)}</div>
        <div class="hr"></div>
        <div class="c">|&lt;-- Borde izquierdo y derecho --&gt;|</div>
        <div class="c">Impresión configurada correctamente.</div>
      </body>
      </html>
    `;
    this.imprimirHtml(html);
  }

  imprimirTicket(ticketData: TicketData): void {
    const brand = this.getBrandContext();

    let itemsHtml = '';
    let sumaItems = 0;
    ticketData.productos.forEach(p => {
      const lineTot = Number(p.total) || 0;
      sumaItems += lineTot;
      itemsHtml += `
        <div style="margin-bottom: 4px; font-size: 10px;">
          <div style="display: flex; justify-content: space-between;">
            <div style="flex: 1; padding-right: 6px; text-transform: uppercase;">
              ${this.formatCantidad(p.cantidad)} x ${this.escapeHtml(p.nombre)}
            </div>
            <div style="text-align: right; white-space: nowrap;">
              $${lineTot.toFixed(2)}
            </div>
          </div>
          ${p.promocion ? `<div style="font-size: 8px; color: #333; padding-left: 8px;">(${this.escapeHtml(p.promocion)})</div>` : ''}
          ${p.notas ? `<div style="font-size: 8px; font-style: italic; color: #222; padding-left: 8px;">* ${this.escapeHtml(p.notas)}</div>` : ''}
        </div>
      `;
    });

    const subtotalNum = Number(ticketData.subtotal || 0);
    const descuentosNum = Number(ticketData.descuentos || 0);
    const extrasNum = Number(ticketData.extras || 0);
    const ivaNum = Number(ticketData.iva || 0);
    const totalNum = Number(ticketData.total || 0);
    const subtotal = subtotalNum.toFixed(2);
    const descuentos = descuentosNum.toFixed(2);
    const extras = extrasNum.toFixed(2);
    const iva = ivaNum.toFixed(2);
    const total = totalNum.toFixed(2);
    const esCredito = (ticketData.metodo_pago || '').toLowerCase() === 'credito';
    const pago = !esCredito && ticketData.pago != null ? Number(ticketData.pago).toFixed(2) : null;
    const cambio = !esCredito && ticketData.cambio != null ? Number(ticketData.cambio).toFixed(2) : null;
    const ivaIncluidoEnLineas = ivaNum > 0 && sumaItems > subtotalNum + 0.05;
    const fechaFormateada = this.formatDate(ticketData.fecha);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Ticket ${this.escapeHtml(ticketData.folio)}</title>
        <style>
          @page { margin: 0; }
          * { box-sizing: border-box; }
          body {
            width: ${brand.anchoPx}px;
            font-family: Arial, Helvetica, sans-serif;
            margin: 0;
            padding: ${brand.bodyPadding};
            color: #000;
            background-color: #fff;
            -webkit-font-smoothing: none;
            -moz-osx-font-smoothing: none;
          }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          .header { margin-bottom: 6px; }
          .header .brand { font-size: 14px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
          .header .sucursal { font-size: 11px; font-weight: bold; margin-top: 2px; }
          .header .direccion { font-size: 9px; margin-top: 2px; }
          .info-section { font-size: 10px; line-height: 1.3; }
          .total-row { display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px; }
          .total-row.grand-total { font-weight: bold; font-size: 12px; }
          .footer { font-size: 9px; margin-top: 12px; line-height: 1.3; }
        </style>
      </head>
      <body>
        <div class="header text-center">
          ${brand.logoUrl ? `
          <div class="logo-container" style="margin-bottom: 4px;">
            <img src="${brand.logoUrl}" alt="${this.escapeHtml(brand.nombreNegocio)}" referrerpolicy="no-referrer" style="max-width: ${brand.logoMaxWidth}px; max-height: 85px; object-fit: contain; display: inline-block;" />
          </div>
          ` : ''}
          <div class="brand">${this.escapeHtml(brand.nombreNegocio)}</div>
          ${brand.rfc ? `<div class="direccion">RFC: ${this.escapeHtml(brand.rfc)}</div>` : ''}
          ${brand.mostrarSucursalSeparada ? `<div class="sucursal">${this.escapeHtml(brand.sucursalNombre)}</div>` : ''}
          ${brand.sucursalDireccion ? `<div class="direccion">${this.escapeHtml(brand.sucursalDireccion)}</div>` : ''}
          ${brand.sucursalTelefono ? `<div class="direccion">Tel: ${this.escapeHtml(brand.sucursalTelefono)}</div>` : ''}
        </div>

        <div class="divider"></div>

        <div class="info-section">
          <div><strong>Folio:</strong> ${this.escapeHtml(ticketData.folio)}</div>
          <div><strong>Fecha:</strong> ${fechaFormateada}</div>
          <div><strong>Cliente:</strong> ${this.escapeHtml(ticketData.cliente)}</div>
          <div><strong>Cajero:</strong> ${this.escapeHtml(ticketData.cajero)}</div>
          <div><strong>Canal:</strong> ${this.escapeHtml(ticketData.canal)}</div>
          <div><strong>Método Pago:</strong> ${(ticketData.pagos && ticketData.pagos.length > 1) ? 'MIXTO' : this.escapeHtml(ticketData.metodo_pago).toUpperCase()}</div>
        </div>

        <div class="divider"></div>

        <div class="items-section">
          <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 10px; margin-bottom: 6px;">
            <div>CANT. DESCRIPCIÓN</div>
            <div>TOTAL</div>
          </div>
          ${itemsHtml}
        </div>

        <div class="divider"></div>

        <div class="totals-section">
          <div class="total-row">
            <div>Subtotal:</div>
            <div>$${subtotal}</div>
          </div>
          ${Number(descuentos) > 0 ? `
          <div class="total-row">
            <div>Descuento:</div>
            <div>-$${descuentos}</div>
          </div>
          ` : ''}
          ${Number(extras) > 0 ? `
          <div class="total-row">
            <div>Cargos/Envío:</div>
            <div>$${extras}</div>
          </div>
          ` : ''}
          ${Number(iva) > 0 ? `
          <div class="total-row">
            <div>IVA:</div>
            <div>$${iva}</div>
          </div>
          ` : ''}
          ${ivaIncluidoEnLineas ? `
          <div style="font-size: 8px; text-align: right; color: #333; margin-bottom: 2px;">
            * IVA incluido en los precios
          </div>
          ` : ''}
          <div class="divider"></div>
          <div class="total-row grand-total">
            <div>TOTAL:</div>
            <div>$${total}</div>
          </div>
          ${(ticketData.pagos && ticketData.pagos.length > 1) ? `
          <div class="divider" style="border-top: 1px dashed #000; margin: 4px 0;"></div>
          <div style="font-size: 10px; font-weight: bold; margin-bottom: 2px;">DESGLOSE DE PAGO:</div>
          ${ticketData.pagos.map(p => `
            <div class="total-row">
              <div style="text-transform: capitalize;">${this.escapeHtml(p.metodo_pago)}:</div>
              <div>$${Number(p.monto).toFixed(2)}</div>
            </div>
            ${p.metodo_pago === 'efectivo' && p.recibido != null && Number(p.recibido) > Number(p.monto) ? `
              <div class="total-row" style="color: #444; font-size: 9px; padding-left: 6px;">
                <div>(Recibido: $${Number(p.recibido).toFixed(2)})</div>
                <div>(Cambio: $${(Number(p.recibido) - Number(p.monto)).toFixed(2)})</div>
              </div>
            ` : ''}
          `).join('')}
          ${cambio != null && Number(cambio) > 0 ? `
          <div class="total-row" style="font-weight: bold; margin-top: 2px;">
            <div>Cambio:</div>
            <div>$${cambio}</div>
          </div>
          ` : ''}
          ` : (pago != null && Number(pago) > 0 ? `
          <div class="divider" style="border-top: none; margin: 4px 0;"></div>
          <div class="total-row">
            <div>Recibido:</div>
            <div>$${pago}</div>
          </div>
          ${cambio != null ? `
          <div class="total-row">
            <div>Cambio:</div>
            <div>$${cambio}</div>
          </div>
          ` : ''}
          ` : '')}
        </div>

        ${ticketData.notas ? `
          <div class="divider"></div>
          <div style="font-size: 10px; margin-top: 4px; padding: 4px; border: 1px dashed #000; font-family: Arial, Helvetica, sans-serif; font-weight: bold; text-transform: uppercase; white-space: pre-line;">
            NOTAS: <br/>${this.escapeHtml(ticketData.notas)}
          </div>
        ` : ''}

        <div class="divider"></div>

        <div class="footer text-center">
          <div>${brand.mensajePieHtml}</div>
        </div>
      </body>
      </html>
    `;

    this.imprimirHtml(htmlContent);
  }

  imprimirTicketCanal(ticketData: TicketData): void {
    const brand = this.getBrandContext();

    let itemsHtml = '';
    ticketData.productos.forEach(p => {
      itemsHtml += `
        <div style="margin-bottom: 4px; font-size: 10px; font-family: Arial, Helvetica, sans-serif;">
          <div style="display: flex; justify-content: space-between;">
            <div style="flex: 1; padding-right: 6px; text-transform: uppercase;">
              ${this.formatCantidad(p.cantidad)} x ${this.escapeHtml(p.nombre)}
            </div>
            <div style="text-align: right; white-space: nowrap;">
              $${Number(p.total).toFixed(2)}
            </div>
          </div>
        </div>
      `;
    });

    const subtotal = Number(ticketData.subtotal || 0).toFixed(2);
    const descuentos = Number(ticketData.descuentos || 0).toFixed(2);
    const extras = Number(ticketData.extras || 0).toFixed(2);
    const iva = Number(ticketData.iva || 0).toFixed(2);
    const total = Number(ticketData.total || 0).toFixed(2);
    const costoTercero = Number(ticketData.canal_costo_tercero || 0).toFixed(2);
    const netoRestaurante = Number((Number(ticketData.total) || 0) - (Number(ticketData.canal_costo_tercero) || 0)).toFixed(2);
    const descuentaCajaText = ticketData.descuenta_caja ? 'SÍ' : 'NO';
    const fechaFormateada = this.formatDate(ticketData.fecha);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Ticket Canal ${this.escapeHtml(ticketData.folio)}</title>
        <style>
          @page { margin: 0; }
          * { box-sizing: border-box; }
          body {
            width: ${brand.anchoPx}px;
            font-family: Arial, Helvetica, sans-serif;
            margin: 0;
            padding: ${brand.bodyPadding};
            color: #000;
            background-color: #fff;
            -webkit-font-smoothing: none;
            -moz-osx-font-smoothing: none;
          }
          .text-center { text-align: center; }
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          .header { margin-bottom: 6px; }
          .header .title { font-size: 13px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #000; padding: 2px; margin-bottom: 4px; }
          .header .sucursal { font-size: 10px; font-weight: bold; }
          .info-section { font-size: 10px; line-height: 1.3; }
          .total-row { display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px; }
          .total-row.highlight { font-weight: bold; font-size: 11px; }
          .total-row.grand-total { font-weight: bold; font-size: 12px; }
          .footer { font-size: 9px; margin-top: 10px; text-transform: uppercase; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header text-center">
          <div class="title">CONTROL DE CANAL</div>
          <div class="sucursal">${this.escapeHtml(brand.nombreNegocio)}</div>
          ${brand.mostrarSucursalSeparada ? `<div style="font-size: 9px;">${this.escapeHtml(brand.sucursalNombre)}</div>` : ''}
        </div>

        <div class="divider"></div>

        <div class="info-section">
          <div><strong>Folio:</strong> ${this.escapeHtml(ticketData.folio)}</div>
          <div><strong>Fecha:</strong> ${fechaFormateada}</div>
          <div><strong>Canal:</strong> ${this.escapeHtml(ticketData.canal).toUpperCase()}</div>
          <div><strong>Cajero:</strong> ${this.escapeHtml(ticketData.cajero)}</div>
          <div><strong>Cliente:</strong> ${this.escapeHtml(ticketData.cliente)}</div>
          <div><strong>Método Pago:</strong> ${this.escapeHtml(ticketData.metodo_pago).toUpperCase()}</div>
        </div>

        <div class="divider"></div>

        <div class="items-section">
          <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 10px; margin-bottom: 6px;">
            <div>CANT. DESCRIPCIÓN</div>
            <div>TOTAL</div>
          </div>
          ${itemsHtml}
        </div>

        <div class="divider"></div>

        <div class="totals-section">
          <div class="total-row"><div>Subtotal Venta:</div><div>$${subtotal}</div></div>
          ${Number(descuentos) > 0 ? `<div class="total-row"><div>Descuento:</div><div>-$${descuentos}</div></div>` : ''}
          ${Number(extras) > 0 ? `<div class="total-row"><div>Envío/Cargo:</div><div>$${extras}</div></div>` : ''}
          ${Number(iva) > 0 ? `<div class="total-row"><div>IVA:</div><div>$${iva}</div></div>` : ''}
          <div class="total-row highlight"><div>TOTAL COBRADO:</div><div>$${total}</div></div>
          <div class="divider"></div>
          <div class="total-row"><div>Comisión Canal:</div><div>-$${costoTercero}</div></div>
          <div class="total-row grand-total"><div>NETO RESTAURANTE:</div><div>$${netoRestaurante}</div></div>
          <div class="divider"></div>
          <div class="total-row"><div>Descuenta Caja:</div><div>${descuentaCajaText}</div></div>
        </div>

        ${ticketData.notas ? `
          <div class="divider"></div>
          <div style="font-size: 10px; margin-top: 4px; padding: 4px; border: 1px dashed #000; font-weight: bold; text-transform: uppercase; white-space: pre-line;">
            NOTAS: <br/>${this.escapeHtml(ticketData.notas)}
          </div>
        ` : ''}

        <div class="divider"></div>

        <div class="footer text-center">* TICKET DE RECONCILIACIÓN *</div>
      </body>
      </html>
    `;

    this.imprimirHtml(htmlContent, 'canal');
  }

  imprimirComanda(ticketData: TicketData): void {
    const brand = this.getBrandContext();

    let itemsHtml = '';
    ticketData.productos.forEach(p => {
      itemsHtml += `
        <div style="margin-bottom: 6px; font-size: 14px; font-weight: bold; font-family: Arial, Helvetica, sans-serif; border-bottom: 1px dotted #ccc; padding-bottom: 4px;">
          <span style="font-size: 18px; padding-right: 8px;">${this.formatCantidad(p.cantidad)}</span> x <span style="text-transform: uppercase;">${this.escapeHtml(p.nombre)}</span>
          ${p.promocion ? `<div style="font-size: 10px; font-weight: normal; margin-left: 28px; color: #555;">Promo: ${this.escapeHtml(p.promocion)}</div>` : ''}
          ${p.notas ? `<div style="font-size: 11px; font-weight: bold; margin-left: 24px; margin-top: 2px; padding: 2px 4px; border-left: 2px solid #000;">NOTA: ${this.escapeHtml(p.notas)}</div>` : ''}
        </div>
      `;
    });

    const fechaFormateada = this.formatDate(ticketData.fecha);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Comanda ${this.escapeHtml(ticketData.folio)}</title>
        <style>
          @page { margin: 0; }
          * { box-sizing: border-box; }
          body {
            width: ${brand.anchoPx}px;
            font-family: Arial, Helvetica, sans-serif;
            margin: 0;
            padding: ${brand.bodyPadding};
            color: #000;
            background-color: #fff;
            -webkit-font-smoothing: none;
            -moz-osx-font-smoothing: none;
          }
          .text-center { text-align: center; }
          .divider { border-top: 2px solid #000; margin: 6px 0; }
          .header { margin-bottom: 6px; }
          .header .title { font-size: 16px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; border: 2px solid #000; padding: 4px; margin-bottom: 4px; }
          .info-section { font-size: 10px; line-height: 1.3; }
          .items-section { margin-top: 10px; }
        </style>
      </head>
      <body>
        <div class="header text-center">
          <div class="title">COMANDA</div>
        </div>

        <div class="info-section">
          <div><strong>Folio:</strong> ${this.escapeHtml(ticketData.folio)}</div>
          <div><strong>Fecha:</strong> ${fechaFormateada}</div>
          <div><strong>Cliente:</strong> ${this.escapeHtml(ticketData.cliente)}</div>
          <div><strong>Cajero:</strong> ${this.escapeHtml(ticketData.cajero)}</div>
          <div><strong>Canal:</strong> ${this.escapeHtml(ticketData.canal)}</div>
        </div>

        <div class="divider"></div>
        <div class="items-section">${itemsHtml}</div>
        <div class="divider"></div>

        ${ticketData.notas ? `
          <div style="font-size: 12px; margin-top: 6px; border: 2px solid #000; padding: 6px; background-color: #fff; font-weight: bold; text-transform: uppercase; white-space: pre-line;">
            NOTAS: <br/>${this.escapeHtml(ticketData.notas)}
          </div>
          <div class="divider"></div>
        ` : ''}

        <div style="font-size: 10px; text-align: center; font-weight: bold; margin-top: 6px;">
          *** FINAL DE COMANDA ***
        </div>
      </body>
      </html>
    `;

    this.imprimirHtml(htmlContent);
  }

  imprimirTicketCobro(ticketData: TicketData): void {
    const brand = this.getBrandContext();

    let itemsHtml = '';
    ticketData.productos.forEach(p => {
      itemsHtml += `
        <div style="margin-bottom: 4px; font-size: 10px;">
          <div style="display: flex; justify-content: space-between;">
            <div style="flex: 1; padding-right: 6px; text-transform: uppercase;">
              ${this.formatCantidad(p.cantidad)} x ${this.escapeHtml(p.nombre)}
            </div>
            <div style="text-align: right; white-space: nowrap;">
              $${Number(p.total || 0).toFixed(2)}
            </div>
          </div>
          ${p.promocion ? `<div style="font-size: 8px; color: #333; padding-left: 8px;">(${this.escapeHtml(p.promocion)})</div>` : ''}
          ${p.notas ? `<div style="font-size: 8px; font-style: italic; color: #222; padding-left: 8px;">* ${this.escapeHtml(p.notas)}</div>` : ''}
        </div>
      `;
    });

    const subtotal = Number(ticketData.subtotal).toFixed(2);
    const descuentos = Number(ticketData.descuentos || 0).toFixed(2);
    const extras = Number(ticketData.extras || 0).toFixed(2);
    const iva = Number(ticketData.iva || 0).toFixed(2);
    const total = Number(ticketData.total).toFixed(2);
    const fechaFormateada = this.formatDate(ticketData.fecha);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Ticket de Cobro ${this.escapeHtml(ticketData.folio)}</title>
        <style>
          @page { margin: 0; }
          * { box-sizing: border-box; }
          body {
            width: ${brand.anchoPx}px;
            font-family: Arial, Helvetica, sans-serif;
            margin: 0;
            padding: ${brand.bodyPadding};
            color: #000;
            background-color: #fff;
            -webkit-font-smoothing: none;
            -moz-osx-font-smoothing: none;
          }
          .text-center { text-align: center; }
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          .header { margin-bottom: 6px; }
          .header .title { font-size: 13px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; border: 2px solid #000; padding: 3px; margin-bottom: 4px; }
          .header .subtitle { font-size: 9px; font-weight: bold; text-transform: uppercase; margin-bottom: 4px; }
          .header .brand { font-size: 12px; font-weight: bold; text-transform: uppercase; margin-top: 2px; }
          .header .sucursal { font-size: 10px; font-weight: bold; margin-top: 2px; }
          .header .direccion { font-size: 9px; margin-top: 2px; }
          .info-section { font-size: 10px; line-height: 1.3; }
          .ref-box { font-size: 11px; font-weight: bold; text-transform: uppercase; text-align: center; border: 1px dashed #000; padding: 3px; margin: 4px 0; }
          .total-row { display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px; }
          .total-row.grand-total { font-weight: bold; font-size: 12px; }
          .footer { font-size: 9px; margin-top: 10px; line-height: 1.3; }
        </style>
      </head>
      <body>
        <div class="header text-center">
          <div class="title">TICKET DE COBRO</div>
          <div class="subtitle">PRECUENTA - POR PAGAR</div>
          ${brand.logoUrl ? `
          <div style="margin: 4px 0;">
            <img src="${brand.logoUrl}" alt="${this.escapeHtml(brand.nombreNegocio)}" referrerpolicy="no-referrer" style="max-width: ${brand.logoMaxWidth}px; max-height: 75px; object-fit: contain; display: inline-block;" />
          </div>
          ` : ''}
          <div class="brand">${this.escapeHtml(brand.nombreNegocio)}</div>
          ${brand.rfc ? `<div class="direccion">RFC: ${this.escapeHtml(brand.rfc)}</div>` : ''}
          ${brand.mostrarSucursalSeparada ? `<div class="sucursal">${this.escapeHtml(brand.sucursalNombre)}</div>` : ''}
          ${brand.sucursalDireccion ? `<div class="direccion">${this.escapeHtml(brand.sucursalDireccion)}</div>` : ''}
          ${brand.sucursalTelefono ? `<div class="direccion">Tel: ${this.escapeHtml(brand.sucursalTelefono)}</div>` : ''}
        </div>

        ${ticketData.referencia ? `<div class="ref-box">${this.escapeHtml(ticketData.referencia)}</div>` : ''}

        <div class="divider"></div>

        <div class="info-section">
          ${ticketData.folio ? `<div><strong>Folio:</strong> ${this.escapeHtml(ticketData.folio)}</div>` : ''}
          <div><strong>Fecha:</strong> ${fechaFormateada}</div>
          <div><strong>Cliente:</strong> ${this.escapeHtml(ticketData.cliente)}</div>
          <div><strong>Atendió:</strong> ${this.escapeHtml(ticketData.cajero)}</div>
          <div><strong>Canal:</strong> ${this.escapeHtml(ticketData.canal)}</div>
        </div>

        <div class="divider"></div>

        <div class="items-section">
          <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 10px; margin-bottom: 6px;">
            <div>CANT. DESCRIPCIÓN</div>
            <div>TOTAL</div>
          </div>
          ${itemsHtml}
        </div>

        <div class="divider"></div>

        <div class="totals-section">
          <div class="total-row"><div>Subtotal:</div><div>$${subtotal}</div></div>
          ${Number(descuentos) > 0 ? `<div class="total-row"><div>Descuento:</div><div>-$${descuentos}</div></div>` : ''}
          ${Number(extras) > 0 ? `<div class="total-row"><div>Cargos/Envío:</div><div>$${extras}</div></div>` : ''}
          ${Number(iva) > 0 ? `<div class="total-row"><div>IVA:</div><div>$${iva}</div></div>` : ''}
          <div class="divider"></div>
          <div class="total-row grand-total"><div>TOTAL A PAGAR:</div><div>$${total}</div></div>
        </div>

        ${ticketData.notas ? `
          <div class="divider"></div>
          <div style="font-size: 9px; margin-top: 4px; padding: 4px; border: 1px dashed #000; font-weight: bold; text-transform: uppercase; white-space: pre-line;">
            NOTAS: <br/>${this.escapeHtml(ticketData.notas)}
          </div>
        ` : ''}

        <div class="divider"></div>

        <div class="footer text-center">
          <div style="font-weight: bold;">*** NO ES COMPROBANTE DE PAGO ***</div>
          <div>Favor de revisar su consumo</div>
          <div style="margin-top: 3px;">${brand.mensajePieHtml}</div>
        </div>
      </body>
      </html>
    `;

    this.imprimirHtml(htmlContent);
  }

  private formatDate(dateStr: string): string {
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;

      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');

      return `${year}-${month}-${day} ${hours}:${minutes}`;
    } catch {
      return dateStr;
    }
  }
}
