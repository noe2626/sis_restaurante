import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ProductosService } from '../../../services/productos.service';
import Swal from 'sweetalert2';
import { SucursalesService } from '../../../services/sucursales.service';
import { PreciosService } from '../../../services/precios.service';
import { SeccionesPreparacionService } from '../../../services/secciones-preparacion.service';
import { CategoriaProducto, CategoriasService } from '../../../services/categorias.service';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';

@Component({
  selector: 'app-productos',
  templateUrl: './productos.component.html',
  styleUrls: ['./productos.component.css']
})
export class ProductosComponent implements OnInit {
  formProd: FormGroup;
  formPrecio: FormGroup;
  formInventario: FormGroup;

  productos: any[] = [];
  productosFiltrados: any[] = [];
  sucursales: any[] = [];
  seccionesPreparacion: any[] = [];
  categorias: CategoriaProducto[] = [];
  categoriaFiltroId: number | 'todas' | 'sin_categoria' = 'todas';
  terminoBusqueda: string = '';
  componentes: any[] = [];
  productosComponentes: any[] = [];
  receta: any[] = [];
  productosReceta: any[] = [];

  idSucursal: number = 0;
  idComponente: any = null;
  productoSeleccionado: any = null;
  cantidadComponente: number = 1;
  idIngrediente: any = null;
  cantidadIngrediente: number = 1;

  displayedColumns: string[] = ['nombre', 'codigo', 'inventariar', 'se_vende', 'se_compra', 'acciones'];
  filterValues: any = { nombre: '', codigo: '', inventariar: '', se_vende: '', se_compra: '' };
  dataSource = new MatTableDataSource<any>([]);
  totalItems = 0;
  @ViewChild(MatPaginator) paginator: MatPaginator | null = null;
  @ViewChild(MatSort) sort: MatSort | null = null;
  @ViewChild('inputImagenFile') inputImagenFile: ElementRef<HTMLInputElement> | null = null;

  // Gestión de imagen del producto (servidor o URL externa)
  imagenTipo: 'ninguna' | 'servidor' | 'url' = 'ninguna';
  imagenUrlInput: string = '';
  imagenArchivoComprimido: File | null = null;
  imagenPreviewUrl: string | null = null;
  imagenActualServidor: string | null = null;
  imagenInfoPeso: string = '';
  procesandoImagen: boolean = false;
  imagenPreviewError: boolean = false;

  // Carga masiva desde Excel (.xlsx / .csv)
  @ViewChild('inputExcelFile') inputExcelFile: ElementRef<HTMLInputElement> | null = null;
  excelArchivo: File | null = null;
  excelModoDuplicados: 'omitir' | 'actualizar' = 'omitir';
  excelDescargandoPlantilla: boolean = false;
  excelAnalizando: boolean = false;
  excelImportando: boolean = false;
  excelPreviewData: {
    archivo: string;
    sucursales_count: number;
    sucursales_nombres: string[];
    resumen: { total_filas: number; nuevos: number; duplicados: number; errores: number };
    filas: Array<{
      fila: number;
      nombre: string;
      codigo: string;
      unidad_medida: string;
      inventariar: boolean;
      se_vende: boolean;
      se_compra: boolean;
      categoria?: string;
      categoria_nueva?: boolean;
      estado: 'nuevo' | 'duplicado' | 'error';
      mensaje: string;
    }>;
  } | null = null;

  constructor(
    private fb: FormBuilder,
    private productoService: ProductosService,
    private precioService: PreciosService,
    private sucursalesService: SucursalesService,
    private seccionesService: SeccionesPreparacionService,
    private categoriasService: CategoriasService
  ) {
    this.formProd = this.fb.group({
      id: [null, Validators.required],
      nombre: [null, Validators.required],
      descripcion: [''],
      codigo: [null, Validators.required],
      unidad_medida: ['Pza', Validators.required],
      inventariar: [false, Validators.required],
      se_vende: [true, Validators.required],
      se_compra: [true, Validators.required],
      idSeccion: [1],
      idCategoria: [null],
      clave_sat: ['90101501'],
      clave_unidad_sat: [''],
      objeto_imp: ['02']
    });

    const defaultSucursalId = typeof window !== 'undefined' ? parseInt(localStorage.getItem('idSucursal') || '0') : 0;

    this.formPrecio = this.fb.group({
      idSucursal: [defaultSucursalId, Validators.required],
      idProducto: [0, Validators.required],
      nombre: [null, Validators.required],
      precio: [0.0, Validators.required],
      aplica_iva: [false],
      iva_incluido: [true],
      porcentaje_iva: [16, [Validators.min(0), Validators.max(100)]],
    });

    this.formInventario = this.fb.group({
      idSucursal: [defaultSucursalId, Validators.required],
      idProducto: [0, Validators.required],
      nombre: [null, Validators.required],
      cantidad: [0, Validators.required],
      stock_minimo: [0, [Validators.required, Validators.min(0)]]
    });
  }

  ngOnInit(): void {
    this.listarProductos();
    this.cargarSeccionesPreparacion();
    this.cargarCategorias();
    this.setupFilterPredicate();
  }

  cargarCategorias(): void {
    this.categoriasService.listarCategorias(true, false).subscribe({
      next: (res: any) => {
        this.categorias = res?.success ? (res.data || []) : [];
      },
      error: (err) => console.error('Error al cargar categorías:', err)
    });
  }

  cargarSeccionesPreparacion(): void {
    this.seccionesService.listarSecciones(null, true).subscribe({
      next: (res: any) => {
        if (res && res.success) {
          this.seccionesPreparacion = (res.data || []).map((s: any) => ({
            ...s,
            labelCompleto: s.idSucursal
              ? `${s.nombre} (${s.sucursal?.nombre || 'Sucursal #' + s.idSucursal})`
              : `${s.nombre} (Global)`
          }));
        }
      },
      error: (err) => console.error('Error al cargar secciones de preparación:', err)
    });
  }

  setupFilterPredicate(): void {
    this.dataSource.filterPredicate = (data: any, filter: string): boolean => {
      const searchTerms = JSON.parse(filter);
      
      const nombreMatch = !searchTerms.nombre || (data.nombre || '').toLowerCase().includes(searchTerms.nombre.toLowerCase());
      const codigoMatch = !searchTerms.codigo || (data.codigo || '').toLowerCase().includes(searchTerms.codigo.toLowerCase());
      
      let inventariarMatch = true;
      if (searchTerms.inventariar) {
        const val = searchTerms.inventariar.toLowerCase();
        const statusText = data.inventariar ? 'sí' : 'no';
        inventariarMatch = statusText.includes(val);
      }

      let seVendeMatch = true;
      if (searchTerms.se_vende) {
        const val = searchTerms.se_vende.toLowerCase();
        const statusText = data.se_vende ? 'sí' : 'no';
        seVendeMatch = statusText.includes(val);
      }

      let seCompraMatch = true;
      if (searchTerms.se_compra) {
        const val = searchTerms.se_compra.toLowerCase();
        const statusText = data.se_compra ? 'sí' : 'no';
        seCompraMatch = statusText.includes(val);
      }

      return nombreMatch && codigoMatch && inventariarMatch && seVendeMatch && seCompraMatch;
    };
  }

  applyColumnFilter(column: string, value: string): void {
    this.filterValues[column] = value.trim().toLowerCase();
    this.dataSource.filter = JSON.stringify(this.filterValues);
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  listarProductos() {
    this.productoService.listarProductos().subscribe({
      next: (data: any) => {
        if (data.success) {
          this.productos = data.data;
          this.aplicarFiltrosProductos();
        } else {
          console.log(data);
        }
      },
      error: (err) => {
        console.log(err);
      },
    });
  }

  seleccionarCategoriaFiltro(catId: number | 'todas' | 'sin_categoria'): void {
    this.categoriaFiltroId = catId;
    this.aplicarFiltrosProductos();
  }

  onSearch(event: Event): void {
    this.terminoBusqueda = ((event.target as HTMLInputElement).value || '').trim().toLowerCase();
    this.aplicarFiltrosProductos();
  }

  private aplicarFiltrosProductos(): void {
    const term = this.terminoBusqueda;
    this.productosFiltrados = this.productos.filter(prod => {
      const catMatch =
        this.categoriaFiltroId === 'todas' ||
        (this.categoriaFiltroId === 'sin_categoria' && !prod.idCategoria) ||
        (typeof this.categoriaFiltroId === 'number' && Number(prod.idCategoria) === this.categoriaFiltroId);

      if (!catMatch) return false;
      if (!term) return true;

      return (
        (prod.nombre && prod.nombre.toLowerCase().includes(term)) ||
        (prod.codigo && prod.codigo.toString().toLowerCase().includes(term)) ||
        (prod.categoria_nombre && prod.categoria_nombre.toLowerCase().includes(term))
      );
    });
    this.dataSource.data = this.productosFiltrados;
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
    this.totalItems = this.productosFiltrados.length;
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  getSucursales() {
    this.sucursalesService.getSucursalesByUsuario().subscribe({
      next: (data: any) => {
        if (data.success) {
          this.sucursales = data.data;
        }
      },
      error: () => {
        alert("Error al cargar sucursales");
      },
    });
  }

  resolveImagenUrl(imagen: string | null | undefined): string | null {
    return this.productoService.resolveImagenUrl(imagen);
  }

  private resetImagenState(): void {
    this.imagenTipo = 'ninguna';
    this.imagenUrlInput = '';
    this.imagenArchivoComprimido = null;
    this.imagenPreviewUrl = null;
    this.imagenActualServidor = null;
    this.imagenInfoPeso = '';
    this.procesandoImagen = false;
    this.imagenPreviewError = false;
    if (this.inputImagenFile?.nativeElement) {
      this.inputImagenFile.nativeElement.value = '';
    }
  }

  cambiarTipoImagen(tipo: 'ninguna' | 'servidor' | 'url'): void {
    this.imagenTipo = tipo;
    this.imagenPreviewError = false;

    if (tipo === 'ninguna') {
      this.imagenArchivoComprimido = null;
      this.imagenPreviewUrl = null;
      this.imagenInfoPeso = '';
      if (this.inputImagenFile?.nativeElement) {
        this.inputImagenFile.nativeElement.value = '';
      }
    } else if (tipo === 'url') {
      this.imagenArchivoComprimido = null;
      this.imagenInfoPeso = '';
      const url = (this.imagenUrlInput || '').trim();
      this.imagenPreviewUrl = this.resolveImagenUrl(url);
    } else if (tipo === 'servidor') {
      if (this.imagenArchivoComprimido) {
        this.imagenPreviewUrl = URL.createObjectURL(this.imagenArchivoComprimido);
      } else if (this.imagenActualServidor) {
        this.imagenPreviewUrl = this.resolveImagenUrl(this.imagenActualServidor);
      } else {
        this.imagenPreviewUrl = null;
      }
    }
  }

  onImagenUrlInputChange(): void {
    this.imagenPreviewError = false;
    const url = (this.imagenUrlInput || '').trim();
    this.imagenPreviewUrl = this.resolveImagenUrl(url);
  }

  onArchivoImagenSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      Swal.fire('Archivo inválido', 'Por favor selecciona una imagen (JPG, PNG o WebP).', 'warning');
      input.value = '';
      return;
    }

    this.procesandoImagen = true;
    this.imagenPreviewError = false;

    this.comprimirImagen(file, 360, 0.82)
      .then((compressedFile) => {
        this.imagenArchivoComprimido = compressedFile;
        this.imagenPreviewUrl = URL.createObjectURL(compressedFile);
        const kb = Math.max(1, Math.round(compressedFile.size / 1024));
        this.imagenInfoPeso = `${kb} KB (optimizada para POS)`;
        this.procesandoImagen = false;
      })
      .catch((err) => {
        console.error('Error al comprimir imagen:', err);
        this.procesandoImagen = false;
        Swal.fire('Error', 'No se pudo procesar la imagen seleccionada.', 'error');
      });
  }

  private comprimirImagen(file: File, maxSize: number, quality: number): Promise<File> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagen no válida'));
        img.onload = () => {
          let width = img.width;
          let height = img.height;

          if (width > maxSize || height > maxSize) {
            if (width >= height) {
              height = Math.round((height * maxSize) / width);
              width = maxSize;
            } else {
              width = Math.round((width * maxSize) / height);
              height = maxSize;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('No se pudo inicializar canvas'));
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              if (blob) {
                const mime = blob.type || 'image/webp';
                const ext = mime === 'image/webp' ? 'webp' : 'jpg';
                const baseName = file.name.replace(/\.[^.]+$/, '') || 'producto';
                resolve(new File([blob], `${baseName}.${ext}`, { type: mime }));
              } else {
                // Fallback a JPEG si WebP no está soportado
                canvas.toBlob(
                  (jpegBlob) => {
                    if (!jpegBlob) {
                      reject(new Error('Error al generar miniatura'));
                      return;
                    }
                    const baseName = file.name.replace(/\.[^.]+$/, '') || 'producto';
                    resolve(new File([jpegBlob], `${baseName}.jpg`, { type: 'image/jpeg' }));
                  },
                  'image/jpeg',
                  quality
                );
              }
            },
            'image/webp',
            quality
          );
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  }

  nuevoProducto() {
    const producto = {
      id: null,
      nombre: null,
      descripcion: '',
      codigo: null,
      unidad_medida: 'Pza',
      inventariar: false,
      se_vende: true,
      se_compra: true,
      idSeccion: 1,
      idCategoria: typeof this.categoriaFiltroId === 'number' ? this.categoriaFiltroId : null,
      clave_sat: '90101501',
      clave_unidad_sat: '',
      objeto_imp: '02'
    };
    this.formProd.setValue(producto);
    this.resetImagenState();
  }

  setEditar(prod: any) {
    const producto = {
      id: prod.id,
      nombre: prod.nombre,
      descripcion: prod.descripcion || '',
      codigo: prod.codigo,
      unidad_medida: prod.unidad_medida || 'Pza',
      inventariar: prod.inventariar,
      se_vende: prod.se_vende,
      se_compra: prod.se_compra,
      idSeccion: prod.idSeccion ? Number(prod.idSeccion) : 0,
      idCategoria: prod.idCategoria ? Number(prod.idCategoria) : null,
      clave_sat: prod.clave_sat || '90101501',
      clave_unidad_sat: prod.clave_unidad_sat || '',
      objeto_imp: prod.objeto_imp || '02'
    };
    this.formProd.setValue(producto);
    this.resetImagenState();

    if (prod.imagen && typeof prod.imagen === 'string' && prod.imagen.trim() !== '') {
      const img = prod.imagen.trim();
      if (/^https?:\/\//i.test(img)) {
        this.imagenTipo = 'url';
        this.imagenUrlInput = img;
        this.imagenPreviewUrl = this.resolveImagenUrl(img);
      } else {
        this.imagenTipo = 'servidor';
        this.imagenActualServidor = img;
        this.imagenPreviewUrl = this.resolveImagenUrl(img);
      }
    }
  }

  cargarPreciosData(idProducto: any, producto: string) {
    const defaultSucursalId = typeof window !== 'undefined' ? parseInt(localStorage.getItem('idSucursal') || '0') : 0;
    this.formPrecio.patchValue({ idSucursal: defaultSucursalId, idProducto: idProducto, nombre: producto });
    this.getSucursales();
    this.getPrecioProducto();
  }

  cargarInventariosData(idProducto: any, producto: string) {
    const defaultSucursalId = typeof window !== 'undefined' ? parseInt(localStorage.getItem('idSucursal') || '0') : 0;
    this.getSucursales();
    this.formInventario.patchValue({ 
      idSucursal: defaultSucursalId, 
      idProducto: idProducto, 
      nombre: producto,
      cantidad: 0,
      stock_minimo: 0
    });
    this.getInventarioProducto();
  }

  changeSucursalPrecio() {
    this.getPrecioProducto();
  }

  changeSucursalInventario() {
    this.getInventarioProducto();
  }

  sucursalPrecioManejaIva: boolean = false;
  aplicandoIvaMasivo: boolean = false;

  get previewIvaPrecio(): { base: number; iva: number; total: number; pct: number } {
    const precio = Math.max(0, Number(this.formPrecio.get('precio')?.value) || 0);
    const aplica = !!this.formPrecio.get('aplica_iva')?.value;
    const incluido = !!this.formPrecio.get('iva_incluido')?.value;
    const pct = Math.max(0, Math.min(100, Number(this.formPrecio.get('porcentaje_iva')?.value) || 0));

    if (!aplica || pct <= 0) {
      return { base: precio, iva: 0, total: precio, pct };
    }
    const tasa = pct / 100;
    if (incluido) {
      const base = precio / (1 + tasa);
      return { base, iva: precio - base, total: precio, pct };
    }
    const iva = precio * tasa;
    return { base: precio, iva, total: precio + iva, pct };
  }

  getPrecioProducto() {
    const precioData = this.formPrecio.value;
    this.precioService.getPrecioProducto(precioData.idSucursal, precioData.idProducto).subscribe({
      next: (data: any) => {
        if (data.success && data.data) {
          this.sucursalPrecioManejaIva = !!data.data.sucursal_maneja_iva;
          this.formPrecio.patchValue({
            precio: data.data.precio ?? 0,
            aplica_iva: !!data.data.aplica_iva,
            iva_incluido: data.data.iva_incluido !== false && data.data.iva_incluido !== 0,
            porcentaje_iva: data.data.porcentaje_iva !== null && data.data.porcentaje_iva !== undefined ? Number(data.data.porcentaje_iva) : 16
          });
        } else {
          Swal.fire({
            icon: "error",
            title: "Error al listar",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        Swal.fire({
          icon: "error",
          title: "Error al listar",
          showConfirmButton: false,
          timer: 1500
        });
        console.log(err);
      },
    });
  }

  aplicarIvaATodosSucursal(): void {
    const v = this.formPrecio.value;
    const idSucursal = Number(v.idSucursal) || 0;
    if (!idSucursal) return;

    const sucObj = (this.sucursales || []).find((s: any) => Number(s.idSucursal) === idSucursal);
    const nombreSuc = sucObj?.sucursal || `Sucursal #${idSucursal}`;
    const aplica = !!v.aplica_iva;
    const incluido = !!v.iva_incluido;
    const pct = Math.max(0, Math.min(100, Number(v.porcentaje_iva) || 16));

    const resumen = aplica
      ? `<strong>Con IVA ${pct}%</strong> (${incluido ? 'Precio final incluye IVA' : 'Sumar IVA al precio final'})`
      : '<strong>Sin IVA</strong>';

    Swal.fire({
      title: '¿Aplicar a todos los productos?',
      html: `Se actualizará la configuración de IVA a ${resumen} para <strong>todos los productos</strong> de <strong>${nombreSuc}</strong> (los precios individuales no cambian).`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#0b1e3d',
      confirmButtonText: 'Sí, aplicar a todos',
      cancelButtonText: 'Cancelar'
    }).then((r) => {
      if (!r.isConfirmed) return;
      this.aplicandoIvaMasivo = true;
      this.precioService.aplicarIvaMasivo(idSucursal, {
        aplica_iva: aplica,
        iva_incluido: incluido,
        porcentaje_iva: pct
      }).subscribe({
        next: (res: any) => {
          this.aplicandoIvaMasivo = false;
          if (res && res.success) {
            Swal.fire({
              icon: 'success',
              title: 'Aplicado correctamente',
              text: res.message,
              showConfirmButton: false,
              timer: 1900
            });
            this.listarProductos();
          } else {
            Swal.fire('Atención', res?.message || 'No se pudo aplicar.', 'warning');
          }
        },
        error: (err) => {
          this.aplicandoIvaMasivo = false;
          Swal.fire('Error', err?.error?.message || 'Error al aplicar configuración masiva.', 'error');
        }
      });
    });
  }

  modificarPrecio() {
    const precioData = this.formPrecio.value;
    this.precioService.setPreciosSucursal(precioData).subscribe({
      next: (data: any) => {
        if (data.success) {
          Swal.fire({
            icon: "success",
            title: "Guardado",
            showConfirmButton: false,
            timer: 1500
          });
          this.listarProductos();
        } else {
          Swal.fire({
            icon: "error",
            title: "Error al guardar",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        Swal.fire({
          icon: "error",
          title: "Error al guardar",
          showConfirmButton: false,
          timer: 1500
        });
        console.log(err);
      },
    });
  }

  getInventarioProducto() {
    const inventarioData = this.formInventario.value;
    this.productoService.getInventarioProducto(inventarioData.idProducto, inventarioData.idSucursal).subscribe({
      next: (data: any) => {
        if (data.success) {
          this.formInventario.patchValue({ 
            cantidad: data.data.cantidad,
            stock_minimo: data.data.stock_minimo ?? 0
          });
        } else {
          Swal.fire({
            icon: "error",
            title: "Error al listar",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        Swal.fire({
          icon: "error",
          title: "Error al listar",
          showConfirmButton: false,
          timer: 1500
        });
        console.log(err);
      },
    });
  }

  modificarInventario() {
    const inventarioData = this.formInventario.value;
    this.productoService.setInventarioProducto(inventarioData).subscribe({
      next: (data: any) => {
        if (data.success) {
          Swal.fire({
            icon: "success",
            title: "Guardado",
            showConfirmButton: false,
            timer: 1500
          });
        } else {
          Swal.fire({
            icon: "error",
            title: "Error al guardar",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        Swal.fire({
          icon: "error",
          title: "Error al guardar",
          showConfirmButton: false,
          timer: 1500
        });
        console.log(err);
      },
    });
  }

  onSubmit() {
    if (this.procesandoImagen) {
      return;
    }

    const dataProd: any = { ...this.formProd.value };
    if (dataProd.codigo == null) {
      dataProd.codigo = '';
    }

    if (this.imagenTipo === 'url') {
      const url = (this.imagenUrlInput || '').trim();
      if (url && !/^https?:\/\/.+/i.test(url)) {
        Swal.fire('URL inválida', 'La URL de la imagen debe comenzar con http:// o https://', 'warning');
        return;
      }
      dataProd.imagen_tipo = url ? 'url' : 'ninguna';
      dataProd.imagen_url = url;
    } else if (this.imagenTipo === 'servidor') {
      dataProd.imagen_tipo = 'servidor';
    } else {
      dataProd.imagen_tipo = 'ninguna';
    }

    const esCreacion = !dataProd.id;

    this.productoService.guardarProducto(dataProd, this.imagenArchivoComprimido).subscribe({
      next: (data: any) => {
        if (data.success) {
          Swal.fire({
            icon: "success",
            title: "Guardado",
            showConfirmButton: false,
            timer: 1500
          });
          this.listarProductos();
          if (esCreacion) {
            const closeBtn = document.querySelector('#productosModal [data-bs-dismiss="modal"]') as HTMLElement | null;
            closeBtn?.click();
            this.nuevoProducto();
          }
        } else {
          Swal.fire({
            icon: "error",
            title: "No se pudo guardar",
            text: data.message || (data.indice ? 'El código del producto ya existe.' : 'Ocurrió un error al guardar el producto.')
          });
        }
      },
      error: (err) => {
        Swal.fire({
          icon: "error",
          title: "Error al guardar",
          showConfirmButton: false,
          timer: 1500
        });
        console.log(err);
      },
    });
  }


  cargarComponentes(producto: any) {
    this.productoSeleccionado = producto;
    this.productoService.getComponentesProducto(producto.id).subscribe({
      next: (data: any) => {
        if (data.success) {
          this.componentes = data.data;
          let idComponentesActuales = this.componentes.map(c => c.idProducto);
          this.productosComponentes = this.productos.filter(componente =>
          componente.inventariar == 1 
          && componente.id != producto.id 
          && !idComponentesActuales.includes(componente.id));
          console.log(this.productosComponentes);
          
        } else {
          Swal.fire({
            icon: "error",
            title: "Error al listar",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        Swal.fire({
          icon: "error",
          title: "Error al listar",
          showConfirmButton: false,
          timer: 1500
        });
        console.log(err);
      },
    });
  }

  customSearch(term: string, item: any) {
    term = term.toLowerCase();

    const codigoMatch = item.codigo && item.codigo.toLowerCase().includes(term);
    const nombreMatch = item.nombre.toLowerCase().includes(term);
    
    return nombreMatch || codigoMatch;
  }

  agregarComponente(){
    let componente = {
      producto_id: this.productoSeleccionado.id,
      componente_id: this.idComponente,
      cantidad: this.cantidadComponente
    }
    this.productoService.guardarComponentesProducto(componente).subscribe({
      next: (data: any) => {
        if (data.success) {
          this.idComponente = null;
          this.cantidadComponente = 1;
          this.cargarComponentes(this.productoSeleccionado);
        } else {
          Swal.fire({
            icon: "error",
            title: "Error al guardar",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        console.log(err);
        Swal.fire({
            icon: "error",
            title: "Error al guardar",
            showConfirmButton: false,
            timer: 1500
          });
      },
    });
  }

  eliminarComponente(componente: any){

    Swal.fire({
      title: "Eliminar componente " + componente.producto,
      icon: "info",
      showCancelButton: true,
      confirmButtonColor: "#90a1b1ff",
      cancelButtonColor: "#d33",
      confirmButtonText: "Confirmar",
      cancelButtonText: "Cancelar"
    }).then((result) => {
      if (result.isConfirmed) {
        this.productoService.deleteComponentesProducto(componente.id).subscribe({
          next: (data: any) => {
            if (data.success) {
              this.cargarComponentes(this.productoSeleccionado);
            } else {
              Swal.fire({
                icon: "error",
                title: "Error al eliminar",
                showConfirmButton: false,
                timer: 1500
              });
            }
          },
          error: (err) => {
            console.log(err);
            Swal.fire({
                icon: "error",
                title: "Error al eliminar",
                showConfirmButton: false,
                timer: 1500
              });
          },
        });
      }
    });
  }

  abrirModalConfig(producto: any) {
    this.cargarComponentes(producto);
    this.cargarReceta(producto);
  }

  cargarReceta(producto: any) {
    this.productoSeleccionado = producto;
    this.productoService.getRecetaProducto(producto.id).subscribe({
      next: (data: any) => {
        if (data.success) {
          this.receta = data.data;
          let idIngredientesActuales = this.receta.map(r => r.idProducto);
          this.productosReceta = this.productos.filter(ingrediente =>
            ingrediente.inventariar == 1 
            && ingrediente.id != producto.id 
            && !idIngredientesActuales.includes(ingrediente.id)
          );
        } else {
          Swal.fire({
            icon: "error",
            title: "Error al listar receta",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        console.error(err);
        Swal.fire({
          icon: "error",
          title: "Error al listar receta",
          showConfirmButton: false,
          timer: 1500
        });
      }
    });
  }

  agregarIngrediente() {
    let ingrediente = {
      producto_id: this.productoSeleccionado.id,
      ingrediente_id: this.idIngrediente,
      cantidad: this.cantidadIngrediente
    };
    this.productoService.guardarRecetaProducto(ingrediente).subscribe({
      next: (data: any) => {
        if (data.success) {
          this.idIngrediente = null;
          this.cantidadIngrediente = 1;
          this.cargarReceta(this.productoSeleccionado);
        } else {
          Swal.fire({
            icon: "error",
            title: data.message || "Error al guardar ingrediente",
            showConfirmButton: false,
            timer: 1500
          });
        }
      },
      error: (err) => {
        console.error(err);
        Swal.fire({
          icon: "error",
          title: "Error al guardar ingrediente",
          showConfirmButton: false,
          timer: 1500
        });
      }
    });
  }

  eliminarIngrediente(ingrediente: any) {
    Swal.fire({
      title: "Eliminar ingrediente " + ingrediente.producto,
      icon: "info",
      showCancelButton: true,
      confirmButtonColor: "#90a1b1ff",
      cancelButtonColor: "#d33",
      confirmButtonText: "Confirmar",
      cancelButtonText: "Cancelar"
    }).then((result) => {
      if (result.isConfirmed) {
        this.productoService.deleteRecetaProducto(ingrediente.id).subscribe({
          next: (data: any) => {
            if (data.success) {
              this.cargarReceta(this.productoSeleccionado);
            } else {
              Swal.fire({
                icon: "error",
                title: "Error al eliminar ingrediente",
                showConfirmButton: false,
                timer: 1500
              });
            }
          },
          error: (err) => {
            console.error(err);
            Swal.fire({
              icon: "error",
              title: "Error al eliminar ingrediente",
              showConfirmButton: false,
              timer: 1500
            });
          }
        });
      }
    });
  }

  getUnidadMedidaComponente(): string {
    const prod = this.productos.find(p => p.id == this.idComponente);
    return prod ? prod.unidad_medida : '';
  }

  getUnidadMedidaIngrediente(): string {
    const prod = this.productos.find(p => p.id == this.idIngrediente);
    return prod ? prod.unidad_medida : '';
  }

  // ---------------------------------------------------------------------------
  // Carga masiva de productos desde Excel (.xlsx / .csv)
  // ---------------------------------------------------------------------------

  abrirModalImportarExcel(): void {
    this.limpiarImportacionExcel();
  }

  limpiarImportacionExcel(): void {
    this.excelArchivo = null;
    this.excelPreviewData = null;
    this.excelAnalizando = false;
    this.excelImportando = false;
    if (this.inputExcelFile?.nativeElement) {
      this.inputExcelFile.nativeElement.value = '';
    }
  }

  descargarPlantillaExcel(): void {
    if (this.excelDescargandoPlantilla) return;
    this.excelDescargandoPlantilla = true;

    this.productoService.descargarPlantillaExcel().subscribe({
      next: (res) => {
        this.excelDescargandoPlantilla = false;
        const blob = res.body;
        if (!blob) {
          Swal.fire('Error', 'No se pudo descargar la plantilla.', 'error');
          return;
        }
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Plantilla_Productos_POSComandex.xlsx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => window.URL.revokeObjectURL(url), 1500);
      },
      error: (err) => {
        this.excelDescargandoPlantilla = false;
        console.error('Error al descargar plantilla Excel:', err);
        Swal.fire('Error', 'No se pudo generar la plantilla de Excel.', 'error');
      }
    });
  }

  onArchivoExcelSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'xlsx' && ext !== 'csv') {
      Swal.fire('Formato inválido', 'Por favor selecciona un archivo Excel (.xlsx) o CSV (.csv).', 'warning');
      input.value = '';
      return;
    }

    this.excelArchivo = file;
    this.previsualizarExcel();
  }

  onCambioModoDuplicadosExcel(): void {
    if (this.excelArchivo) {
      this.previsualizarExcel();
    }
  }

  previsualizarExcel(): void {
    if (!this.excelArchivo) return;
    this.excelAnalizando = true;
    this.excelPreviewData = null;

    this.productoService.importarExcelProductos(this.excelArchivo, true, this.excelModoDuplicados).subscribe({
      next: (res: any) => {
        this.excelAnalizando = false;
        if (res && res.success && res.data) {
          this.excelPreviewData = res.data;
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo analizar el archivo Excel.', 'warning');
          this.limpiarImportacionExcel();
        }
      },
      error: (err) => {
        this.excelAnalizando = false;
        console.error('Error al previsualizar Excel:', err);
        Swal.fire('Error al leer Excel', err?.error?.message || 'No se pudo procesar el archivo.', 'error');
        this.limpiarImportacionExcel();
      }
    });
  }

  get cantidadAccionableExcel(): number {
    if (!this.excelPreviewData) return 0;
    const nuevos = this.excelPreviewData.resumen.nuevos || 0;
    const duplicados = this.excelPreviewData.resumen.duplicados || 0;
    return this.excelModoDuplicados === 'actualizar' ? (nuevos + duplicados) : nuevos;
  }

  confirmarImportacionExcel(): void {
    if (!this.excelArchivo || !this.excelPreviewData || this.excelImportando) return;
    if (this.cantidadAccionableExcel === 0) {
      Swal.fire('Sin cambios por aplicar', 'No hay productos nuevos ni actualizables en el archivo.', 'info');
      return;
    }

    this.excelImportando = true;
    this.productoService.importarExcelProductos(this.excelArchivo, false, this.excelModoDuplicados).subscribe({
      next: (res: any) => {
        this.excelImportando = false;
        if (res && res.success && res.data) {
          const d = res.data;
          document.getElementById('btnCerrarImportarExcelModal')?.click();
          this.limpiarImportacionExcel();
          this.cargarCategorias();
          this.listarProductos();

          Swal.fire({
            icon: 'success',
            title: 'Importación completada',
            html: `
              <div class="text-start small">
                • Productos creados: <strong>${d.creados}</strong><br>
                ${d.actualizados > 0 ? `• Productos actualizados: <strong>${d.actualizados}</strong><br>` : ''}
                ${d.omitidos > 0 ? `• Duplicados omitidos: <strong>${d.omitidos}</strong><br>` : ''}
                ${d.errores > 0 ? `• Filas con error omitidas: <strong>${d.errores}</strong><br>` : ''}
                • Aplicado a <strong>${d.sucursales_count}</strong> ${d.sucursales_count === 1 ? 'sucursal' : 'sucursales'}.
              </div>
            `,
            confirmButtonColor: '#0b1e3d'
          });
        } else {
          Swal.fire('Atención', res?.message || 'No se pudo completar la importación.', 'warning');
        }
      },
      error: (err) => {
        this.excelImportando = false;
        console.error('Error al importar Excel:', err);
        Swal.fire('Error', err?.error?.message || 'Ocurrió un error durante la importación.', 'error');
      }
    });
  }
}
