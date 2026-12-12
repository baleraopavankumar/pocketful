const { Schema, model } = require('mongoose');
const { PLAN_IDS } = require('../plans');

const dial = { type: Number, min: 0, max: 5, required: true };

const subscriberSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120, unique: true },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 60 },
    pincode: { type: String, required: true, trim: true, match: /^\d{6}$/ },

    plan: { type: String, enum: PLAN_IDS, required: true },
    tastes: { sweet: dial, salty: dial, spicy: dial, crunch: dial },
    diet: { type: [String], enum: ['vegan', 'gluten-free', 'nut-free'], default: [] },
    snacks: { type: [String], required: true }, // snack slugs in the box
    note: { type: String, trim: true, maxlength: 280, default: '' }, // the Sommelier's note, if AI was used
    matchScore: { type: Number, min: 0, max: 100, default: 0 },

    status: { type: String, enum: ['active', 'paused', 'cancelled'], default: 'active', index: true },
    nextShipDate: { type: Date },
    skippedFrom: { type: Date, default: null }, // lets a skip be undone
    pausedUntil: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, trim: true, maxlength: 200, default: '' },

    // Secret in the subscriber's manage link. This is their "login" - no account needed.
    manageToken: { type: String, required: true, unique: true },
  },
  { timestamps: true, versionKey: false }
);

subscriberSchema.index({ createdAt: -1 });

module.exports = model('Subscriber', subscriberSchema);
