import { authService } from '../services/authService.js';
import { assetService } from '../services/assetService.js';
import { bookingService } from '../services/bookingService.js';

export class BookingView {
  constructor(options = {}) {
    this.user = authService.getCurrentUser();
    this.resources = [];
    this.selectedResourceId = '';
    this.bookings = [];
    
    // UI selections
    this.selectedDate = new Date().toISOString().split('T')[0];
    
    // Modal states
    this.isBookingModalOpen = !!options.openBookingModal;
    this.rescheduleBookingObj = null;
    this.isRescheduleModalOpen = false;
  }

  async loadData() {
    // Fetch assets flagged as sharedBookable
    const assets = await assetService.getAssets({ sharedBookable: true });
    this.resources = assets;
    
    if (this.resources.length > 0 && !this.selectedResourceId) {
      this.selectedResourceId = this.resources[0].id;
    }

    if (this.selectedResourceId) {
      this.bookings = await bookingService.getBookings(this.selectedResourceId);
    }
  }

  async render() {
    await this.loadData();

    // Resource selection list HTML
    const resourceListHtml = this.resources.map(r => `
      <div class="resource-item ${r.id === this.selectedResourceId ? 'active' : ''}" data-id="${r.id}">
        <div style="font-weight:600; font-size:0.95rem;">${r.name}</div>
        <div style="font-size:0.75rem; color:var(--text-secondary); margin-top:2px;">Tag: ${r.tag} • ${r.location}</div>
      </div>
    `).join('');

    // Filter bookings for the selected date
    const targetDateStr = this.selectedDate; // e.g. "2026-07-12"
    const activeBookings = this.bookings.filter(b => 
      b.status !== 'Cancelled' && 
      b.startTime.startsWith(targetDateStr)
    );

    // Build timeline hourly rows HTML (8:00 to 20:00)
    const startHour = 8;
    const endHour = 20;
    let hourRowsHtml = '';
    for (let h = startHour; h <= endHour; h++) {
      const displayHour = h > 12 ? `${h - 12}:00 PM` : h === 12 ? '12:00 PM' : `${h}:00 AM`;
      hourRowsHtml += `
        <div class="calendar-hour-row" data-hour="${h}">
          <div class="calendar-hour-label">${displayHour}</div>
          <div style="flex:1; height: 100%;"></div>
        </div>
      `;
    }

    // Build booking blocks overlay cards absolute positioned
    // 50px represents 1 hour row
    const bookingBlocksHtml = activeBookings.map(b => {
      const startTime = new Date(b.startTime);
      const endTime = new Date(b.endTime);
      
      const startLocalHour = startTime.getUTCHours() + (startTime.getUTCMinutes() / 60);
      const endLocalHour = endTime.getUTCHours() + (endTime.getUTCMinutes() / 60);

      // Check if inside our calendar window (8 to 20)
      if (startLocalHour >= startHour && startLocalHour <= endHour) {
        const topOffset = (startLocalHour - startHour) * 50; // 50px per hour
        const height = (endLocalHour - startLocalHour) * 50;
        
        const label = `${b.userName} (${b.resourceTag})`;
        const interval = `${this.formatTime(startTime)} - ${this.formatTime(endTime)}`;

        return `
          <div class="calendar-booking-slot" style="top: ${topOffset}px; height: ${height}px;" data-bid="${b.id}">
            <div style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${label}</div>
            <div style="font-size:0.75rem; color:var(--text-secondary); margin-top:2px;">${interval}</div>
            ${this.user.id === b.userId || ['Admin', 'Asset Manager'].includes(this.user.role) ? `
              <div style="display:flex; gap:6px; margin-top:6px;">
                <button class="btn btn-secondary btn-small btn-cancel-bkg" style="padding:2px 6px; font-size:0.7rem;" data-bid="${b.id}">Cancel</button>
                <button class="btn btn-primary btn-small btn-resched-bkg" style="padding:2px 6px; font-size:0.7rem; background:rgba(255,255,255,0.05);" data-bid="${b.id}">Reschedule</button>
              </div>
            ` : ''}
          </div>
        `;
      }
      return '';
    }).join('');

    const calendarHtml = `
      <div class="calendar-grid">
        <div class="calendar-header">
          <div style="display:flex; align-items:center; gap: 12px;">
            <button class="btn btn-secondary btn-small" id="btnPrevDay">◀</button>
            <input type="date" id="calendarDatePicker" class="form-control" style="width:160px; padding: 6px 12px;" value="${this.selectedDate}">
            <button class="btn btn-secondary btn-small" id="btnNextDay">▶</button>
          </div>
          <button class="btn btn-primary btn-small" id="btnOpenBookingModal">📅 Reserve Slot</button>
        </div>
        
        <div class="calendar-body" style="position: relative;">
          ${hourRowsHtml}
          <!-- Positioned reservation blocks -->
          ${bookingBlocksHtml}
        </div>
      </div>
    `;

    return `
      <h2 class="view-title">Resource Booking Calendar</h2>

      <div class="booking-calendar-layout">
        <!-- Sidebar listing shared rooms & cars -->
        <div class="resource-list">
          <div style="font-size: 0.8rem; font-weight:600; color:var(--text-muted); text-transform:uppercase; margin-bottom:6px; padding: 0 4px;">Shared Resources</div>
          ${resourceListHtml || '<div style="color:var(--text-muted); font-size:0.9rem; text-align:center;">No shared bookable resources registered.</div>'}
        </div>

        <!-- Main calendar schedule pane -->
        <div style="flex:1;">
          ${this.selectedResourceId ? calendarHtml : '<div class="panel" style="text-align:center; padding: 40px; color:var(--text-secondary);">Select a resource on the left to inspect booking schedule.</div>'}
        </div>
      </div>

      <!-- Add Reservation Dialog -->
      ${this.renderBookingModal()}
      
      <!-- Reschedule Reservation Dialog -->
      ${this.renderRescheduleModal()}
    `;
  }

  renderBookingModal() {
    if (!this.selectedResourceId) return '';
    const res = this.resources.find(r => r.id === this.selectedResourceId);
    
    // Available hours options
    let startOptions = '';
    let endOptions = '';
    for (let h = 8; h <= 20; h++) {
      const pad = String(h).padStart(2, '0');
      startOptions += `<option value="${pad}:00">${pad}:00</option><option value="${pad}:30">${pad}:30</option>`;
      endOptions += `<option value="${pad}:00">${pad}:00</option><option value="${pad}:30">${pad}:30</option>`;
    }

    return `
      <div class="dialog-overlay ${this.isBookingModalOpen ? 'open' : ''}" id="bookingModal">
        <div class="dialog-content">
          <div class="dialog-header">
            <h3>Reserve Resource</h3>
            <button class="close-drawer" id="closeBookingModal">×</button>
          </div>
          <form id="newBookingForm">
            <div style="margin-bottom: 20px; font-size:0.95rem;">
              Resource: <strong>${res ? res.name : ''}</strong> [${res ? res.tag : ''}]
            </div>

            <div class="form-group">
              <label for="bkgDate">Booking Date</label>
              <input type="date" id="bkgDate" class="form-control" required value="${this.selectedDate}">
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="bkgStart">Start Time</label>
                <select id="bkgStart" class="form-control" required>
                  ${startOptions}
                </select>
              </div>
              <div class="form-group">
                <label for="bkgEnd">End Time</label>
                <select id="bkgEnd" class="form-control" required>
                  ${endOptions}
                </select>
              </div>
            </div>

            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" id="btnCancelBooking">Cancel</button>
              <button type="submit" class="btn btn-primary">Confirm Booking</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  renderRescheduleModal() {
    if (!this.rescheduleBookingObj) return '';
    
    let startOptions = '';
    let endOptions = '';
    for (let h = 8; h <= 20; h++) {
      const pad = String(h).padStart(2, '0');
      startOptions += `<option value="${pad}:00">${pad}:00</option><option value="${pad}:30">${pad}:30</option>`;
      endOptions += `<option value="${pad}:00">${pad}:00</option><option value="${pad}:30">${pad}:30</option>`;
    }

    return `
      <div class="dialog-overlay ${this.isRescheduleModalOpen ? 'open' : ''}" id="rescheduleModal">
        <div class="dialog-content">
          <div class="dialog-header">
            <h3>Reschedule Booking</h3>
            <button class="close-drawer" id="closeRescheduleModal">×</button>
          </div>
          <form id="rescheduleForm">
            <div style="margin-bottom: 20px; font-size:0.95rem;">
              Resource: <strong>${this.rescheduleBookingObj.resourceName}</strong>
            </div>

            <div class="form-group">
              <label for="reschedDate">New Booking Date</label>
              <input type="date" id="reschedDate" class="form-control" required value="${this.rescheduleBookingObj.date}">
            </div>

            <div class="form-row">
              <div class="form-group">
                <label for="reschedStart">New Start Time</label>
                <select id="reschedStart" class="form-control" required>
                  ${startOptions}
                </select>
              </div>
              <div class="form-group">
                <label for="reschedEnd">New End Time</label>
                <select id="reschedEnd" class="form-control" required>
                  ${endOptions}
                </select>
              </div>
            </div>

            <div class="dialog-actions">
              <button type="button" class="btn btn-secondary" id="btnCancelReschedule">Cancel</button>
              <button type="submit" class="btn btn-primary">Update Schedule</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  bindEvents(container) {
    // Selecting resource from list
    container.querySelectorAll('.resource-item').forEach(item => {
      item.addEventListener('click', () => {
        this.selectedResourceId = item.getAttribute('data-id');
        this.renderViewMount(container);
      });
    });

    // Date navigation
    const datePicker = container.querySelector('#calendarDatePicker');
    if (datePicker) {
      datePicker.addEventListener('change', (e) => {
        this.selectedDate = e.target.value;
        this.renderViewMount(container);
      });
    }

    const btnPrev = container.querySelector('#btnPrevDay');
    if (btnPrev) {
      btnPrev.addEventListener('click', () => {
        const d = new Date(this.selectedDate);
        d.setDate(d.getDate() - 1);
        this.selectedDate = d.toISOString().split('T')[0];
        this.renderViewMount(container);
      });
    }

    const btnNext = container.querySelector('#btnNextDay');
    if (btnNext) {
      btnNext.addEventListener('click', () => {
        const d = new Date(this.selectedDate);
        d.setDate(d.getDate() + 1);
        this.selectedDate = d.toISOString().split('T')[0];
        this.renderViewMount(container);
      });
    }

    // Open Booking modal
    const btnOpenBkg = container.querySelector('#btnOpenBookingModal');
    if (btnOpenBkg) {
      btnOpenBkg.addEventListener('click', () => {
        this.isBookingModalOpen = true;
        this.renderViewMount(container);
      });
    }

    // Close Booking modal
    const closeBkg = container.querySelector('#closeBookingModal');
    if (closeBkg) {
      closeBkg.addEventListener('click', () => {
        this.isBookingModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const cancelBkg = container.querySelector('#btnCancelBooking');
    if (cancelBkg) {
      cancelBkg.addEventListener('click', () => {
        this.isBookingModalOpen = false;
        this.renderViewMount(container);
      });
    }
    const bookingModal = container.querySelector('#bookingModal');
    if (bookingModal) {
      bookingModal.addEventListener('click', (e) => {
        if (e.target === bookingModal) {
          this.isBookingModalOpen = false;
          this.renderViewMount(container);
        }
      });
    }

    // Submit Booking form
    const bookingForm = container.querySelector('#newBookingForm');
    if (bookingForm) {
      bookingForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const bDate = container.querySelector('#bkgDate').value;
        const bStart = container.querySelector('#bkgStart').value;
        const bEnd = container.querySelector('#bkgEnd').value;

        const startIso = `${bDate}T${bStart}:00.000Z`;
        const endIso = `${bDate}T${bEnd}:00.000Z`;

        try {
          await bookingService.createBooking(this.selectedResourceId, this.user.id, startIso, endIso);
          window.showToast('Reservation booked successfully', 'success');
          this.isBookingModalOpen = false;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }

    // Cancel existing booking
    container.querySelectorAll('.btn-cancel-bkg').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation(); // prevent clicking the background slot trigger
        const bid = btn.getAttribute('data-bid');
        try {
          await bookingService.cancelBooking(bid);
          window.showToast('Reservation cancelled', 'warning');
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    });

    // Trigger Reschedule Modal
    container.querySelectorAll('.btn-resched-bkg').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const bid = btn.getAttribute('data-bid');
        const bItem = this.bookings.find(item => item.id === bid);
        if (bItem) {
          const date = bItem.startTime.split('T')[0];
          this.rescheduleBookingObj = {
            id: bid,
            resourceName: bItem.resourceName,
            date
          };
          this.isRescheduleModalOpen = true;
          this.renderViewMount(container);
        }
      });
    });

    // Close Reschedule Modal
    const closeResched = container.querySelector('#closeRescheduleModal');
    if (closeResched) {
      closeResched.addEventListener('click', () => {
        this.isRescheduleModalOpen = false;
        this.rescheduleBookingObj = null;
        this.renderViewMount(container);
      });
    }
    const cancelResched = container.querySelector('#btnCancelReschedule');
    if (cancelResched) {
      cancelResched.addEventListener('click', () => {
        this.isRescheduleModalOpen = false;
        this.rescheduleBookingObj = null;
        this.renderViewMount(container);
      });
    }
    const rescheduleModal = container.querySelector('#rescheduleModal');
    if (rescheduleModal) {
      rescheduleModal.addEventListener('click', (e) => {
        if (e.target === rescheduleModal) {
          this.isRescheduleModalOpen = false;
          this.rescheduleBookingObj = null;
          this.renderViewMount(container);
        }
      });
    }

    // Submit Reschedule form
    const rescheduleForm = container.querySelector('#rescheduleForm');
    if (rescheduleForm) {
      rescheduleForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const rDate = container.querySelector('#reschedDate').value;
        const rStart = container.querySelector('#reschedStart').value;
        const rEnd = container.querySelector('#reschedEnd').value;

        const startIso = `${rDate}T${rStart}:00.000Z`;
        const endIso = `${rDate}T${rEnd}:00.000Z`;

        try {
          await bookingService.rescheduleBooking(this.rescheduleBookingObj.id, startIso, endIso);
          window.showToast('Reservation updated successfully', 'success');
          this.isRescheduleModalOpen = false;
          this.rescheduleBookingObj = null;
          this.renderViewMount(container);
        } catch (err) {
          window.showToast(err.message, 'danger');
        }
      });
    }
  }

  formatTime(date) {
    const h = date.getUTCHours();
    const m = String(date.getUTCMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    const displayHour = h % 12 || 12;
    return `${displayHour}:${m} ${ampm}`;
  }

  async renderViewMount(container) {
    const mountPoint = container.querySelector('#view-mount-point') || container;
    mountPoint.innerHTML = await this.render();
    this.bindEvents(container);
  }
}
