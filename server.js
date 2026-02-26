require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs'); 
const jwt = require('jsonwebtoken');

const app = express();

// --- MIDDLEWARES ---
app.use(express.json());
app.use(cors());
app.use(express.static(__dirname)); 

// --- CONNEXION MONGODB ---
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ Connecté à MongoDB Atlas"))
  .catch(err => console.error("❌ Erreur de connexion :", err));

// --- MODÈLES ---
const User = require('./models/user'); 

const ProduitSchema = new mongoose.Schema({
  nom: { type: String, required: true },
  prix: { type: Number, required: true },
  stock: { type: Number, default: 0 },
  image: { type: String, default: "finep.jpg" },
  categorie: { type: String, default: "legumes" }
});
const Produit = mongoose.model('Produit', ProduitSchema);

const CommandeSchema = new mongoose.Schema({
    client: String,
    telephone: String, 
    adresse: String,
    arretBus: String,
    referenceLieu: String,
    articles: Array, 
    total: String,
    date: { type: Date, default: Date.now }
});
const Commande = mongoose.model('Commande', CommandeSchema);

/* ============================================================
   ROUTES UTILISATEURS & AUTH
   ============================================================ */

// Récupérer tous les utilisateurs (Admin)
app.get('/api/admin/users', async (req, res) => {
    try {
        const users = await User.find().select('-password').sort({ _id: -1 });
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: "Erreur récupération utilisateurs" });
    }
});

// Supprimer un utilisateur (Admin)
app.delete('/api/admin/users/:id', async (req, res) => {
    try {
        await User.findByIdAndDelete(req.params.id);
        res.json({ message: "Utilisateur supprimé" });
    } catch (err) {
        res.status(500).json({ message: "Erreur suppression" });
    }
});

// Inscription
app.post('/api/auth/register', async (req, res) => {
  try {
    const { nom, telephone, password } = req.body;
    const userExists = await User.findOne({ telephone });
    if (userExists) return res.status(400).json({ message: "Ce numéro est déjà utilisé" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ nom, telephone, password: hashedPassword, role: 'client' });
    
    await user.save();
    res.status(201).json({ message: "Utilisateur créé", user: { nom: user.nom } });
  } catch (err) {
    res.status(500).json({ message: "Erreur lors de l'inscription" });
  }
});

// Connexion
app.post('/api/auth/login', async (req, res) => {
  try {
    const { telephone, password } = req.body;
    const user = await User.findOne({ telephone });
    
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Identifiants incorrects" });
    }

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '24h' });
    res.json({ user: { nom: user.nom, role: user.role, telephone: user.telephone, token } });
  } catch (err) {
    res.status(500).json({ message: "Erreur serveur" });
  }
});

/* ============================================================
   ROUTES PRODUITS
   ============================================================ */

// Voir tous les produits
app.get('/api/products', async (req, res) => {
  try {
    const produits = await Produit.find();
    res.json(produits);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Ajouter un produit (Admin)
app.post('/api/admin/products', async (req, res) => {
    try {
        const nouveauProduit = new Produit(req.body);
        await nouveauProduit.save();
        res.status(201).json(nouveauProduit);
    } catch (err) {
        res.status(400).json({ message: "Erreur ajout produit" });
    }
});

// Supprimer un produit (Admin)
app.delete('/api/products/:id', async (req, res) => {
    try {
        await Produit.findByIdAndDelete(req.params.id);
        res.json({ message: "Produit supprimé" });
    } catch (err) {
        res.status(500).json({ message: "Erreur suppression" });
    }
});
app.get('/api/admin/stats', async (req, res) => {
    try {
        const totalProduits = await Produit.countDocuments();
        const totalCommandes = await Commande.countDocuments();
        const totalUsers = await User.countDocuments();
        
        // Calcul du CA total (somme des commandes)
        const commandes = await Commande.find();
        const chiffreAffaire = commandes.reduce((sum, o) => {
            const prix = parseInt(o.total.replace(/[^0-9]/g, "")) || 0;
            return sum + prix;
        }, 0);

        res.json({
            countProducts: totalProduits,
            countOrders: totalCommandes,
            countUsers: totalUsers,
            ca: chiffreAffaire
        });
    } catch (err) {
        res.status(500).json({ message: "Erreur stats" });
    }
});

/* ============================================================
   ROUTES COMMANDES
   ============================================================ */

// Créer une commande
app.post('/api/orders', async (req, res) => {
    try {
        const { articles } = req.body;
        const nouvelleCommande = new Commande(req.body);
        await nouvelleCommande.save();

        for (const item of articles) {
            await Produit.findOneAndUpdate(
                { nom: item.nom },
                { $inc: { stock: -item.qty } }
            );
        }
        res.status(201).json({ message: "Commande enregistrée" });
    } catch (err) {
        res.status(500).json({ error: "Erreur traitement commande" });
    }
});

// Voir toutes les commandes (Admin)
app.get('/api/orders', async (req, res) => {
    try {
        const orders = await Commande.find().sort({ date: -1 });
        res.json(orders);
    } catch (err) {
        res.status(500).json({ message: "Erreur récupération commandes" });
    }
});

// Supprimer/Livrer une commande (Admin)
app.delete('/api/orders/:id', async (req, res) => {
    try {
        await Commande.findByIdAndDelete(req.params.id);
        res.json({ message: "Commande supprimée" });
    } catch (err) {
        res.status(500).json({ message: "Erreur suppression" });
    }
});
// --- ROUTE POUR LES STATISTIQUES DU DASHBOARD ---
app.get('/api/admin/stats', async (req, res) => {
    try {
        const totalProduits = await Produit.countDocuments();
        const totalCommandes = await Commande.countDocuments();
        const totalUsers = await User.countDocuments();
        
        // Calcul du Chiffre d'Affaires (Somme des 'total' des commandes)
        const commandes = await Commande.find();
        const chiffreAffaire = commandes.reduce((sum, o) => {
            // On extrait les chiffres du texte (ex: "15.000 FC" -> 15000)
            const prix = parseInt(o.total.replace(/[^0-9]/g, "")) || 0;
            return sum + prix;
        }, 0);

        res.json({
            countProducts: totalProduits,
            countOrders: totalCommandes,
            countUsers: totalUsers,
            ca: chiffreAffaire
        });
    } catch (err) {
        res.status(500).json({ message: "Erreur lors du calcul des stats" });
    }
});

// --- ROUTE POUR LA LISTE DES UTILISATEURS ---
app.get('/api/admin/users', async (req, res) => {
    try {
        const users = await User.find().select('-password').sort({ _id: -1 });
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: "Erreur récupération utilisateurs" });
    }
});
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🌍 Serveur sur http://localhost:${PORT}`));