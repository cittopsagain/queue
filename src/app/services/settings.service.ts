import { Injectable } from '@angular/core';

export type PrinterType = 'bluetooth' | 'usb' | 'serial';

export interface PrinterSettings {
  type: PrinterType;
  address?: string; // MAC for Bluetooth or Path for Serial
  name?: string;    // Display name
}

@Injectable({
  providedIn: 'root'
})
export class SettingsService {
  private readonly SETTINGS_KEY = 'printer_settings';

  constructor() {}

  getSettings(): PrinterSettings {
    const saved = localStorage.getItem(this.SETTINGS_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed;
      } catch (e) {
        console.error('Error parsing printer settings', e);
      }
    }
    // Default to Bluetooth
    return { type: 'bluetooth' };
  }

  saveSettings(settings: PrinterSettings) {
    localStorage.setItem(this.SETTINGS_KEY, JSON.stringify(settings));
  }
}
