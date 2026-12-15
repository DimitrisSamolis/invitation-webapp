const mongoose = require('mongoose');

// Bank account shown on wedding invitations for gifts
const bankAccountSchema = new mongoose.Schema({
  holder: { type: String, trim: true, maxlength: 120, default: '' },
  bank: { type: String, trim: true, maxlength: 80, default: '' },
  iban: { type: String, trim: true, maxlength: 40, default: '' }
}, { _id: false });

// Koumbaros/koumbara or godparent; gender picks the Greek label (Κουμπάρος/Κουμπάρα, Νονός/Νονά)
const personSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 80, default: '' },
  gender: { type: String, enum: ['m', 'f'], default: 'm' }
}, { _id: false });

const MAX_PEOPLE = 6;
const peopleList = {
  type: [personSchema],
  default: [],
  validate: { validator: (v) => v.length <= MAX_PEOPLE, message: `Up to ${MAX_PEOPLE} people` }
};

const invitationSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  eventType: {
    type: String,
    enum: ['wedding', 'baptism', 'wedding-baptism', 'birthday', 'corporate', 'party', 'other'],
    required: true
  },
  eventDate: {
    type: Date,
    required: true
  },
  eventTime: {
    type: String,
    required: true
  },
  venue: {
    type: String,
    required: true
  },
  venueAddress: {
    type: String,
    required: true
  },
  venueMapUrl: {
    type: String,
    default: ''
  },
  description: {
    type: String,
    default: ''
  },
  dressCode: {
    type: String,
    default: ''
  },
  additionalInfo: {
    type: String,
    default: ''
  },
  theme: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Theme'
  },
  customStyles: {
    primaryColor: String,
    accentColor: String,
    fontFamily: String,
    backgroundImage: String,
    animation: {
      type: String,
      enum: ['confetti', 'hearts', 'balloons', 'sparkles', 'stars', 'fireworks', 'none'],
      default: 'none'
    },
    titleFont: String,
    titleSize: String,
    titleColor: String,
    subtitleFont: String,
    subtitleSize: String,
    subtitleColor: String
  },
  hostName: {
    type: String,
    required: true
  },
  hostContact: {
    type: String,
    default: ''
  },
  hostEmail: {
    type: String,
    default: ''
  },
  rsvpDeadline: {
    type: Date
  },
  maxGuests: {
    type: Number
  },
  selectedThemeId: {
    type: String,
    default: ''
  },
  spotifyPlaylistUrl: {
    type: String,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  },
  // Details for weddings, baptisms and wedding + baptism. The ceremony uses the main venue/date/time above.
  // For a baptism on its own, brideName/groomName hold the mother's and father's names.
  wedding: {
    brideName: { type: String, trim: true, maxlength: 80, default: '' },
    groomName: { type: String, trim: true, maxlength: 80, default: '' },
    childName: { type: String, trim: true, maxlength: 80, default: '' },
    // Names joined into one line ("Κώστας & Άννα"); kept for older invitations and simple display
    godparents: { type: String, trim: true, maxlength: 600, default: '' },
    godparentsList: peopleList,
    brideParents: { type: String, trim: true, maxlength: 200, default: '' },
    groomParents: { type: String, trim: true, maxlength: 200, default: '' },
    koumbaroi: { type: String, trim: true, maxlength: 600, default: '' },
    koumbaroiList: peopleList,
    reception: {
      venue: { type: String, trim: true, maxlength: 200, default: '' },
      address: { type: String, trim: true, maxlength: 300, default: '' },
      mapUrl: { type: String, trim: true, maxlength: 1000, default: '' },
      time: { type: String, trim: true, maxlength: 20, default: '' }
    },
    giftListUrl: { type: String, trim: true, maxlength: 1000, default: '' },
    giftNote: { type: String, trim: true, maxlength: 1000, default: '' },
    bankAccounts: {
      type: [bankAccountSchema],
      default: [],
      validate: { validator: (v) => v.length <= 5, message: 'Up to 5 bank accounts' }
    },
    showCountdown: { type: Boolean, default: true }
  },
  // Default language guests see the invitation in
  language: {
    type: String,
    enum: ['el', 'en'],
    default: 'en'
  },
  slug: {
    type: String,
    required: true,
    unique: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Index for slug lookup
invitationSchema.index({ slug: 1 });

module.exports = mongoose.model('Invitation', invitationSchema);
