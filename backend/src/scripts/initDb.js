// Usage: npm run db:init           -> schema + holidays
//        npm run db:init -- --seed -> schema + holidays + demo data
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');

(async () => {
  const dir = path.join(__dirname, '../../db');
  const files = ['schema.sql', 'holidays.sql'];
  if (process.argv.includes('--seed')) files.push('seed.sql');
  for (const f of files) {
    await pool.query(fs.readFileSync(path.join(dir, f), 'utf8'));
    console.log('ran', f);
  }
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
