import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';
const requiredDatabaseSettings = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
const missingDatabaseSettings = requiredDatabaseSettings.filter((key) => !process.env[key]);

if (isProduction && missingDatabaseSettings.length > 0) {
  throw new Error(`Missing production database settings: ${missingDatabaseSettings.join(', ')}`);
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'hertzsoft_crm',
  port: Number(process.env.DB_PORT) || 3306,
  dateStrings: ['DATE'],
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

// Fail startup if the configured database cannot be reached. A live but unusable API
// should not be reported as healthy to the VPS reverse proxy or process manager.
const connection = await pool.getConnection();
console.log('Successfully connected to MySQL database.');
connection.release();

export default pool;
