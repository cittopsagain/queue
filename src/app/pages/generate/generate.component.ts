import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from "@angular/material/icon";
import { IonicModule } from '@ionic/angular';
import { BluetoothPrintService } from '../../services/bluetooth-print.service';
import { Router } from '@angular/router';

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
  private timeInterval: any;
  private headerClickCount = 0;
  private headerClickTimeout: any;

  constructor(
    private printService: BluetoothPrintService,
    private router: Router
  ) {}

  ngOnInit() {
    this.updateTime();
    this.timeInterval = setInterval(() => {
      this.updateTime();
    }, 1000);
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

    // Simulate backend call and ticket generation
    setTimeout(async () => {
      this.isProcessing = false;
      this.showSuccess = true;
      this.queueNumber = this.generateMockQueueNumber(service);

      // Attempt to print via bluetooth
      try {
        await this.printService.printQueueTicket(this.selectedServiceName, this.queueNumber);
      } catch (error) {
        console.error('Failed to print ticket:', error);
        // Optionally show an error toast to the user
      }

      // Auto-reset after 5 seconds
      setTimeout(() => {
        this.resetState();
      }, 5000);
    }, 1500);
  }

  private generateMockQueueNumber(service: string): string {
    const prefix = service.charAt(0).toUpperCase();
    const num = Math.floor(Math.random() * 99) + 1;
    return `${prefix}-${num.toString().padStart(2, '0')}`;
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
