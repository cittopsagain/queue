import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, ToastController, LoadingController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { SettingsService, PrinterType, PrinterSettings } from '../../services/settings.service';
import { BluetoothPrintService } from '../../services/bluetooth-print.service';
import {QueueResponse, QueueService} from '../../services/queue.service';
import { DeviceDetectionService } from '../../services/device-detection.service';
import { Router } from '@angular/router';
import { Device } from '@capacitor/device';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule, MatIconModule],
  templateUrl: './admin-settings.component.html',
  styleUrls: ['./admin-settings.component.scss'],
})
export class AdminSettingsComponent implements OnInit {
  settings: PrinterSettings = {
    type: 'bluetooth'
  };
  bluetoothDevices: any[] = [];
  isScanning = false;
  isDesktop = false;
  deviceId = '';
  apiResponse: string | null = null;

  constructor(
    private settingsService: SettingsService,
    private printService: BluetoothPrintService,
    private queueService: QueueService,
    private deviceDetection: DeviceDetectionService,
    private toastController: ToastController,
    private loadingController: LoadingController,
    private router: Router
  ) {}

  async ngOnInit() {
    const id = await Device.getId();
    this.deviceId = id.identifier;
    this.settings = await this.settingsService.getSettings();
    this.isDesktop = await this.deviceDetection.isDesktopPC();

    // On Desktop, if type is bluetooth, it might be better to switch to serial
    if (this.isDesktop && this.settings.type === 'bluetooth') {
       // but we let user choose
    }

    if (this.settings.type === 'bluetooth' && !this.isDesktop) {
      this.scanDevices();
    }
  }

  async scanDevices() {
    if (this.isDesktop && this.settings.type === 'bluetooth') {
       // Bluetooth scanning via Cordova doesn't work on Desktop
       return;
    }

    this.isScanning = true;
    try {
      this.bluetoothDevices = await this.printService.listDevices();
    } catch (error: any) {
      console.error('Scan error:', error);
      const message = error?.message || error || 'Could not find Bluetooth devices. Make sure Bluetooth is on and permissions are granted.';
      const toast = await this.toastController.create({
        message: message,
        duration: 4000,
        color: 'danger',
        buttons: [
          {
            text: 'OK',
            role: 'cancel'
          }
        ]
      });
      await toast.present();
    } finally {
      this.isScanning = false;
    }
  }

  async connectSerial() {
    const loading = await this.loadingController.create({
      message: 'Opening Serial Port...',
    });
    await loading.present();

    try {
      await this.printService.connect(''); // Connect triggers port picker on Desktop
      this.settings.name = 'Web Serial Printer';
      this.settings.address = 'web-serial';

      const toast = await this.toastController.create({
        message: 'Serial port connected',
        duration: 2000,
        color: 'success'
      });
      await toast.present();
    } catch (error) {
      const toast = await this.toastController.create({
        message: 'Failed to connect: ' + error,
        duration: 2000,
        color: 'danger'
      });
      await toast.present();
    } finally {
      await loading.dismiss();
    }
  }

  async selectBluetoothDevice(device: any) {
    this.settings.address = device.address || device.id;
    this.settings.name = device.name;

    // Optional: Test connection
    const loading = await this.loadingController.create({
      message: 'Connecting to ' + device.name + '...',
      duration: 5000
    });
    await loading.present();

    try {
      await this.printService.connect(this.settings.address!);
      const toast = await this.toastController.create({
        message: 'Connected to ' + device.name,
        duration: 2000,
        color: 'success'
      });
      await toast.present();
    } catch (error) {
      const toast = await this.toastController.create({
        message: 'Failed to connect: ' + error,
        duration: 2000,
        color: 'danger'
      });
      await toast.present();
    } finally {
      await loading.dismiss();
    }
  }

  async testPrint() {
    const loading = await this.loadingController.create({
      message: 'Printing test ticket...',
    });
    await loading.present();

    try {
      const mockData: QueueResponse = {
        message: '',
        statusCode: 0,
        data: {
          queueNumber: 'T-01',
          queueId: 0,
          service: 'Test Service',
          deviceId: '123456789',
          createdAt: '',
          queueDate: '',
          requestSignature: ''
        }
      };

      await this.printService.printQueueTicket('Test Service', mockData);
      const toast = await this.toastController.create({
        message: 'Test print sent',
        duration: 2000,
        color: 'success'
      });
      await toast.present();
    } catch (error) {
      const toast = await this.toastController.create({
        message: 'Print failed: ' + error,
        duration: 2000,
        color: 'danger'
      });
      await toast.present();
    } finally {
      await loading.dismiss();
    }
  }

  async testApiConnection() {
    const loading = await this.loadingController.create({
      message: 'Testing API connection...',
    });
    await loading.present();

    this.queueService.testConnection().subscribe({
      next: async (res) => {
        await loading.dismiss();

        // Handle the response - it could be a list or a string based on the backend
        if (Array.isArray(res) && res.length > 0) {
          this.apiResponse = res[0];
        } else if (typeof res === 'string') {
          this.apiResponse = res;
        } else {
          this.apiResponse = 'Connected successfully';
        }

        const toast = await this.toastController.create({
          message: 'API Connection successful! (' + (this.apiResponse || 'Connected') + ')',
          duration: 3000,
          color: 'success'
        });
        await toast.present();
      },
      error: async (err) => {
        await loading.dismiss();
        this.apiResponse = null;
        console.error('API Test failed:', err);
        let msg = 'Connection failed';
        if (err.status === 0) msg += ': Server unreachable (check IP/Network)';
        else if (err.status) msg += `: HTTP ${err.status}`;

        const toast = await this.toastController.create({
          message: msg,
          duration: 5000,
          color: 'danger',
          buttons: [{ text: 'OK' }]
        });
        await toast.present();
      }
    });
  }

  async save() {
    console.log('AdminSettings: Explicit save called');
    await this.settingsService.saveSettings(this.settings);
    // Reload from service to confirm it was saved correctly
    this.settings = await this.settingsService.getSettings();
    console.log('AdminSettings: Settings reloaded from storage after explicit save:', JSON.stringify(this.settings));

    const toast = await this.toastController.create({
      message: 'Settings saved successfully',
      duration: 2000,
      color: 'success'
    });
    await toast.present();
  }

  goBack() {
    this.router.navigate(['/generate']);
  }
}
