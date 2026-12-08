import pool from '../models/db.js';

export const withTransaction = async (operation) => {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Preserve the original operation error.
    }
    throw error;
  } finally {
    connection.release();
  }
};

