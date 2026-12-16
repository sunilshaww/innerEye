const { Pool, types } = require('pg');

// Return DATE columns (OID 1082) as plain 'YYYY-MM-DD' strings.
// By default pg converts them to JS Date objects, which shifts the day across timezones.
types.setTypeParser(1082, (v) => v);

module.exports = new Pool({ connectionString: process.env.DATABASE_URL });
