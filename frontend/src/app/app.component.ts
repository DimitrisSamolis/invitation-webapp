import { Component } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { filter } from 'rxjs/operators';
import { I18nService } from './i18n/i18n.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  title = 'Invitation Web App';
  isPublicRoute = false;

  constructor(private router: Router, private i18n: I18nService) {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      const wasPublic = this.isPublicRoute;
      // Hide header for invitation view and RSVP pages
      this.isPublicRoute = event.url.startsWith('/invitation/') || event.url.startsWith('/rsvp/');
      // Guest pages switch to the invitation's language; restore the creator's own choice on the way back
      if (wasPublic && !this.isPublicRoute) {
        this.i18n.restoreStored();
      }
    });
  }
}
