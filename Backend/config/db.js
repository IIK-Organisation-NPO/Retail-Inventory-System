const mysql = require('mysql2/promise'); // <-- CHANGED TO PROMISE VERSION
require('dotenv').config();

const getConnectionOptions = () => {
  const options = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'RuralDigitalRetailDB',
  };

  if (process.env.DB_SSL === 'true') {
    options.ssl = {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
      ...(process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA.replace(/\\n/g, '\n') } : {}),
    };
  }

  return options;
};

const db = mysql.createPool({
  ...getConnectionOptions(),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

db.getConnection()
  .then(connection => {
    console.log('Connected to MySQL database.');
    connection.release();
  })
  .catch(err => console.error('Database connection failed: ' + err.stack));

module.exports = db;