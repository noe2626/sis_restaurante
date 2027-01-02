import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotificacionesPantallaService } from './notificaciones-pantalla.service';

describe('NotificacionesPantallaService (Alertas en Pantalla)', () => {
  let service: NotificacionesPantallaService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([])]
    });
    service = TestBed.inject(NotificacionesPantallaService);
    // Evitar emitir audio real durante la suite de pruebas
    spyOn<any>(service, 'reproducirTono').and.stub();
  });

  afterEach(() => {
    service.limpiarTodas();
    localStorage.clear();
  });

  it('muestra notificaciones y las cierra automáticamente tras su duración', fakeAsync(() => {
    let actuales: any[] = [];
    const sub = service.notificaciones$.subscribe((list) => (actuales = list));

    service.notificar({
      tipo: 'nueva_comanda',
      titulo: 'Nueva comanda',
      subtitulo: 'Mesa 2 · Cocina',
      duracionMs: 3000
    });

    expect(actuales.length).toBe(1);
    expect(actuales[0].titulo).toBe('Nueva comanda');

    tick(3000);
    expect(actuales.length).toBe(0);
    sub.unsubscribe();
  }));

  it('respeta el máximo de 4 tarjetas visibles simultáneamente', fakeAsync(() => {
    let actuales: any[] = [];
    const sub = service.notificaciones$.subscribe((list) => (actuales = list));

    for (let i = 1; i <= 6; i++) {
      service.notificar({
        tipo: 'comanda_lista',
        titulo: `Pedido #${i}`,
        subtitulo: 'Listo',
        duracionMs: 5000
      });
    }

    expect(actuales.length).toBe(4);
    expect(actuales[0].titulo).toBe('Pedido #6');
    expect(actuales[3].titulo).toBe('Pedido #3');

    tick(5000);
    expect(actuales.length).toBe(0);
    sub.unsubscribe();
  }));

  it('agrupa lotes mayores a 3 notificaciones en 2 tarjetas + 1 resumen y suena una sola vez', () => {
    let actuales: any[] = [];
    const sub = service.notificaciones$.subscribe((list) => (actuales = list));
    const alertaSpy = spyOn<any>(service, 'reproducirAlerta').and.stub();

    service.notificarLote([
      { tipo: 'nueva_comanda', titulo: 'C1', subtitulo: 'Mesa 1' },
      { tipo: 'nueva_comanda', titulo: 'C2', subtitulo: 'Mesa 2' },
      { tipo: 'nueva_comanda', titulo: 'C3', subtitulo: 'Mesa 3' },
      { tipo: 'nueva_comanda', titulo: 'C4', subtitulo: 'Mesa 4' },
      { tipo: 'nueva_comanda', titulo: 'C5', subtitulo: 'Mesa 5' }
    ]);

    expect(alertaSpy).toHaveBeenCalledTimes(1);
    expect(actuales.length).toBe(3);
    expect(actuales[0].titulo).toBe('C1');
    expect(actuales[1].titulo).toBe('C2');
    expect(actuales[2].titulo).toBe('+3 comandas nuevas más');

    sub.unsubscribe();
  });

  it('persiste el estado de silencio/sonido en localStorage', () => {
    expect(service.sonidoActivo).toBeTrue();

    const nuevo = service.toggleSonido();
    expect(nuevo).toBeFalse();
    expect(service.sonidoActivo).toBeFalse();
    expect(localStorage.getItem('pcx_alertas_sonido')).toBe('0');

    const reactivado = service.toggleSonido();
    expect(reactivado).toBeTrue();
    expect(localStorage.getItem('pcx_alertas_sonido')).toBe('1');
  });
});
