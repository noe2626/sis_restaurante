import { Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { ConfiguracionSistemaService } from './services/configuracion-sistema.service';
import { AsistenciaService } from './services/asistencia.service';
import { BloqueoPantallaService } from './services/bloqueo-pantalla.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'POSComandex';

  private storageListener = (ev: StorageEvent) => {
    if (ev.key === 'pcx_asistencia_ping') {
      this.asistenciaService.notificarActualizacion();
    } else if (ev.key === 'pcx_checador_token') {
      this.asistenciaService.verificarTerminalLocal().subscribe({ error: () => {} });
    }
  };

  constructor(
    private configService: ConfiguracionSistemaService,
    private asistenciaService: AsistenciaService,
    private bloqueoService: BloqueoPantallaService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.addEventListener('storage', this.storageListener);

      const params = new URLSearchParams(window.location.search || '');
      if (params.get('kiosco') === '1') {
        this.router.navigate(['/checador'], { replaceUrl: true });
      } else if (params.get('pos') === '1') {
        sessionStorage.setItem('pcx_pos_ventana_independiente', '1');
        this.router.navigate(['/ventas'], { replaceUrl: true });
      } else if (params.get('ventana') === '1') {
        sessionStorage.setItem('pcx_pos_ventana_independiente', '1');
      }

      this.configService.cargarConfiguracion().subscribe({
        error: () => {}
      });
      this.asistenciaService.verificarTerminalLocal().subscribe({
        error: () => {}
      });
      this.bloqueoService.inicializar();
    }
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.removeEventListener('storage', this.storageListener);
    }
  }
}
