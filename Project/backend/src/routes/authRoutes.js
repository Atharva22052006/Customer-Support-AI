const express = require('express');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { signToken } = require('../middleware/auth');
const { registerUser, loginUser } = require('../services/authService');
const { register, login } = require('./schemas');

const router = express.Router();

router.post(
  '/register',
  validate(register),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const user = await registerUser(db, req.body);
    res.status(201).json({ user, token: signToken(user) });
  })
);

router.post(
  '/login',
  validate(login),
  asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const user = await loginUser(db, req.body);
    res.json({ user, token: signToken(user) });
  })
);

module.exports = router;
