import { Component, OnInit } from '@angular/core';
import { DeviceDetectionService } from '../services/device-detection.service';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false,
})
export class HomePage implements OnInit {
  isTablet = false;
  isPC = false;
  deviceInfo: any = null;

  constructor(private deviceDetection: DeviceDetectionService) {}

  async ngOnInit() {
    this.isTablet = await this.deviceDetection.isAndroidTablet();
    this.isPC = await this.deviceDetection.isDesktopPC();
    this.deviceInfo = await this.deviceDetection.getDeviceInfo();

    console.log('Is Android Tablet?', this.isTablet);
    console.log('Is Desktop PC?', this.isPC);
    console.log('Detailed Device Info:', this.deviceInfo);
  }
}
