const bcrypt = require('bcrypt');
const usersData = require('../data/usersData');
const { BusinessError, UnauthorizedError } = require('./errors');

// role is never taken from the caller here — public registration is always 'customer'.
// staff/admin accounts are created out-of-band (seed data / an internal admin tool), never self-service.
async function registerUser(db, { email, password }) {
  const existing = await usersData.findByEmail(db, email);
  if (existing) throw new BusinessError('Email is already registered');

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await usersData.create(db, { email, passwordHash, role: 'customer' });
  return { id: user.id, email: user.email, role: user.role };
}

async function loginUser(db, { email, password }) {
  const user = await usersData.findByEmail(db, email);
  if (!user) throw new UnauthorizedError('Invalid email or password');

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) throw new UnauthorizedError('Invalid email or password');

  return { id: user.id, email: user.email, role: user.role };
}

module.exports = { registerUser, loginUser };
