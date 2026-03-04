import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, ToastController, LoadingController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { SettingsService, PrinterType, PrinterSettings } from '../../services/settings.service';
import { BluetoothPrintService } from '../../services/bluetooth-print.service';
import { DeviceDetectionService } from '../../services/device-detection.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule, MatIconModule],
  templateUrl: './admin-settings.component.html',
  styleUrls: ['./admin-settings.component.scss'],
})
export class AdminSettingsComponent implements OnInit {
  settings: PrinterSettings = { type: 'bluetooth' };
  bluetoothDevices: any[] = [];
  isScanning = false;
  isDesktop = false;

  constructor(
    private settingsService: SettingsService,
    private printService: BluetoothPrintService,
    private deviceDetection: DeviceDetectionService,
    private toastController: ToastController,
    private loadingController: LoadingController,
    private router: Router
  ) {}

  async ngOnInit() {
    this.settings = this.settingsService.getSettings();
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
    } catch (error) {
      console.error('Scan error:', error);
      const toast = await this.toastController.create({
        message: 'Could not find Bluetooth devices. Make sure Bluetooth is on.',
        duration: 2000,
        color: 'danger'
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

  save() {
    this.settingsService.saveSettings(this.settings);
    this.toastController.create({
      message: 'Settings saved successfully',
      duration: 2000,
      color: 'success'
    }).then(t => t.present());
  }

  goBack() {
    this.router.navigate(['/generate']);
  }
}
