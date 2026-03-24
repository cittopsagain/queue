import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from "@angular/material/icon";
import { IonicModule, ToastController } from '@ionic/angular';
import { BluetoothPrintService } from '../../services/bluetooth-print.service';
import { QueueService } from '../../services/queue.service';
import { Router } from '@angular/router';
import { Device } from '@capacitor/device';

@Component({
  selector: 'app-generate',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    IonicModule
  ],
  templateUrl: './generate.component.html',
  styleUrl: './generate.component.scss'
})
export class GenerateComponent implements OnInit, OnDestroy {
  currentYear = new Date().getFullYear();
  currentDate = new Date();
  currentTime = '';
  isProcessing = false;
  showSuccess = false;
  selectedServiceName = '';
  queueNumber = '';
  private deviceId = '';
  private timeInterval: any;
  private headerClickCount = 0;
  private headerClickTimeout: any;

  constructor(
    private printService: BluetoothPrintService,
    private queueService: QueueService,
    private router: Router,
    private toastController: ToastController
  ) {}

  async ngOnInit() {
    this.updateTime();
    this.timeInterval = setInterval(() => {
      this.updateTime();
    }, 1000);

    const id = await Device.getId();
    this.deviceId = id.identifier;
  }

  ngOnDestroy() {
    if (this.timeInterval) {
      clearInterval(this.timeInterval);
    }
  }

  updateTime() {
    const now = new Date();
    this.currentTime = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  selectService(service: string) {
    if (this.isProcessing || this.showSuccess) return;

    this.isProcessing = true;
    this.selectedServiceName = service;

    this.queueService.generateQueue(this.deviceId, service).subscribe({
      next: async (res: any) => {
        this.isProcessing = false;
        this.showSuccess = true;
        this.queueNumber = res.data.queueNumber;

        // Attempt to print via bluetooth
        try {
          await this.printService.printQueueTicket(this.selectedServiceName, res);
        } catch (error: any) {
          console.error('Failed to print ticket:', error);
          const toast = await this.toastController.create({
            message: 'Failed to print ticket: ' + (error.message || error),
            duration: 3000,
            color: 'warning',
            position: 'bottom'
          });
          await toast.present();
        }

        // Auto-reset after 5 seconds
        setTimeout(() => {
          this.resetState();
        }, 5000);
      },
      error: async (err) => {
        console.error('Failed to generate queue:', err);
        this.isProcessing = false;

        let errorMessage = 'Service temporarily unavailable. Please try again.';

        if (err.error && typeof err.error.message === 'string') {
          try {
            // The error message might be in the format: "400 : \"{\"message\":\"...\"}\""
            const parts = err.error.message.split(' : ');
            if (parts.length > 1) {
              const jsonStr = parts.slice(1).join(' : ').replace(/^"|"$/g, '').replace(/\\"/g, '"');
              const parsed = JSON.parse(jsonStr);
              if (parsed && parsed.message) {
                errorMessage = parsed.message;
              }
            } else {
              errorMessage = err.error.message;
            }
          } catch (e) {
            errorMessage = err.error.message;
          }
        } else if (err.message) {
          errorMessage = err.message;
        }

        const toast = await this.toastController.create({
          message: errorMessage,
          duration: 3000,
          color: 'danger',
          position: 'bottom'
        });
        await toast.present();
      }
    });
  }

  resetState() {
    this.showSuccess = false;
    this.selectedServiceName = '';
    this.queueNumber = '';
  }

  onHeaderClick() {
    this.headerClickCount++;
    if (this.headerClickTimeout) {
      clearTimeout(this.headerClickTimeout);
    }

    if (this.headerClickCount >= 5) {
      this.headerClickCount = 0;
      this.router.navigate(['/admin-settings']);
    } else {
      this.headerClickTimeout = setTimeout(() => {
        this.headerClickCount = 0;
      }, 500);
    }
  }
}
