import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { interval, Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { ComandasService } from '../../../services/comandas.service';
import { PosCacheService } from '../../../services/pos-cache.service';
import { ProductosService } from '../../../services/productos.service';

declare var bootstrap: any;

@Component({
  selector: 'app-comandero',
  templateUrl: './comandero.component.html',
  styleUrl: './comandero.component.css'
})
export class ComanderoComponent implements OnInit, OnDestroy {
  idSucursal: number = 0;
  sucursalNombre: string = '';

  // Tablero en vivo
  cajaAbierta: boolean = true;
  mesas: any[] = [];
  cuentasAbiertas: any[] = [];
  cuentasLibres: any[] = [];
  ultimaActualizacion: Date | null = null;
  cargandoTablero: boolean = false;
  cargandoCatalogo: boolean = false;

  // Catálogo en RAM (vía PosCacheService)
  productos: any[] = [];
  productosRapidos: any[] = [];
  clientes: any[] = [];
  canalesVenta: any[] = [];
  manejaIva: boolean = false;

  colores = [
    'rgba(76, 175, 80, 0.22)',
    'rgba(33, 150, 243, 0.22)',
    'rgba(255, 152, 0, 0.22)',
    'rgba(156, 39, 176, 0.22)',
    'rgba(0, 150, 136, 0.22)',
    'rgba(233, 30, 99, 0.22)',
    'rgba(121, 85, 72, 0.22)',
    'rgba(96, 125, 139, 0.22)'
  ];

  // Detalle de cuenta seleccionada
  cuentaActiva: any = null;

  // Modal de Nueva Comanda (abrir cuenta o agregar ronda)
  modoModal: 'nueva_cuenta' | 'nueva_ronda' = 'nueva_cuenta';
  mesaSeleccionadaParaAbrir: any = null;
  referenciaInput: string = '';
  idClienteInput: number | null = null;
  idCanalVentaInput: number | null = 1;
  notasComandaInput: string = '';

  productoBuscadorId: number | null = null;
  carritoComanda: Array<{
    id: number;
    nombre: string;
    cantidad: number;
    precio: number;
    precio_base: number;
    subtotal: number;
    promocion: string;
    notas: string;
  }> = [];
  enviandoComanda: boolean = false;
  cerrandoCuenta: boolean = false;

  private pollSub: Subscription | null = null;
  private tableroEnVuelo: boolean = false;

  constructor(
    private comandasService: ComandasService,
    private posCache: PosCacheService,
    private productosService: ProductosService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.idSucursal = parseInt(localStorage.getItem('idSucursal') || '0', 10);
      this.sucursalNombre = localStorage.getItem('sucursal') || '';
      if (this.idSucursal) {
        this.cargarCatalogo(false);
        this.cargarTablero(true);
        // Polling silencioso cada 30 segundos para reflejar estados de cocina y mesas
        this.pollSub = interval(30000).subscribe(() => {
          this.cargarTablero(false);
        });
      }
    }
  }

  ngOnDestroy(): void {
    if (this.pollSub) {
      this.pollSub.unsubscribe();
      this.pollSub = null;
    }
    this.posCache.clear();
  }

  get totalMesasOcupadas(): number {
    return this.mesas.filter((m) => m.ocupada).length;
  }

  get totalComandasListas(): number {
    return this.cuentasAbiertas.reduce((sum, c) => sum + (c.listas_count || 0), 0);
  }

  get totalCarritoComanda(): number {
    return this.carritoComanda.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);
  }

  cargarCatalogo(esManual: boolean = false): void {
    if (!this.idSucursal || this.cargandoCatalogo) return;
    this.cargandoCatalogo = true;

    this.posCache.initPos(this.idSucursal, null).subscribe({
      next: (res) => {
        this.cargandoCatalogo = false;
        if (!res || !res.success || !res.data) return;

        const data = res.data;
        if (data.sucursal) {
          this.manejaIva = data.sucursal.manejaIva === 1 || data.sucursal.manejaIva === true;
          localStorage.setItem('bloqueoStock', data.sucursal.bloqueoStock || 'estricto');
        }

        this.productos = (data.productos || []).map((p: any) => ({
          ...p,
          imagenUrl: this.productosService.resolveImagenUrl(p.imagen),
          imagenError: false,
          disabled: this.isDisabled(p)
        }));

        this.productosRapidos = (data.productos_rapidos || []).map((p: any) => ({
          ...p,
          imagenUrl: this.productosService.resolveImagenUrl(p.imagen),
          imagenError: false,
          disabled: this.isDisabled(p)
        }));

        this.clientes = data.clientes || [];
        this.canalesVenta = (data.canales_venta || []).filter((c: any) => c.activo === 1 || c.activo === true);

        if (esManual) {
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Catálogo actualizado',
            showConfirmButton: false,
            timer: 1400
          });
        }
      },
      error: (err) => {
        this.cargandoCatalogo = false;
        console.error('Error al cargar catálogo en comandero:', err);
      }
    });
  }

  cargarTablero(mostrarSpinner: boolean = false): void {
    if (!this.idSucursal || this.tableroEnVuelo) return;
    this.tableroEnVuelo = true;
    if (mostrarSpinner) {
      this.cargandoTablero = true;
    }

    this.comandasService.tableroMesero(this.idSucursal).subscribe({
      next: (res: any) => {
        this.tableroEnVuelo = false;
        this.cargandoTablero = false;
        if (res && res.success && res.data) {
          this.cajaAbierta = res.data.caja_abierta !== false;
          this.mesas = res.data.mesas || [];
          this.cuentasAbiertas = res.data.cuentas_abiertas || [];
          this.cuentasLibres = res.data.cuentas_libres || [];
          this.ultimaActualizacion = new Date();

          // Mantener sincronizado el modal de detalle si está abierto
          if (this.cuentaActiva) {
            const actualizada = this.cuentasAbiertas.find((c) => c.id === this.cuentaActiva.id);
            if (actualizada) {
              this.cuentaActiva = actualizada;
            }
          }
        }
      },
      error: (err) => {
        this.tableroEnVuelo = false;
        this.cargandoTablero = false;
        console.error('Error al cargar tablero de comandas:', err);
      }
    });
  }

  onClickMesa(mesa: any): void {
    if (mesa.ocupada && mesa.cuenta) {
      this.abrirDetalleCuenta(mesa.cuenta);
    } else {
      this.abrirModalNuevaCuenta(mesa);
    }
  }

  abrirModalNuevaCuenta(mesa: any | null): void {
    if (!this.cajaAbierta) {
      Swal.fire(
        'Caja cerrada',
        'No hay ninguna caja abierta en esta sucursal. Solicita abrir una caja en el POS antes de levantar comandas.',
        'warning'
      );
      return;
    }

    this.modoModal = 'nueva_cuenta';
    this.mesaSeleccionadaParaAbrir = mesa;
    this.referenciaInput = mesa ? mesa.nombre : '';
    this.idClienteInput = null;
    const comedor = this.canalesVenta.find((c) => c.id === 1);
    this.idCanalVentaInput = comedor ? comedor.id : (this.canalesVenta[0]?.id || null);
    this.notasComandaInput = '';
    this.productoBuscadorId = null;
    this.carritoComanda = [];

    this.mostrarModal('nuevaComandaModal');
  }

  abrirDetalleCuenta(cuenta: any): void {
    this.cuentaActiva = cuenta;
    this.mostrarModal('detalleCuentaModal');
  }

  abrirModalNuevaRonda(): void {
    if (!this.cuentaActiva) return;
    if (!this.cajaAbierta) {
      Swal.fire(
        'Caja cerrada',
        'No hay ninguna caja abierta en esta sucursal. Solicita abrir caja antes de enviar nuevas comandas.',
        'warning'
      );
      return;
    }
    this.modoModal = 'nueva_ronda';
    this.mesaSeleccionadaParaAbrir = null;
    this.referenciaInput = this.cuentaActiva.referencia;
    this.idClienteInput = this.cuentaActiva.idCliente || null;
    this.idCanalVentaInput = this.cuentaActiva.idCanalVenta || 1;
    this.notasComandaInput = '';
    this.productoBuscadorId = null;
    this.carritoComanda = [];

    this.ocultarModal('detalleCuentaModal');
    setTimeout(() => {
      this.mostrarModal('nuevaComandaModal');
    }, 250);
  }

  customSearch(term: string, item: any): boolean {
    term = term.toLowerCase();
    const codigoMatch = item.codigo && item.codigo.toLowerCase().includes(term);
    const nombreMatch = item.nombre && item.nombre.toLowerCase().includes(term);
    return nombreMatch || codigoMatch;
  }

  agregarProductoDesdeBuscador(): void {
    if (!this.productoBuscadorId) return;
    const prod = this.posCache.getProducto(this.productoBuscadorId) || this.productos.find((p) => p.id == this.productoBuscadorId);
    if (prod) {
      this.agregarProductoAComanda(prod);
      this.productoBuscadorId = null;
    }
  }

  agregarProductoAComanda(prod: any): void {
    if (!prod || prod.disabled) return;
    const calculo = this.posCache.calcularPrecioItem(
      prod.id,
      this.idSucursal,
      this.idClienteInput,
      1
    );

    this.carritoComanda.unshift({
      id: prod.id,
      nombre: prod.nombre,
      cantidad: 1,
      precio: calculo.precio,
      precio_base: calculo.precioBase,
      subtotal: calculo.subtotal,
      promocion: calculo.promocion,
      notas: ''
    });
  }

  onClienteModalChange(): void {
    for (const item of this.carritoComanda) {
      this.recalcularItemComanda(item);
    }
  }

  incrementarItem(item: any): void {
    item.cantidad = (Number(item.cantidad) || 0) + 1;
    this.recalcularItemComanda(item);
  }

  decrementarItem(item: any): void {
    if ((Number(item.cantidad) || 0) > 1) {
      item.cantidad = Number(item.cantidad) - 1;
      this.recalcularItemComanda(item);
    }
  }

  recalcularItemComanda(item: any): void {
    const cantidad = Number(item.cantidad) || 0;
    const calculo = this.posCache.calcularPrecioItem(
      item.id,
      this.idSucursal,
      this.idClienteInput,
      cantidad
    );
    item.precio_base = calculo.precioBase;
    item.precio = calculo.precio;
    item.promocion = calculo.promocion;
    item.subtotal = calculo.subtotal;
  }

  eliminarItemComanda(index: number): void {
    this.carritoComanda.splice(index, 1);
  }

  enviarComandaACocina(): void {
    if (this.enviandoComanda) return;
    if (this.carritoComanda.length === 0) {
      Swal.fire('Comanda vacía', 'Agrega al menos un producto para enviar a cocina.', 'warning');
      return;
    }

    if (this.modoModal === 'nueva_cuenta') {
      const referencia = (this.referenciaInput || '').trim();
      if (!this.mesaSeleccionadaParaAbrir && !referencia) {
        Swal.fire('Falta referencia', 'Escribe un nombre o referencia para la cuenta (ej. Barra, Para llevar).', 'warning');
        return;
      }

      const payload = {
        idSucursal: this.idSucursal,
        idMesa: this.mesaSeleccionadaParaAbrir ? this.mesaSeleccionadaParaAbrir.id : null,
        referencia: referencia || this.mesaSeleccionadaParaAbrir?.nombre,
        idCliente: this.idClienteInput || null,
        idCanalVenta: this.idCanalVentaInput || 1,
        notas_comanda: this.notasComandaInput || null,
        productos: this.carritoComanda.map((i) => ({
          idProducto: i.id,
          cantidad: i.cantidad,
          precio: i.precio,
          total: i.subtotal,
          promocion: i.promocion || null,
          notas: i.notas || null
        }))
      };

      this.enviandoComanda = true;
      this.comandasService.abrirCuenta(payload).subscribe({
        next: (res: any) => {
          this.enviandoComanda = false;
          if (res && res.success) {
            this.ocultarModal('nuevaComandaModal');
            this.cargarTablero(false);
            Swal.fire({
              icon: 'success',
              title: 'Comanda enviada a cocina',
              text: res.message || '',
              showConfirmButton: false,
              timer: 1600
            });
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo enviar la comanda.', 'warning');
          }
        },
        error: (err) => {
          this.enviandoComanda = false;
          Swal.fire('Error', err.error?.message || 'Error al abrir la cuenta.', 'error');
        }
      });
    } else if (this.cuentaActiva) {
      const payload = {
        notas_comanda: this.notasComandaInput || null,
        productos: this.carritoComanda.map((i) => ({
          idProducto: i.id,
          cantidad: i.cantidad,
          precio: i.precio,
          total: i.subtotal,
          promocion: i.promocion || null,
          notas: i.notas || null
        }))
      };

      this.enviandoComanda = true;
      this.comandasService.agregarComanda(this.cuentaActiva.id, payload).subscribe({
        next: (res: any) => {
          this.enviandoComanda = false;
          if (res && res.success) {
            this.ocultarModal('nuevaComandaModal');
            this.cargarTablero(false);
            Swal.fire({
              icon: 'success',
              title: 'Nueva ronda enviada a cocina',
              text: res.message || '',
              showConfirmButton: false,
              timer: 1600
            });
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo agregar la comanda.', 'warning');
          }
        },
        error: (err) => {
          this.enviandoComanda = false;
          Swal.fire('Error', err.error?.message || 'Error al agregar comanda.', 'error');
        }
      });
    }
  }

  marcarComandaEntregada(comanda: any): void {
    this.comandasService.actualizarEstatus(comanda.id, 'entregado').subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.cargarTablero(false);
        }
      },
      error: (err) => {
        console.error('Error al marcar entregada:', err);
      }
    });
  }

  cancelarComanda(comanda: any): void {
    Swal.fire({
      title: `¿Cancelar Ronda #${comanda.numero_ronda}?`,
      text: `Se cancelará la comanda ${comanda.folio} y dejará de sumarse a la cuenta.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, cancelar ronda',
      cancelButtonText: 'Volver'
    }).then((result) => {
      if (result.isConfirmed) {
        this.comandasService.cancelarComanda(comanda.id).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.cargarTablero(false);
              Swal.fire({
                icon: 'success',
                title: 'Ronda cancelada',
                showConfirmButton: false,
                timer: 1300
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo cancelar la comanda.', 'warning');
            }
          },
          error: (err) => {
            Swal.fire('Error', err.error?.message || 'Error al cancelar la comanda.', 'error');
          }
        });
      }
    });
  }

  cerrarCuentaYEnviarACaja(): void {
    if (!this.cuentaActiva || this.cerrandoCuenta) return;

    const enCocina = (this.cuentaActiva.pendientes_count || 0) + (this.cuentaActiva.en_preparacion_count || 0);
    const avisoCocina =
      enCocina > 0
        ? `<div class="alert alert-warning py-2 small mt-2 mb-0"><i class="bi bi-exclamation-triangle me-1"></i>Aún hay <strong>${enCocina} comanda(s)</strong> en preparación en cocina.</div>`
        : '';

    Swal.fire({
      title: `¿Cerrar "${this.cuentaActiva.referencia}"?`,
      html: `Se generará <strong>1 sola Orden de Venta</strong> en el POS por <strong>$${Number(this.cuentaActiva.total).toFixed(2)}</strong> con todas las rondas activas y se liberará la mesa.${avisoCocina}`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#198754',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, enviar a caja',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed && this.cuentaActiva) {
        this.cerrandoCuenta = true;
        this.comandasService.cerrarCuenta(this.cuentaActiva.id).subscribe({
          next: (res: any) => {
            this.cerrandoCuenta = false;
            if (res && res.success) {
              this.ocultarModal('detalleCuentaModal');
              this.cuentaActiva = null;
              this.cargarTablero(false);
              Swal.fire({
                icon: 'success',
                title: 'Cuenta enviada a caja',
                text: res.message || 'La orden de venta ya está disponible en Pedidos Pendientes del POS.',
                confirmButtonColor: '#198754'
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo cerrar la cuenta.', 'warning');
            }
          },
          error: (err) => {
            this.cerrandoCuenta = false;
            Swal.fire('Error', err.error?.message || 'Error al cerrar la cuenta.', 'error');
          }
        });
      }
    });
  }

  cancelarCuentaCompleta(): void {
    if (!this.cuentaActiva) return;

    Swal.fire({
      title: `¿Cancelar cuenta "${this.cuentaActiva.referencia}"?`,
      text: 'Se cancelarán todas sus comandas y se liberará la mesa sin generar orden de venta.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Sí, cancelar cuenta',
      cancelButtonText: 'Volver'
    }).then((result) => {
      if (result.isConfirmed && this.cuentaActiva) {
        this.comandasService.cancelarCuenta(this.cuentaActiva.id).subscribe({
          next: (res: any) => {
            if (res && res.success) {
              this.ocultarModal('detalleCuentaModal');
              this.cuentaActiva = null;
              this.cargarTablero(false);
              Swal.fire({
                icon: 'success',
                title: 'Cuenta cancelada',
                showConfirmButton: false,
                timer: 1400
              });
            } else {
              Swal.fire('Atención', res?.message || 'No se pudo cancelar la cuenta.', 'warning');
            }
          },
          error: (err) => {
            Swal.fire('Error', err.error?.message || 'Error al cancelar la cuenta.', 'error');
          }
        });
      }
    });
  }

  getEstatusLabel(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'Pendiente';
      case 'en_preparacion': return 'En preparación';
      case 'listo': return 'Listo en cocina';
      case 'entregado': return 'Entregada';
      case 'cancelada': return 'Cancelada';
      default: return estatus;
    }
  }

  getEstatusBadgeClass(estatus: string): string {
    switch (estatus) {
      case 'pendiente': return 'bg-warning text-dark';
      case 'en_preparacion': return 'bg-primary text-white';
      case 'listo': return 'bg-success text-white';
      case 'entregado': return 'bg-secondary-subtle text-secondary';
      case 'cancelada': return 'bg-danger-subtle text-danger';
      default: return 'bg-light text-dark';
    }
  }

  isDisabled(item: any): boolean {
    if (typeof window === 'undefined') return false;
    const bloqueo = localStorage.getItem('bloqueoStock') || 'estricto';
    if (bloqueo === 'desactivado') return false;
    if (bloqueo === 'directo') {
      if (item.inventariar && !item.tiene_componentes) {
        return (item.stock_disponible || 0) < 1;
      }
      return false;
    }
    if (item.inventariar || item.tiene_componentes) {
      return (item.stock_disponible || 0) < 1;
    }
    return false;
  }

  formatCantidad(cantidad: number): string {
    return parseFloat(Number(cantidad).toFixed(2)).toString();
  }

  trackById(_index: number, item: any): number {
    return item.id;
  }

  private mostrarModal(id: string): void {
    const el = document.getElementById(id);
    if (el) {
      const modal = bootstrap.Modal.getOrCreateInstance(el);
      modal.show();
    }
  }

  private ocultarModal(id: string): void {
    const el = document.getElementById(id);
    if (el) {
      const modal = bootstrap.Modal.getInstance(el);
      modal?.hide();
    }
  }
}
