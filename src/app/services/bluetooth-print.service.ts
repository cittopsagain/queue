import { Injectable } from '@angular/core';
import { SettingsService, PrinterSettings } from './settings.service';
import { DeviceDetectionService } from './device-detection.service';
import { BleClient, BluetoothLe } from '@capacitor-community/bluetooth-le';
import {QueueResponse} from "./queue.service";
import {environment} from "../../environments/environment";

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

    // Check and request permissions for Android 12+
    await this.checkBluetoothPermissions();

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
   * Check and request necessary Bluetooth permissions for Android 12+
   */
  private async checkBluetoothPermissions(): Promise<void> {
    const info = await this.deviceDetection.getDeviceInfo();
    // Only needed for Android
    if (info.platform !== 'android') return;

    try {
      // First initialize and request permissions via Capacitor Bluetooth LE plugin
      // This is necessary for Android 12+ (API level 31+)
      await BleClient.initialize({ androidNeverForLocation: true });
      console.log('Bluetooth LE initialized and permissions requested');

    } catch (e) {
      console.error('Error initializing Bluetooth LE / requesting permissions:', e);
    }

    // Still check if bluetooth is enabled using the serial plugin
    return new Promise((resolve, reject) => {
      if (!this.bluetooth) {
        resolve(); // Can't check enabled if plugin not there, but let listDevices handle it
        return;
      }

      this.bluetooth.isEnabled(() => {
        resolve();
      }, async () => {
        // Bluetooth might be disabled, or permissions missing.
        // Let's try to enable it which often triggers permission prompts.
        this.bluetooth.enable(() => {
          resolve();
        }, (err: any) => {
          reject('Bluetooth is not enabled or permission denied: ' + err);
        });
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

    // Check and request permissions
    await this.checkBluetoothPermissions();

    return new Promise((resolve, reject) => {
      if (!this.bluetooth) {
        reject('Bluetooth plugin not available');
        return;
      }
      this.bluetooth.connect(address, () => {
        console.log('Connected to printer');
        resolve();
      }, (error: any) => {
        console.error('Connection error:', error);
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
   * Check if bluetooth is currently connected
   */
  async isConnected(): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.bluetooth) {
        resolve(false);
        return;
      }
      this.bluetooth.isConnected(() => {
        resolve(true);
      }, () => {
        resolve(false);
      });
    });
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
  async printQueueTicket(serviceName: string, queueNumber: QueueResponse): Promise<void> {
    const settings = await this.settingsService.getSettings();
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
  private generateTicketData(serviceName: string, res: QueueResponse): string {
    let preRegistrationUrl = environment.preRegistrationUrl;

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
    data += CENTER + 'OBGYN' + LINE_FEED;
    data += '--------------------------------' + LINE_FEED;
    data += CENTER + 'Service: ' + BOLD_ON + serviceName.toUpperCase() + BOLD_OFF + LINE_FEED;
    data += CENTER + DOUBLE_SIZE + res.data.queueNumber + RESET_SIZE + LINE_FEED;
    data += '--------------------------------' + LINE_FEED;
    data += LEFT + 'Date: ' + dateStr + ' ' + timeStr + LINE_FEED;
    data += CENTER + 'Please wait for your turn.' + LINE_FEED;
    data += LINE_FEED;

    // QR Code for registration
    const qrData = preRegistrationUrl + '/' + res.data.queueNumber + '/' + res.data.queueId + '/' + res.data.service + '/' + res.data.deviceId + '/' + res.data.requestSignature;
    const store_len = qrData.length + 3;
    const pl = store_len % 256;
    const ph = Math.floor(store_len / 256);

    data += CENTER;
    // Initialize printer (optional but good practice)
    data += ESC + '@';
    data += CENTER;

    // QR Code for Xprinter / Standard ESC POS
    data += GS + '(k' + '\x03\x00\x31\x43\x03'; // Set module size to 3
    data += GS + '(k' + '\x03\x00\x31\x45\x30'; // Set error correction level to L
    data += GS + '(k' + String.fromCharCode(pl) + String.fromCharCode(ph) + '\x31\x50\x30' + qrData; // Store QR data
    data += GS + '(k' + '\x03\x00\x31\x51\x30'; // Print QR code
    data += LINE_FEED;
    data += CENTER + 'Please scan the QR code to' + LINE_FEED;
    data += CENTER + 'encode personal details' + LINE_FEED;

    // Cut paper (GS V 66 0) - Most Xprinters support this partial cut
    data += LINE_FEED + LINE_FEED + LINE_FEED;
    data += GS + 'V' + '\x42' + '\x00';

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
      // Connect to printer (or reuse existing connection)
      if (address) {
        const connected = await this.isConnected();
        if (!connected) {
          console.log('Printer not connected. Attempting to connect to:', address);
          await this.connect(address);
        }
      }

      // Send the print data
      await new Promise<void>((resolve, reject) => {
        this.bluetooth.write(data, () => {
          console.log('Print data sent successfully');
          resolve();
        }, (error: any) => {
          reject(error);
        });
      });

      // Wait a bit for data to finish sending before disconnecting
      // especially important for larger print jobs
      await new Promise(r => setTimeout(r, 500));

      // Disconnect to release the socket and prevent future "socket closed" errors
      console.log('Disconnecting from printer to release socket...');
      await this.disconnect();

    } catch (error) {
      console.error('Bluetooth Printing error:', error);
      // Ensure we attempt to disconnect even on error to clean up
      try {
        await this.disconnect();
      } catch (e) {
        // ignore disconnect error
      }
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
