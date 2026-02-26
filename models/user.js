const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  nom: { type: String, required: true },
  telephone: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['client', 'admin'], default: 'client' },
  dateInscription: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', UserSchema); // <-- Majuscule ici
