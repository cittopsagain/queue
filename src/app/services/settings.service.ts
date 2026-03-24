import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { environment } from '../../environments/environment';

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

  async getSettings(): Promise<PrinterSettings> {
    console.log('SettingsService: getSettings called');
    // 1. Check for legacy localStorage data first (migration)
    const legacyValue = localStorage.getItem(this.SETTINGS_KEY);
    if (legacyValue) {
      console.log('SettingsService: Found legacy data in localStorage. Migrating to Preferences...');
      try {
        const parsed = JSON.parse(legacyValue);
        // Save to Preferences and then remove from localStorage
        await this.saveSettings(parsed);
        localStorage.removeItem(this.SETTINGS_KEY);
        console.log('SettingsService: Migration successful. Deleted from localStorage.');
        return parsed;
      } catch (e) {
        console.error('SettingsService: Error migrating legacy data', e);
        localStorage.removeItem(this.SETTINGS_KEY);
      }
    }

    // 2. Load from Capacitor Preferences
    try {
      const { value } = await Preferences.get({ key: this.SETTINGS_KEY });
      console.log('SettingsService: Loading settings from Preferences. Key:', this.SETTINGS_KEY, 'Value:', value);

      if (value) {
        const parsed = JSON.parse(value);
        console.log('SettingsService: Parsed settings:', parsed);
        return parsed;
      }
    } catch (e) {
      console.error('SettingsService: Error loading from Preferences', e);
    }

    // Default settings
    const defaultSettings: PrinterSettings = {
      type: 'bluetooth'
    };
    console.log('SettingsService: Returning default settings:', defaultSettings);
    return defaultSettings;
  }

  async saveSettings(settings: PrinterSettings): Promise<void> {
    console.log('SettingsService: saveSettings called with:', JSON.stringify(settings));

    try {
      // Explicitly remove the old key before setting to ensure no residue
      await Preferences.remove({ key: this.SETTINGS_KEY });
      console.log('SettingsService: Old settings removed from Preferences');

      await Preferences.set({
        key: this.SETTINGS_KEY,
        value: JSON.stringify(settings)
      });
      console.log('SettingsService: New settings saved to Preferences');

      // Also ensure it's gone from localStorage just in case an old build tries to read it
      localStorage.removeItem(this.SETTINGS_KEY);
      console.log('SettingsService: Ensure removed from localStorage');
    } catch (e) {
      console.error('SettingsService: Error saving settings', e);
      throw e;
    }
  }
}
