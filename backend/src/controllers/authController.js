const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const pool = require('../db/pool');
const R = require('../config/rules');

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/),
  department: z.string().max(80).optional(),
  designation: z.string().max(80).optional(),
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

const sign = (u) =>
  jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' });

const publicUser = (u) => ({
  id: u.id, empCode: u.emp_code, name: u.name, email: u.email, role: u.role,
  department: u.department, designation: u.designation, leaveBalance: Number(u.leave_balance),
});

exports.register = async (req, res, next) => {
  try {
    const d = registerSchema.parse(req.body);
    const hash = await bcrypt.hash(d.password, 12);
    const { rows } = await pool.query(
      `INSERT INTO users (emp_code,name,email,password_hash,department,designation,leave_balance)
       VALUES ('EMP' || nextval('emp_code_seq'),$1,$2,$3,$4,$5,$6) RETURNING *`,
      [d.name, d.email.toLowerCase(), hash, d.department, d.designation, R.ANNUAL_LEAVES]
    );
    res.status(201).json({ token: sign(rows[0]), user: publicUser(rows[0]) });
  } catch (e) {
    if (e.code === '23505' && e.constraint === 'users_email_key') return res.status(409).json({ error: 'Email already registered' });
    next(e);
  }
};

exports.login = async (req, res, next) => {
  try {
    const d = loginSchema.parse(req.body);
    const { rows } = await pool.query(
      'SELECT * FROM users WHERE email=$1 AND is_active=TRUE', [d.email.toLowerCase()]
    );
    const u = rows[0];
    // same message for both cases to avoid user enumeration
    if (!u || !(await bcrypt.compare(d.password, u.password_hash)))
      return res.status(401).json({ error: 'Invalid email or password' });
    res.json({ token: sign(u), user: publicUser(u) });
  } catch (e) { next(e); }
};

exports.me = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE id=$1', [req.user.id]);
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json(publicUser(rows[0]));
  } catch (e) { next(e); }
};
