const mongoose = require('mongoose');

const guestSchema = new mongoose.Schema({
  invitationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invitation',
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: false,
    trim: true,
    lowercase: true,
    default: ''
  },
  phone: {
    type: String,
    default: ''
  },
  // Digits-only phone used to match repeat answers from the same guest
  phoneNormalized: {
    type: String,
    default: ''
  },
  // Total people in this response (adults + children); 0 when declined
  numberOfGuests: {
    type: Number,
    default: 1,
    min: 0,
    max: 50
  },
  adults: {
    type: Number,
    min: 0,
    max: 50
  },
  children: {
    type: Number,
    min: 0,
    max: 50,
    default: 0
  },
  // Hashes of the secrets kept in the guest's browser, so they can change their answer later
  editTokenHashes: {
    type: [String],
    default: [],
    select: false
  },
  rsvpStatus: {
    type: String,
    enum: ['pending', 'confirmed', 'declined'],
    default: 'pending'
  },
  dietaryRestrictions: {
    type: String,
    default: ''
  },
  message: {
    type: String,
    default: ''
  },
  respondedAt: {
    type: Date
  }
}, {
  timestamps: true
});

// Index for faster lookups
guestSchema.index({ invitationId: 1 });
guestSchema.index({ email: 1, invitationId: 1 });
guestSchema.index({ invitationId: 1, phoneNormalized: 1 });

module.exports = mongoose.model('Guest', guestSchema);
