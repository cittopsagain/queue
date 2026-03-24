import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { from, Observable, throwError } from 'rxjs';
import { map, catchError, switchMap } from 'rxjs/operators';
import { CapacitorHttp, HttpResponse } from '@capacitor/core';

export interface QueueResponse {
  message: string;
  statusCode: number;
  data: {
    queueId: number;
    queueNumber: string;
    service: string;
    deviceId: string;
    createdAt: string | null;
    queueDate: string | null;
    requestSignature: string;
  };
}

import { SettingsService } from './settings.service';

import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class QueueService {
  constructor(private http: HttpClient, private settingsService: SettingsService) {}

  testConnection(): Observable<any> {
    const apiUrl = environment.apiUrl;
    console.log('Testing connection at URL:', apiUrl + '/test');

    return from(CapacitorHttp.get({ url: apiUrl + '/test' })).pipe(
      map((response: HttpResponse) => {
        if (response.status >= 200 && response.status < 300) {
          return response.data;
        }
        throw { status: response.status, message: `Server returned ${response.status}` };
      }),
      catchError(err => throwError(() => err))
    );
  }

  generateQueue(deviceId: string, service: string): Observable<QueueResponse> {
    const apiUrl = environment.apiUrl;
    if (!apiUrl) {
      return throwError(() => ({ message: 'API URL not configured' }));
    }

    console.log('Generating queue at URL:', apiUrl + '/generate');
    console.log('With data:', { deviceId, service });

    const options = {
      url: apiUrl + '/generate',
      headers: { 'Content-Type': 'application/json' },
      data: { deviceId, service },
    };

    return from(CapacitorHttp.post(options)).pipe(
      map((response: HttpResponse) => {
        console.log('Queue response:', response);
        if (response.status >= 200 && response.status < 300) {
          return response.data as QueueResponse;
        } else {
          console.error('Queue error response:', response);
          // Wrap error in a structure compatible with how it's used in GenerateComponent
          throw {
            status: response.status,
            error: response.data,
            message: (response.data && response.data.message) || `HTTP Error ${response.status}`
          };
        }
      }),
      catchError(err => {
        console.error('Queue request failed:', err);
        return throwError(() => err);
      })
    );
  }
}
