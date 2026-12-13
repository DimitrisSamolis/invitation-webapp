const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const Invitation = require('../models/Invitation');
const Guest = require('../models/Guest');
const { auth } = require('../middleware/auth');
const { slugify } = require('../utils/slugify');
const { imageSize } = require('../utils/imageSize');

const router = express.Router();

// Wedding links are shown to guests as buttons; only allow web links
function weddingLinkError(body) {
  const w = body && body.wedding;
  if (!w) return null;
  const links = [w.reception && w.reception.mapUrl, w.giftListUrl].filter(Boolean);
  return links.every((u) => /^https?:\/\//i.test(String(u).trim()))
    ? null
    : 'Links must start with http:// or https://';
}

// Get dashboard stats
router.get('/stats', auth, async (req, res) => {
  try {
    // Get only invitations created by the logged-in user
    const userInvitations = await Invitation.find({ createdBy: req.user._id }).select('_id');
    const userInvitationIds = userInvitations.map(inv => inv._id);

    const totalInvitations = await Invitation.countDocuments({ createdBy: req.user._id });
    const activeInvitations = await Invitation.countDocuments({ createdBy: req.user._id, isActive: true });
    const totalGuests = await Guest.countDocuments({ invitationId: { $in: userInvitationIds } });
    const confirmedGuests = await Guest.countDocuments({ invitationId: { $in: userInvitationIds }, rsvpStatus: 'confirmed' });
    const pendingResponses = await Guest.countDocuments({ invitationId: { $in: userInvitationIds }, rsvpStatus: 'pending' });
    const declinedGuests = await Guest.countDocuments({ invitationId: { $in: userInvitationIds }, rsvpStatus: 'declined' });

    res.json({
      totalInvitations,
      activeInvitations,
      totalGuests,
      confirmedGuests,
      pendingResponses,
      declinedGuests
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get all invitations for the logged-in user
router.get('/', auth, async (req, res) => {
  try {
    const invitations = await Invitation.find({ createdBy: req.user._id })
      .populate('theme')
      .sort({ createdAt: -1 });
    res.json(invitations);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get invitation by ID
router.get('/:id', async (req, res) => {
  try {
    const invitation = await Invitation.findById(req.params.id).populate('theme');
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    res.json(invitation);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Lightweight public summary for link previews (Viber, WhatsApp, Messenger...)
// Excludes the background image itself, which can be a large base64 string.
router.get('/:id/preview', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    const invitation = await Invitation.findById(req.params.id)
      .select('title hostName eventType eventDate eventTime venue language isActive customStyles.backgroundImage wedding.brideName wedding.groomName wedding.childName wedding.reception.venue')
      .lean();
    if (!invitation || !invitation.isActive) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    // Size of an uploaded image, so the preview card can be laid out before the image downloads
    const image = invitation.customStyles?.backgroundImage || '';
    let size = null;
    const dataUrl = /^data:image\/[a-z+.-]+;base64,(.+)$/i.exec(image);
    if (dataUrl) {
      size = imageSize(Buffer.from(dataUrl[1].slice(0, 200000), 'base64'));
    }

    res.set('Cache-Control', 'public, max-age=300');
    res.json({
      _id: invitation._id,
      title: invitation.title,
      hostName: invitation.hostName,
      eventType: invitation.eventType,
      eventDate: invitation.eventDate,
      eventTime: invitation.eventTime,
      venue: invitation.venue,
      language: invitation.language || 'en',
      brideName: invitation.wedding?.brideName || '',
      groomName: invitation.wedding?.groomName || '',
      childName: invitation.wedding?.childName || '',
      receptionVenue: invitation.wedding?.reception?.venue || '',
      hasImage: !!image,
      imageWidth: size?.width,
      imageHeight: size?.height,
      imageType: size?.type
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Background image as a real image URL (used as the link preview picture)
router.get('/:id/image', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).end();
    }
    const invitation = await Invitation.findById(req.params.id)
      .select('isActive customStyles.backgroundImage')
      .lean();
    const image = invitation && invitation.isActive ? invitation.customStyles?.backgroundImage : '';
    if (!image) {
      return res.status(404).end();
    }

    // Image given as a URL: send the crawler there
    if (/^https?:\/\//i.test(image)) {
      return res.redirect(302, image);
    }

    // Uploaded image stored as a data URL
    const match = /^data:(image\/(?:jpeg|png|gif|webp));base64,(.+)$/i.exec(image);
    if (!match) {
      return res.status(404).end();
    }
    res.set('Content-Type', match[1].toLowerCase());
    res.set('Cache-Control', 'public, max-age=86400');
    res.set('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(match[2], 'base64'));
  } catch (error) {
    res.status(500).end();
  }
});

// Get invitation by slug
router.get('/slug/:slug', async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ slug: req.params.slug }).populate('theme');
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    res.json(invitation);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Create invitation
router.post('/', auth, [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('eventType').isIn(['wedding', 'baptism', 'wedding-baptism', 'birthday', 'corporate', 'party', 'other']),
  body('eventDate').isISO8601().withMessage('Valid event date is required'),
  body('eventTime').notEmpty().withMessage('Event time is required'),
  body('venue').notEmpty().withMessage('Venue is required'),
  body('venueAddress').notEmpty().withMessage('Venue address is required'),
  body('hostName').notEmpty().withMessage('Host name is required'),
  body('language').optional().isIn(['el', 'en']).withMessage('Language must be "el" or "en"')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const linkError = weddingLinkError(req.body);
    if (linkError) {
      return res.status(400).json({ message: linkError });
    }

    // Build the slug server-side so any alphabet (e.g. Greek) works,
    // and fall back to a generated one if the title has no letters/numbers
    req.body.slug = slugify(req.body.slug) || slugify(req.body.title) || `invitation-${Date.now()}`;

    // Check for unique slug
    const existingSlug = await Invitation.findOne({ slug: req.body.slug });
    if (existingSlug) {
      // Append timestamp to make unique
      req.body.slug = `${req.body.slug}-${Date.now()}`;
    }

    // Remove empty theme to avoid ObjectId cast error
    if (!req.body.theme || req.body.theme === '') {
      delete req.body.theme;
    }

    const invitation = new Invitation({
      ...req.body,
      createdBy: req.user._id
    });

    await invitation.save();
    res.status(201).json(invitation);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update invitation
router.put('/:id', auth, async (req, res) => {
  try {
    // Slug is set once at creation; changing it on edit could collide with another invitation
    delete req.body.slug;

    if (req.body.language && !['el', 'en'].includes(req.body.language)) {
      return res.status(400).json({ message: 'Language must be "el" or "en"' });
    }

    const linkError = weddingLinkError(req.body);
    if (linkError) {
      return res.status(400).json({ message: linkError });
    }

    // Remove empty theme to avoid ObjectId cast error
    if (!req.body.theme || req.body.theme === '') {
      delete req.body.theme;
    }

    // Only update if the invitation belongs to the logged-in user
    const invitation = await Invitation.findOneAndUpdate(
      { _id: req.params.id, createdBy: req.user._id },
      req.body,
      { new: true, runValidators: true }
    );
    
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    
    res.json(invitation);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Toggle active status
router.patch('/:id/toggle', auth, async (req, res) => {
  try {
    // Only toggle if the invitation belongs to the logged-in user
    const invitation = await Invitation.findOneAndUpdate(
      { _id: req.params.id, createdBy: req.user._id },
      { isActive: req.body.isActive },
      { new: true }
    );
    
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    
    res.json(invitation);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Delete invitation
router.delete('/:id', auth, async (req, res) => {
  try {
    // Only delete if the invitation belongs to the logged-in user
    const invitation = await Invitation.findOneAndDelete({ _id: req.params.id, createdBy: req.user._id });
    
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }

    // Also delete associated guests
    await Guest.deleteMany({ invitationId: req.params.id });
    
    res.json({ message: 'Invitation deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
