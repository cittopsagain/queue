import { Injectable } from '@angular/core';
import { Platform } from '@ionic/angular';
import { Device } from '@capacitor/device';

@Injectable({
  providedIn: 'root'
})
export class DeviceDetectionService {

  constructor(private platform: Platform) { }

  /**
   * Detect if the application is running on an Android Tablet.
   */
  async isAndroidTablet(): Promise<boolean> {
    const info = await Device.getInfo();
    // Device.getInfo().platform will be 'android' for Android Tablet
    const isAndroid = info.platform === 'android';
    // Ionic's platform.is('tablet') checks screen width or user agent patterns
    const isTablet = this.platform.is('tablet');

    return isAndroid && isTablet;
  }

  /**
   * Detect if the application is running on a Desktop (Ubuntu PC).
   */
  async isDesktopPC(): Promise<boolean> {
    const info = await Device.getInfo();
    // In Capacitor, "web" platform usually refers to Desktop/Browser environment.
    // info.operatingSystem may be 'linux' for Ubuntu.
    return info.platform === 'web' || this.platform.is('desktop');
  }

  /**
   * Get detailed platform info for debugging.
   */
  async getDeviceInfo() {
    const info = await Device.getInfo();
    const platforms = this.platform.platforms();

    return {
      model: info.model,
      operatingSystem: info.operatingSystem,
      platform: info.platform,
      isAndroid: this.platform.is('android'),
      isTablet: this.platform.is('tablet'),
      isDesktop: this.platform.is('desktop'),
      allPlatforms: platforms
    };
  }
}
