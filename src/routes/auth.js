const express = require('express');
const router  = express.Router();

const { login, me, logout, register, loginValidation, registerValidation } = require('../controllers/authController');
const { authMiddleware } = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', loginValidation, login);

// GET /api/auth/me  (protected)
router.get('/me', authMiddleware, me);

// POST /api/auth/logout  (protected)
router.post('/logout', authMiddleware, logout);

// POST /api/auth/register
router.post('/register', registerValidation, register);

module.exports = router;
