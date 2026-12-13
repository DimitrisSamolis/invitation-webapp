const express = require('express');
const { body, param, validationResult } = require('express-validator');
const Guest = require('../models/Guest');
const Invitation = require('../models/Invitation');
const { auth } = require('../middleware/auth');
const {
  ABSOLUTE_MAX_PARTY,
  maxPartySize,
  isRsvpClosed,
  normalizePhone,
  newEditToken,
  hashToken
} = require('../utils/rsvp');

const router = express.Router();

// Get all guests (admin - only for user's invitations)
router.get('/', auth, async (req, res) => {
  try {
    // Get only invitations created by the logged-in user
    const userInvitations = await Invitation.find({ createdBy: req.user._id }).select('_id');
    const userInvitationIds = userInvitations.map(inv => inv._id);

    const guests = await Guest.find({ invitationId: { $in: userInvitationIds } })
      .populate('invitationId', 'title')
      .sort({ createdAt: -1 });
    res.json(guests);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get guests by invitation
router.get('/invitation/:invitationId', auth, async (req, res) => {
  try {
    // Verify the invitation belongs to the logged-in user
    const invitation = await Invitation.findOne({ _id: req.params.invitationId, createdBy: req.user._id });
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }

    const guests = await Guest.find({ invitationId: req.params.invitationId })
      .sort({ createdAt: -1 });
    res.json(guests);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get guest by ID
router.get('/:id', auth, async (req, res) => {
  try {
    const guest = await Guest.findById(req.params.id).populate('invitationId');
    if (!guest) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    // Verify the guest's invitation belongs to the logged-in user
    const invitation = await Invitation.findOne({ _id: guest.invitationId._id, createdBy: req.user._id });
    if (!invitation) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    res.json(guest);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Public guest view of an RSVP (never includes the edit token hashes)
function publicGuest(guest) {
  const g = guest.toObject();
  delete g.editTokenHashes;
  delete g.phoneNormalized;
  return g;
}

// Submit or change an RSVP (public)
// Errors carry a `code` so the frontend can show them in the guest's language.
router.post('/rsvp/:invitationId', [
  param('invitationId').isMongoId(),
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }),
  body('rsvpStatus').isIn(['confirmed', 'declined']).withMessage('Invalid RSVP status'),
  body('adults').optional({ values: 'null' }).isInt({ min: 0, max: ABSOLUTE_MAX_PARTY }).toInt(),
  body('children').optional({ values: 'null' }).isInt({ min: 0, max: ABSOLUTE_MAX_PARTY }).toInt(),
  body('numberOfGuests').optional({ values: 'null' }).isInt({ min: 0, max: ABSOLUTE_MAX_PARTY }).toInt(),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Valid email is required'),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }),
  body('message').optional({ values: 'falsy' }).isString().isLength({ max: 1000 }),
  body('dietaryRestrictions').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  body('guestId').optional({ values: 'falsy' }).isMongoId(),
  body('editToken').optional({ values: 'falsy' }).isString().isLength({ max: 100 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ code: 'INVALID_INPUT', errors: errors.array() });
    }

    const { invitationId } = req.params;

    // Check if invitation exists and is active
    const invitation = await Invitation.findById(invitationId).select('isActive rsvpDeadline maxGuests');
    if (!invitation || !invitation.isActive) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Invitation not found or inactive' });
    }

    if (isRsvpClosed(invitation)) {
      return res.status(400).json({ code: 'RSVP_CLOSED', message: 'RSVP deadline has passed' });
    }

    // Party size: adults + children, capped by the invitation's "max guests per RSVP"
    const status = req.body.rsvpStatus;
    let adults = 0;
    let children = 0;
    if (status === 'confirmed') {
      adults = req.body.adults ?? req.body.numberOfGuests ?? 1;
      children = req.body.children ?? 0;
      if (adults < 1) {
        return res.status(400).json({ code: 'ADULTS_REQUIRED', message: 'At least one adult is required' });
      }
      const max = maxPartySize(invitation);
      if (adults + children > max) {
        return res.status(400).json({ code: 'PARTY_TOO_LARGE', max, message: `Up to ${max} people per response` });
      }
    }

    const email = (req.body.email || '').toLowerCase();
    const phone = req.body.phone || '';
    const phoneNormalized = normalizePhone(phone);

    // Only known fields are saved (no mass assignment from the request body)
    const fields = {
      name: req.body.name,
      email,
      phone,
      phoneNormalized,
      adults,
      children,
      numberOfGuests: adults + children,
      rsvpStatus: status,
      dietaryRestrictions: req.body.dietaryRestrictions || '',
      message: req.body.message || '',
      respondedAt: new Date()
    };

    // Find an earlier answer from the same guest:
    // 1) the secret saved in their browser, 2) same phone, 3) same email
    let existingGuest = null;
    if (req.body.guestId && req.body.editToken) {
      existingGuest = await Guest.findOne({
        _id: req.body.guestId,
        invitationId,
        editTokenHashes: hashToken(req.body.editToken)
      }).select('+editTokenHashes');
    }
    if (!existingGuest && phoneNormalized) {
      existingGuest = await Guest.findOne({ invitationId, phoneNormalized }).select('+editTokenHashes');
    }
    if (!existingGuest && email) {
      existingGuest = await Guest.findOne({ invitationId, email }).select('+editTokenHashes');
    }

    const editToken = newEditToken();
    let guest;
    if (existingGuest) {
      Object.assign(existingGuest, fields);
      // Keep a few tokens so the same guest can edit from more than one device
      existingGuest.editTokenHashes = [...(existingGuest.editTokenHashes || []), hashToken(editToken)].slice(-5);
      guest = await existingGuest.save();
    } else {
      guest = await new Guest({ invitationId, ...fields, editTokenHashes: [hashToken(editToken)] }).save();
    }

    res.status(existingGuest ? 200 : 201).json({
      guest: publicGuest(guest),
      editToken,
      updated: !!existingGuest
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Fetch the guest's own saved answer using the secret kept in their browser (public)
router.post('/rsvp/:invitationId/lookup', [
  param('invitationId').isMongoId(),
  body('guestId').isMongoId(),
  body('editToken').isString().isLength({ min: 1, max: 100 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ code: 'INVALID_INPUT', errors: errors.array() });
    }

    const guest = await Guest.findOne({
      _id: req.body.guestId,
      invitationId: req.params.invitationId,
      editTokenHashes: hashToken(req.body.editToken)
    });
    if (!guest) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'Response not found' });
    }
    res.json(publicGuest(guest));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Create guest (admin)
router.post('/', auth, [
  body('invitationId').notEmpty().withMessage('Invitation ID is required'),
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    // Verify the invitation belongs to the logged-in user
    const invitation = await Invitation.findOne({ _id: req.body.invitationId, createdBy: req.user._id });
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }

    const guest = new Guest(req.body);
    await guest.save();
    res.status(201).json(guest);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update guest
router.put('/:id', auth, async (req, res) => {
  try {
    // First find the guest to verify ownership
    const existingGuest = await Guest.findById(req.params.id);
    if (!existingGuest) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    // Verify the guest's invitation belongs to the logged-in user
    const invitation = await Invitation.findOne({ _id: existingGuest.invitationId, createdBy: req.user._id });
    if (!invitation) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    const guest = await Guest.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    
    res.json(guest);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update RSVP status
router.patch('/:id/status', auth, async (req, res) => {
  try {
    // First find the guest to verify ownership
    const existingGuest = await Guest.findById(req.params.id);
    if (!existingGuest) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    // Verify the guest's invitation belongs to the logged-in user
    const invitation = await Invitation.findOne({ _id: existingGuest.invitationId, createdBy: req.user._id });
    if (!invitation) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    if (!['pending', 'confirmed', 'declined'].includes(req.body.rsvpStatus)) {
      return res.status(400).json({ message: 'Invalid RSVP status' });
    }

    const update = {
      rsvpStatus: req.body.rsvpStatus,
      respondedAt: new Date()
    };
    // A guest who declined has a party of 0; confirming them by hand counts them as 1 adult
    if (req.body.rsvpStatus === 'confirmed' && !(existingGuest.numberOfGuests >= 1)) {
      update.adults = 1;
      update.children = 0;
      update.numberOfGuests = 1;
    }

    const guest = await Guest.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true }
    ).populate('invitationId', 'title');
    
    res.json(guest);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Delete guest
router.delete('/:id', auth, async (req, res) => {
  try {
    // First find the guest to verify ownership
    const existingGuest = await Guest.findById(req.params.id);
    if (!existingGuest) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    // Verify the guest's invitation belongs to the logged-in user
    const invitation = await Invitation.findOne({ _id: existingGuest.invitationId, createdBy: req.user._id });
    if (!invitation) {
      return res.status(404).json({ message: 'Guest not found' });
    }

    await Guest.findByIdAndDelete(req.params.id);
    
    res.json({ message: 'Guest deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
