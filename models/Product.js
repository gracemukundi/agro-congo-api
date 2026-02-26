const express = require('express');
const router = express.Router();
const Product = require('../models/Product');

// Route pour récupérer tous les produits
router.get('/products', async (req, res) => {
    try {
        const products = await Product.find();
        res.json(products);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;