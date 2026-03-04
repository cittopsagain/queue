import { Injectable } from '@angular/core';
import { SettingsService, PrinterSettings } from './settings.service';
import { DeviceDetectionService } from './device-detection.service';

@Injectable({
  providedIn: 'root'
})
export class BluetoothPrintService {
  // Using cordova-plugin-bluetooth-serial (standard for Ionic/Cordova/Capacitor)
  // This is a common way to communicate with Bluetooth Thermal Printers (ESC/POS)

  private bluetooth: any;
  private usb: any; // Placeholder for USB functionality
  private serialPort: any; // For Web Serial API

  constructor(
    private settingsService: SettingsService,
    private deviceDetection: DeviceDetectionService
  ) {
    // BluetoothSerial is typically available on window.bluetoothSerial when the plugin is installed
    this.bluetooth = (window as any).bluetoothSerial;
    // For USB, some plugins like cordova-plugin-usbserial might be used
    this.usb = (window as any).usbSerial;
  }

  /**
   * Scan for available bluetooth devices
   */
  async listDevices(): Promise<any[]> {
    if (await this.deviceDetection.isDesktopPC()) {
      // On Desktop, we might want to use Web Serial API
      // Since we can't really "list" without permission, we return a placeholder or empty
      return [];
    }

    return new Promise((resolve, reject) => {
      if (!this.bluetooth) {
        reject('Bluetooth plugin not available');
        return;
      }
      this.bluetooth.list((devices: any[]) => {
        resolve(devices);
      }, (error: any) => {
        reject(error);
      });
    });
  }

  /**
   * Connect to a specific device by MAC address
   */
  async connect(address: string): Promise<void> {
    if (await this.deviceDetection.isDesktopPC()) {
      return this.connectWebSerial();
    }

    return new Promise((resolve, reject) => {
      if (!this.bluetooth) {
        reject('Bluetooth plugin not available');
        return;
      }
      this.bluetooth.connect(address, () => {
        console.log('Connected to printer');
        resolve();
      }, (error: any) => {
        reject(error);
      });
    });
  }

  /**
   * Connect using Web Serial API (for Ubuntu Desktop)
   */
  private async connectWebSerial(): Promise<void> {
    if (!('serial' in navigator)) {
      throw new Error('Web Serial API not supported in this browser. Use Chrome or Edge.');
    }

    try {
      // If a port is already selected, use it, otherwise request a new one
      if (!this.serialPort) {
        this.serialPort = await (navigator as any).serial.requestPort();
      }

      // Check if port is already open
      if (this.serialPort.readable || this.serialPort.writable) {
        console.log('Serial Port already open');
        return;
      }

      await this.serialPort.open({ baudRate: 9600 });
      console.log('Web Serial Port opened');
    } catch (error: any) {
      console.error('Web Serial connection error:', error);
      this.serialPort = null; // Reset on error so user can retry

      if (error.name === 'NetworkError') {
        throw new Error('Could not open serial port. On Ubuntu, ensure you have permissions (sudo usermod -a -G dialout $USER) and that no other application is using the port.');
      }
      throw error;
    }
  }

  /**
   * Disconnect from current device
   */
  async disconnect(): Promise<void> {
    if (this.serialPort) {
      try {
        await this.serialPort.close();
      } catch (e) {
        console.error('Error closing serial port:', e);
      }
      this.serialPort = null;
      return;
    }

    return new Promise((resolve) => {
      if (this.bluetooth) {
        this.bluetooth.disconnect(() => resolve(), () => resolve());
      } else {
        resolve();
      }
    });
  }

  /**
   * Print the queue ticket based on saved settings
   */
  async printQueueTicket(serviceName: string, queueNumber: string): Promise<void> {
    const settings = this.settingsService.getSettings();
    const data = this.generateTicketData(serviceName, queueNumber);

    if (settings.type === 'usb') {
      return this.printViaUsb(data);
    } else if (settings.type === 'serial' || (settings.type === 'bluetooth' && await this.deviceDetection.isDesktopPC())) {
      return this.printViaWebSerial(data);
    } else {
      // Default to bluetooth (Android)
      return this.printViaBluetooth(data, settings.address);
    }
  }

  /**
   * Helper to format ESC/POS ticket data
   */
  private generateTicketData(serviceName: string, queueNumber: string): string {
    // ESC/POS Commands
    const ESC = '\x1B';
    const GS = '\x1D';
    const LINE_FEED = '\x0A';

    // Formatting commands
    const CENTER = ESC + 'a' + '\x01';
    const LEFT = ESC + 'a' + '\x00';
    const BOLD_ON = ESC + 'E' + '\x01';
    const BOLD_OFF = ESC + 'E' + '\x00';
    const DOUBLE_SIZE = GS + '!' + '\x11'; // Double height and width
    const RESET_SIZE = GS + '!' + '\x00';

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit'
    });
    const timeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });

    let data = '';
    data += CENTER + BOLD_ON + 'DR. RUBY ROSE ROBLES' + BOLD_OFF + LINE_FEED;
    data += CENTER + 'OBGYN-SONOLOGIST' + LINE_FEED;
    data += '--------------------------------' + LINE_FEED;
    data += LINE_FEED;
    data += CENTER + 'Service:' + LINE_FEED;
    data += CENTER + BOLD_ON + serviceName.toUpperCase() + BOLD_OFF + LINE_FEED;
    data += LINE_FEED;
    data += CENTER + DOUBLE_SIZE + queueNumber + RESET_SIZE + LINE_FEED;
    data += LINE_FEED;
    data += '--------------------------------' + LINE_FEED;
    data += LEFT + 'Date: ' + dateStr + LINE_FEED;
    data += LEFT + 'Time: ' + timeStr + LINE_FEED;
    data += LINE_FEED;
    data += CENTER + 'Please wait for your turn.' + LINE_FEED;
    data += LINE_FEED + LINE_FEED + LINE_FEED + LINE_FEED; // Extra lines for paper cutting
    return data;
  }

  /**
   * Internal method to send via Bluetooth (Android)
   */
  private async printViaBluetooth(data: string, address?: string): Promise<void> {
    if (!this.bluetooth) {
      throw new Error('Bluetooth plugin not available');
    }

    try {
      // If we have an address, try to connect first if not already connected
      if (address) {
        await this.connect(address);
      }

      return new Promise((resolve, reject) => {
        this.bluetooth.write(data, () => {
          resolve();
        }, (error: any) => {
          reject(error);
        });
      });
    } catch (error) {
      console.error('Bluetooth Printing error:', error);
      throw error;
    }
  }

  /**
   * Internal method to send via Web Serial (Desktop)
   */
  private async printViaWebSerial(data: string): Promise<void> {
    try {
      if (!this.serialPort) {
        await this.connectWebSerial();
      }

      if (!this.serialPort || !this.serialPort.writable) {
        throw new Error('Serial port not writable. Please ensure the port is opened and available.');
      }

      const writer = this.serialPort.writable.getWriter();
      const encoder = new TextEncoder();
      await writer.write(encoder.encode(data));
      writer.releaseLock();
      console.log('Print data sent via Web Serial');
    } catch (error) {
      console.error('Web Serial Printing error:', error);
      // If there was an error, maybe the port is stale, clear it
      this.serialPort = null;
      throw error;
    }
  }

  /**
   * Internal method to send via USB
   */
  private async printViaUsb(data: string): Promise<void> {
    console.log('USB Printing requested with data:', data);

    if (!this.usb) {
      throw new Error('USB Printing plugin not configured. Please install a compatible USB serial plugin.');
    }

    return new Promise((resolve, reject) => {
      this.usb.write(data, () => {
        resolve();
      }, (error: any) => {
        reject(error);
      });
    });
  }
}
