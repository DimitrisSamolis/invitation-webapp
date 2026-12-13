import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Guest, RsvpRequest, RsvpResult } from '../models/models';

@Injectable({
  providedIn: 'root'
})
export class GuestService {
  private apiUrl = `${environment.apiUrl}/guests`;

  constructor(private http: HttpClient) { }

  getAll(): Observable<Guest[]> {
    return this.http.get<Guest[]>(this.apiUrl);
  }

  getByInvitation(invitationId: string): Observable<Guest[]> {
    return this.http.get<Guest[]>(`${this.apiUrl}/invitation/${invitationId}`);
  }

  getById(id: string): Observable<Guest> {
    return this.http.get<Guest>(`${this.apiUrl}/${id}`);
  }

  create(guest: Guest): Observable<Guest> {
    return this.http.post<Guest>(this.apiUrl, guest);
  }

  update(id: string, guest: Partial<Guest>): Observable<Guest> {
    return this.http.put<Guest>(`${this.apiUrl}/${id}`, guest);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  submitRsvp(invitationId: string, data: RsvpRequest): Observable<RsvpResult> {
    return this.http.post<RsvpResult>(`${this.apiUrl}/rsvp/${invitationId}`, data);
  }

  /** Load the guest's own earlier answer using the secret saved in this browser */
  lookupRsvp(invitationId: string, guestId: string, editToken: string): Observable<Guest> {
    return this.http.post<Guest>(`${this.apiUrl}/rsvp/${invitationId}/lookup`, { guestId, editToken });
  }

  updateRsvpStatus(id: string, status: Guest['rsvpStatus']): Observable<Guest> {
    return this.http.patch<Guest>(`${this.apiUrl}/${id}/status`, { rsvpStatus: status });
  }
}
