import { getCollection, saveDocument, updateDocument, generateUUID } from './db.js';
import { logAction, createNotification } from './logService.js';

export const bookingService = {
  async getBookings(resourceId = null) {
    let bookings = await getCollection('bookings');
    const users = await getCollection('users');
    const assets = await getCollection('assets');

    if (resourceId) {
      bookings = bookings.filter(b => b.resourceId === resourceId);
    }
    
    return bookings.map(b => {
      const user = users.find(u => u.id === b.userId);
      const asset = assets.find(a => a.id === b.resourceId);
      return {
        ...b,
        userName: user ? user.name : 'Unknown User',
        userEmail: user ? user.email : '',
        resourceName: asset ? asset.name : 'Unknown Resource',
        resourceTag: asset ? asset.tag : ''
      };
    });
  },

  async createBooking(resourceId, userId, startTimeStr, endTimeStr) {
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    const bookings = await getCollection('bookings');
    const asset = assets.find(a => a.id === resourceId);
    
    if (!asset) throw new Error('Resource not found');
    if (!asset.sharedBookable) throw new Error('This asset is not marked as a shared, bookable resource');

    const start = new Date(startTimeStr);
    const end = new Date(endTimeStr);

    if (start >= end) {
      throw new Error('Start time must be before end time');
    }

    // OVERLAP VALIDATION logic
    const resourceBookings = bookings.filter(b => b.resourceId === resourceId && b.status !== 'Cancelled');
    
    for (const eb of resourceBookings) {
      const eStart = new Date(eb.startTime);
      const eEnd = new Date(eb.endTime);
      
      if (start < eEnd && end > eStart) {
        const holdingUser = users.find(u => u.id === eb.userId);
        const holderName = holdingUser ? holdingUser.name : 'another employee';
        throw new Error(`Booking Conflict: This resource is already booked by ${holderName} from ${this.formatTime(eStart)} to ${this.formatTime(eEnd)}.`);
      }
    }

    const newBooking = {
      id: generateUUID('bkg'),
      resourceId,
      userId,
      startTime: startTimeStr,
      endTime: endTimeStr,
      status: 'Upcoming' // Upcoming, Ongoing, Completed, Cancelled
    };

    await saveDocument('bookings', newBooking.id, newBooking);

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || userId, 'BOOKING_CREATE', `Booked ${asset.name} (${asset.tag}) for ${startTimeStr} to ${endTimeStr}`);
    
    // Auto scheduling reminder notification (simulation)
    createNotification(userId, 'Booking Confirmed', `Your booking for ${asset.name} on ${new Date(startTimeStr).toLocaleDateString()} has been scheduled.`);

    return newBooking;
  },

  async cancelBooking(bookingId) {
    const bookings = await getCollection('bookings');
    const assets = await getCollection('assets');
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking) throw new Error('Booking not found');

    await updateDocument('bookings', bookingId, { status: 'Cancelled' });

    const asset = assets.find(a => a.id === booking.resourceId);
    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || booking.userId, 'BOOKING_CANCEL', `Cancelled booking for ${asset ? asset.name : 'resource'}`);
    
    createNotification(booking.userId, 'Booking Cancelled', `Your booking for ${asset ? asset.name : 'resource'} has been cancelled.`);
  },

  async rescheduleBooking(bookingId, newStartTimeStr, newEndTimeStr) {
    const bookings = await getCollection('bookings');
    const assets = await getCollection('assets');
    const users = await getCollection('users');
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking) throw new Error('Booking not found');

    const asset = assets.find(a => a.id === booking.resourceId);
    const start = new Date(newStartTimeStr);
    const end = new Date(newEndTimeStr);

    if (start >= end) {
      throw new Error('Start time must be before end time');
    }

    // Overlap validation (excluding this booking itself)
    const resourceBookings = bookings.filter(b => b.resourceId === booking.resourceId && b.id !== bookingId && b.status !== 'Cancelled');
    
    for (const eb of resourceBookings) {
      const eStart = new Date(eb.startTime);
      const eEnd = new Date(eb.endTime);
      
      if (start < eEnd && end > eStart) {
        const holdingUser = users.find(u => u.id === eb.userId);
        const holderName = holdingUser ? holdingUser.name : 'another employee';
        throw new Error(`Conflict: Already booked by ${holderName} from ${this.formatTime(eStart)} to ${this.formatTime(eEnd)}.`);
      }
    }

    await updateDocument('bookings', bookingId, {
      startTime: newStartTimeStr,
      endTime: newEndTimeStr,
      status: 'Upcoming'
    });

    const currentUser = JSON.parse(localStorage.getItem('assetflow_session') || '{}');
    logAction(currentUser.id || booking.userId, 'BOOKING_RESCHEDULE', `Rescheduled booking for ${asset ? asset.name : 'resource'} to ${newStartTimeStr}`);
    createNotification(booking.userId, 'Booking Rescheduled', `Your booking has been rescheduled to ${newStartTimeStr}.`);
  },

  formatTime(date) {
    const h = date.getUTCHours();
    const m = String(date.getUTCMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    const displayHour = h % 12 || 12;
    return `${displayHour}:${m} ${ampm}`;
  }
};

