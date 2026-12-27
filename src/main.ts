import "@angular/compiler";
import "zone.js";
import "./index.css";
import { provideZoneChangeDetection } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { AppComponent } from "./app/app.component";

bootstrapApplication(AppComponent, {
  providers: [provideZoneChangeDetection({ eventCoalescing: true })],
}).catch((err) => {
  console.error("Failed to bootstrap SakThai Angular application:", err);
});
