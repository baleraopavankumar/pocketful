const { Schema, model } = require('mongoose');

const dial = { type: Number, min: 0, max: 5, required: true };

const snackSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    emoji: { type: String, required: true },
    color: { type: String, required: true }, // soft background for the snack card
    blurb: { type: String, required: true, maxlength: 140 },
    category: { type: String, required: true },
    sweet: dial,
    salty: dial,
    spicy: dial,
    crunch: dial, // 0 = soft and chewy, 5 = shatteringly crunchy
    diet: { type: [String], enum: ['vegan', 'gluten-free', 'nut-free'], default: [] },
  },
  { versionKey: false }
);

module.exports = model('Snack', snackSchema);
