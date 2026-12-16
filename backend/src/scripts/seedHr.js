require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('../db/pool');

(async () => {
  const hash = await bcrypt.hash('Hr@12345', 12);
  await pool.query(
    `INSERT INTO users (emp_code, name, email, password_hash, role, department, designation, leave_balance)
     VALUES ('HR001','HR Admin','hr@company.com',$1,'HR','Human Resources','HR Manager',24)
     ON CONFLICT (email) DO NOTHING`, [hash]);
  console.log('HR user ready: hr@company.com / Hr@12345');
  await pool.end();
})();
