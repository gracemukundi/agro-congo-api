const mongoose = require('mongoose');

const CommandeSchema = new mongoose.Schema({
  clientName: String,
  items: [{ name: String, price: Number, quantity: Number }],
  total: Number,
  date: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Commande', CommandeSchema);
