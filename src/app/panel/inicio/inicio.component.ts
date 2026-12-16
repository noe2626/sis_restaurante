import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-inicio',
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.css'
})
export class InicioComponent implements OnInit, OnDestroy {
  isFullScreen: boolean = false;
  private navSub: Subscription | null = null;

  constructor(
    private router: Router,
    private activatedRoute: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.syncFullScreenState();
    this.navSub = this.router.events
      .pipe(filter((ev) => ev instanceof NavigationEnd))
      .subscribe(() => this.syncFullScreenState());
  }

  ngOnDestroy(): void {
    if (this.navSub) {
      this.navSub.unsubscribe();
    }
  }

  private syncFullScreenState(): void {
    let route: ActivatedRoute | null = this.activatedRoute;
    while (route && route.firstChild) {
      route = route.firstChild;
    }
    this.isFullScreen = Boolean(route?.snapshot?.data?.['fullScreen']);
  }
}
