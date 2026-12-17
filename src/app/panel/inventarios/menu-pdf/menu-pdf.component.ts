import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import Swal from 'sweetalert2';
import CryptoJS from 'crypto-js';
import { environment } from '../../../../environments/environment';
import { MenuService } from '../../../services/menu.service';
import { SucursalesService } from '../../../services/sucursales.service';
import { ProductosService } from '../../../services/productos.service';
import { ConfiguracionSistemaService } from '../../../services/configuracion-sistema.service';

export type ModoDisenoMenu = 'sencillo' | 'con_imagenes' | 'personalizado';
export type DistribucionMenu = '1col' | '2col' | 'grid';
export type TemaMenu = 'elegante' | 'moderno' | 'minimalista' | 'parrilla';
export type EscalaTextoMenu = 'compacto' | 'normal' | 'amplio';

export interface MenuProductoItem {
  id: number;
  nombre: string;
  descripcion: string;
  codigo: string;
  unidad_medida: string;
  idCategoria: number | null;
  imagen: string | null;
  imagenUrl: string | null;
  imagenError: boolean;
  precio: number;
  incluido: boolean;
  mostrarImagenCustom: boolean;
}

export interface MenuCategoriaGrupo {
  key: string; // 'cat-<id>' o 'sin-categoria'
  id: number | null;
  nombre: string;
  descripcion: string;
  color: string;
  icono: string;
  orden: number;
  mostrar_en_menu: boolean;
  incluida: boolean;
  expandida: boolean;
  productos: MenuProductoItem[];
}

interface MenuPreferenciasGuardadas {
  modoDiseno: ModoDisenoMenu;
  distribucion: DistribucionMenu;
  tema: TemaMenu;
  escalaTexto: EscalaTextoMenu;
  colorPrimario: string;
  colorAcento: string;
  tituloMenu: string;
  subtituloMenu: string;
  mensajePie: string;
  mostrarLogo: boolean;
  mostrarContacto: boolean;
  mostrarPrecios: boolean;
  mostrarDescripciones: boolean;
  ocultarSinPrecio: boolean;
  categoriasExcluidas: string[];
  productosExcluidos: number[];
  productosSinImagenCustom: number[];
}

@Component({
  selector: 'app-menu-pdf',
  templateUrl: './menu-pdf.component.html',
  styleUrl: './menu-pdf.component.css'
})
export class MenuPdfComponent implements OnInit {
  sucursales: Array<{ id: number; nombre: string }> = [];
  idSucursalSeleccionada: number = 0;
  roleId: number = 0;

  cargando: boolean = false;
  panelTab: 'diseno' | 'productos' | 'textos' = 'diseno';

  // Datos de la sucursal y branding
  sucursalActual: any = null;
  nombreNegocio: string = 'Mi Restaurante';
  logoUrl: string | null = null;
  logoError: boolean = false;

  // Grupos de categorías con solo productos vendibles (se_vende = true)
  gruposCategorias: MenuCategoriaGrupo[] = [];
  busquedaProductoPanel: string = '';

  // Configuración del Menú
  modoDiseno: ModoDisenoMenu = 'sencillo';
  distribucion: DistribucionMenu = '2col';
  tema: TemaMenu = 'elegante';
  escalaTexto: EscalaTextoMenu = 'normal';
  colorPrimario: string = '#0b1e3d';
  colorAcento: string = '#c89b3c';
  tituloMenu: string = 'NUESTRA CARTA';
  subtituloMenu: string = '';
  mensajePie: string = 'Precios expresados en MXN · Gracias por su preferencia';
  mostrarLogo: boolean = true;
  mostrarContacto: boolean = true;
  mostrarPrecios: boolean = true;
  mostrarDescripciones: boolean = true;
  ocultarSinPrecio: boolean = false;

  // Edición rápida de descripción inline
  editandoDescId: number | null = null;
  editandoDescTexto: string = '';
  guardandoDesc: boolean = false;

  readonly temasPreset: Array<{
    id: TemaMenu;
    nombre: string;
    primario: string;
    acento: string;
    desc: string;
  }> = [
    { id: 'elegante', nombre: 'Elegante', primario: '#0b1e3d', acento: '#c89b3c', desc: 'Cabecera oscura y acento dorado' },
    { id: 'moderno', nombre: 'Moderno', primario: '#1d4ed8', acento: '#ea580c', desc: 'Usa colores e íconos de categoría' },
    { id: 'minimalista', nombre: 'Minimalista', primario: '#1e293b', acento: '#64748b', desc: 'Fondo blanco limpio, bajo en tinta' },
    { id: 'parrilla', nombre: 'Parrilla', primario: '#7c2d12', acento: '#ea580c', desc: 'Tonos cálidos rústicos' }
  ];

  constructor(
    private menuService: MenuService,
    private sucursalesService: SucursalesService,
    private productosService: ProductosService,
    private configService: ConfiguracionSistemaService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    this.roleId = this.obtenerRoleId();
    if (isPlatformBrowser(this.platformId)) {
      this.idSucursalSeleccionada = parseInt(localStorage.getItem('idSucursal') || '0', 10) || 0;
    }
    this.cargarSucursales();
    this.cargarDatosMenu();
  }

  private obtenerRoleId(): number {
    if (!isPlatformBrowser(this.platformId)) return 0;
    try {
      const enc = localStorage.getItem('idTipo') || '';
      if (!enc) return 0;
      return parseInt(CryptoJS.AES.decrypt(enc, environment.secretKey).toString(CryptoJS.enc.Utf8), 10) || 0;
    } catch {
      return 0;
    }
  }

  private getStorageKey(): string {
    return `pcx_menu_pdf_prefs_suc_${this.idSucursalSeleccionada || 1}`;
  }

  cargarSucursales(): void {
    const obs = this.roleId === 1
      ? this.sucursalesService.getAllSucursales()
      : this.sucursalesService.getSucursalesByUsuario();

    obs.subscribe({
      next: (res: any) => {
        const raw = Array.isArray(res) ? res : (res?.data || res?.sucursales || []);
        this.sucursales = raw
          .map((s: any) => ({
            id: Number(s.idSucursal ?? s.id ?? 0),
            nombre: s.sucursal || s.nombre || 'Sucursal'
          }))
          .filter((s: any) => s.id > 0);
        if (!this.idSucursalSeleccionada && this.sucursales.length > 0) {
          this.idSucursalSeleccionada = this.sucursales[0].id;
        }
      },
      error: () => {
        this.sucursales = [];
      }
    });
  }

  cargarDatosMenu(): void {
    this.cargando = true;
    this.menuService.obtenerDatosMenu(this.idSucursalSeleccionada).subscribe({
      next: (res: any) => {
        this.cargando = false;
        if (!res || !res.success || !res.data) {
          Swal.fire('Atención', res?.message || 'No se pudieron cargar los datos del menú.', 'warning');
          return;
        }

        const data = res.data;
        this.sucursalActual = data.sucursal || null;
        if (this.sucursalActual?.id) {
          this.idSucursalSeleccionada = Number(this.sucursalActual.id);
        }

        const cfg = data.configuracion || {};
        this.nombreNegocio = cfg.nombre_negocio || 'Mi Restaurante';
        this.logoUrl = this.configService.resolveLogoUrl(cfg.logo);
        this.logoError = false;

        const prefs = this.leerPreferenciasLocales();
        this.aplicarPreferencias(prefs, cfg);
        this.construirGrupos(data.categorias || [], data.productos || [], prefs);
      },
      error: (err) => {
        this.cargando = false;
        console.error('Error al cargar datos del menú:', err);
        Swal.fire('Error', err?.error?.message || 'Error al cargar los datos del menú.', 'error');
      }
    });
  }

  private construirGrupos(categoriasRaw: any[], productosRaw: any[], prefs: MenuPreferenciasGuardadas | null): void {
    const exclCat = new Set<string>(prefs?.categoriasExcluidas || []);
    const exclProd = new Set<number>(prefs?.productosExcluidos || []);
    const sinImgCustom = new Set<number>(prefs?.productosSinImagenCustom || []);

    const productosMapped: MenuProductoItem[] = productosRaw.map((p: any) => {
      const imgUrl = this.productosService.resolveImagenUrl(p.imagen);
      return {
        id: Number(p.id),
        nombre: p.nombre,
        descripcion: p.descripcion || '',
        codigo: p.codigo || '',
        unidad_medida: p.unidad_medida || 'Pza',
        idCategoria: p.idCategoria ? Number(p.idCategoria) : null,
        imagen: p.imagen || null,
        imagenUrl: imgUrl,
        imagenError: false,
        precio: Number(p.precio) || 0,
        incluido: !exclProd.has(Number(p.id)),
        mostrarImagenCustom: !!imgUrl && !sinImgCustom.has(Number(p.id))
      };
    });

    const grupos: MenuCategoriaGrupo[] = [];

    for (const cat of categoriasRaw) {
      const catId = Number(cat.id);
      const prodsCat = productosMapped.filter(p => p.idCategoria === catId);
      if (prodsCat.length === 0) continue;

      const key = `cat-${catId}`;
      const incluidaDefault = cat.mostrar_en_menu !== false;
      grupos.push({
        key,
        id: catId,
        nombre: cat.nombre,
        descripcion: cat.descripcion || '',
        color: cat.color || '#0b1e3d',
        icono: cat.icono || 'bi-tag-fill',
        orden: Number(cat.orden) || 0,
        mostrar_en_menu: incluidaDefault,
        incluida: prefs ? !exclCat.has(key) : incluidaDefault,
        expandida: grupos.length === 0,
        productos: prodsCat
      });
    }

    const sinCategoria = productosMapped.filter(p => !p.idCategoria);
    if (sinCategoria.length > 0) {
      const key = 'sin-categoria';
      grupos.push({
        key,
        id: null,
        nombre: 'Otros Platillos',
        descripcion: '',
        color: '#475569',
        icono: 'bi-grid-fill',
        orden: 9999,
        mostrar_en_menu: true,
        incluida: prefs ? !exclCat.has(key) : true,
        expandida: grupos.length === 0,
        productos: sinCategoria
      });
    }

    this.gruposCategorias = grupos;
  }

  private leerPreferenciasLocales(): MenuPreferenciasGuardadas | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const raw = localStorage.getItem(this.getStorageKey());
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private aplicarPreferencias(prefs: MenuPreferenciasGuardadas | null, cfg: any): void {
    if (!prefs) {
      this.modoDiseno = 'sencillo';
      this.distribucion = '2col';
      this.tema = 'elegante';
      this.escalaTexto = 'normal';
      this.colorPrimario = '#0b1e3d';
      this.colorAcento = '#c89b3c';
      this.tituloMenu = 'NUESTRA CARTA';
      this.subtituloMenu = cfg?.subtitulo_login || '';
      this.mensajePie = 'Precios expresados en MXN · Gracias por su preferencia';
      this.mostrarLogo = true;
      this.mostrarContacto = true;
      this.mostrarPrecios = true;
      this.mostrarDescripciones = true;
      this.ocultarSinPrecio = false;
      return;
    }

    this.modoDiseno = prefs.modoDiseno || 'sencillo';
    this.distribucion = prefs.distribucion || '2col';
    this.tema = prefs.tema || 'elegante';
    this.escalaTexto = prefs.escalaTexto || 'normal';
    this.colorPrimario = prefs.colorPrimario || '#0b1e3d';
    this.colorAcento = prefs.colorAcento || '#c89b3c';
    this.tituloMenu = prefs.tituloMenu ?? 'NUESTRA CARTA';
    this.subtituloMenu = prefs.subtituloMenu ?? '';
    this.mensajePie = prefs.mensajePie ?? '';
    this.mostrarLogo = prefs.mostrarLogo !== false;
    this.mostrarContacto = prefs.mostrarContacto !== false;
    this.mostrarPrecios = prefs.mostrarPrecios !== false;
    this.mostrarDescripciones = prefs.mostrarDescripciones !== false;
    this.ocultarSinPrecio = !!prefs.ocultarSinPrecio;
  }

  guardarPreferenciasLocales(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const categoriasExcluidas: string[] = [];
    const productosExcluidos: number[] = [];
    const productosSinImagenCustom: number[] = [];

    for (const g of this.gruposCategorias) {
      if (!g.incluida) categoriasExcluidas.push(g.key);
      for (const p of g.productos) {
        if (!p.incluido) productosExcluidos.push(p.id);
        if (p.imagenUrl && !p.mostrarImagenCustom) productosSinImagenCustom.push(p.id);
      }
    }

    const prefs: MenuPreferenciasGuardadas = {
      modoDiseno: this.modoDiseno,
      distribucion: this.distribucion,
      tema: this.tema,
      escalaTexto: this.escalaTexto,
      colorPrimario: this.colorPrimario,
      colorAcento: this.colorAcento,
      tituloMenu: this.tituloMenu,
      subtituloMenu: this.subtituloMenu,
      mensajePie: this.mensajePie,
      mostrarLogo: this.mostrarLogo,
      mostrarContacto: this.mostrarContacto,
      mostrarPrecios: this.mostrarPrecios,
      mostrarDescripciones: this.mostrarDescripciones,
      ocultarSinPrecio: this.ocultarSinPrecio,
      categoriasExcluidas,
      productosExcluidos,
      productosSinImagenCustom
    };

    try {
      localStorage.setItem(this.getStorageKey(), JSON.stringify(prefs));
    } catch {}
  }

  // =========================================================
  // CONTROLES DE DISEÑO
  // =========================================================

  seleccionarModoDiseno(modo: ModoDisenoMenu): void {
    this.modoDiseno = modo;
    if (modo === 'sencillo') {
      this.distribucion = '2col';
    } else if (modo === 'con_imagenes') {
      this.distribucion = '2col';
    }
    this.guardarPreferenciasLocales();
  }

  seleccionarTema(t: TemaMenu): void {
    this.tema = t;
    const preset = this.temasPreset.find(x => x.id === t);
    if (preset) {
      this.colorPrimario = preset.primario;
      this.colorAcento = preset.acento;
    }
    this.guardarPreferenciasLocales();
  }

  aplicarImagenTodosPersonalizado(mostrar: boolean): void {
    for (const g of this.gruposCategorias) {
      for (const p of g.productos) {
        p.mostrarImagenCustom = mostrar && !!p.imagenUrl;
      }
    }
    this.guardarPreferenciasLocales();
  }

  get distribucionEfectiva(): DistribucionMenu {
    if (this.modoDiseno === 'personalizado') {
      return this.distribucion;
    }
    return this.distribucion === '1col' ? '1col' : '2col';
  }

  debeMostrarImagen(prod: MenuProductoItem): boolean {
    if (!prod.imagenUrl || prod.imagenError) return false;
    if (this.modoDiseno === 'sencillo') return false;
    if (this.modoDiseno === 'con_imagenes') return true;
    return prod.mostrarImagenCustom;
  }

  // =========================================================
  // SELECCIÓN DE CATEGORÍAS Y PRODUCTOS
  // =========================================================

  toggleTodosEnCategoria(grupo: MenuCategoriaGrupo, estado: boolean): void {
    grupo.incluida = estado;
    for (const p of grupo.productos) {
      p.incluido = estado;
    }
    this.guardarPreferenciasLocales();
  }

  contarIncluidos(grupo: MenuCategoriaGrupo): number {
    return grupo.productos.filter(p => p.incluido && (!this.ocultarSinPrecio || p.precio > 0)).length;
  }

  productosFiltradosPanel(grupo: MenuCategoriaGrupo): MenuProductoItem[] {
    const q = this.busquedaProductoPanel.trim().toLowerCase();
    if (!q) return grupo.productos;
    return grupo.productos.filter(p =>
      p.nombre.toLowerCase().includes(q) ||
      p.codigo.toLowerCase().includes(q) ||
      p.descripcion.toLowerCase().includes(q)
    );
  }

  get gruposParaVistaPrevia(): Array<MenuCategoriaGrupo & { productosVisibles: MenuProductoItem[] }> {
    return this.gruposCategorias
      .filter(g => g.incluida)
      .map(g => ({
        ...g,
        productosVisibles: g.productos.filter(p => p.incluido && (!this.ocultarSinPrecio || p.precio > 0))
      }))
      .filter(g => g.productosVisibles.length > 0);
  }

  get totalProductosIncluidos(): number {
    return this.gruposParaVistaPrevia.reduce((acc, g) => acc + g.productosVisibles.length, 0);
  }

  // =========================================================
  // EDICIÓN RÁPIDA DE DESCRIPCIÓN EN BD
  // =========================================================

  iniciarEdicionDescripcion(prod: MenuProductoItem): void {
    this.editandoDescId = prod.id;
    this.editandoDescTexto = prod.descripcion || '';
  }

  cancelarEdicionDescripcion(): void {
    this.editandoDescId = null;
    this.editandoDescTexto = '';
  }

  guardarDescripcionProducto(prod: MenuProductoItem): void {
    if (this.guardandoDesc) return;
    this.guardandoDesc = true;
    const texto = this.editandoDescTexto.trim();

    this.menuService.actualizarDescripcionProducto(prod.id, texto).subscribe({
      next: (res: any) => {
        this.guardandoDesc = false;
        if (res && res.success) {
          prod.descripcion = res.data?.descripcion ?? texto;
          this.editandoDescId = null;
          this.editandoDescTexto = '';
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo guardar la descripción.', 'warning');
        }
      },
      error: (err) => {
        this.guardandoDesc = false;
        Swal.fire('Error', err?.error?.message || 'No se pudo guardar la descripción.', 'error');
      }
    });
  }

  // =========================================================
  // ACCIONES PRINCIPALES
  // =========================================================

  restablecerDiseno(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(this.getStorageKey());
    }
    this.cargarDatosMenu();
  }

  imprimirOPdf(): void {
    if (this.totalProductosIncluidos === 0) {
      Swal.fire('Menú vacío', 'Selecciona al menos un producto antes de exportar o imprimir el menú.', 'warning');
      return;
    }
    if (isPlatformBrowser(this.platformId)) {
      this.guardarPreferenciasLocales();
      window.print();
    }
  }
}
