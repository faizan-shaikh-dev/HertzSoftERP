import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import pool from '../models/db.js';
import { sendPasswordResetEmail } from './passwordResetEmail.service.js';

export const initPasswordResetTable = async () => {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
            user_id CHAR(36) NOT NULL,
            token_hash CHAR(64) NOT NULL UNIQUE,
            expires_at DATETIME NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_password_reset_user (user_id),
            INDEX idx_password_reset_expiry (expires_at),
            CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
};

// Auto-initialize refresh_tokens table in MySQL
export const initRefreshTokenTable = async () => {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS refresh_tokens (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id CHAR(36) NOT NULL,
                token VARCHAR(500) NOT NULL,
                expires_at DATETIME NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_user_id (user_id),
                INDEX idx_token (token(255))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);
    } catch (err) {
        console.error('Failed to ensure refresh_tokens table:', err.message);
    }
};

// Run table setup on module load
initRefreshTokenTable().catch(() => {});

// Access Token Generator (Short-lived: 15m)
export const generateAccessToken = (user) => {
    return jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
    );
};

// Refresh Token Generator (Long-lived: 7d)
export const generateRefreshToken = (user) => {
    return jwt.sign(
        { id: user.id },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
    );
};

// Backward-compatible alias
export const generateToken = generateAccessToken;

// Store refresh token helper
const storeRefreshToken = async (userId, refreshToken) => {
    try {
        await initRefreshTokenTable();
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);
        await pool.query(
            'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
            [userId, refreshToken, expiresAt]
        );
    } catch (err) {
        console.error('Failed to store refresh token in database:', err.message);
    }
};

// 1. Create the single initial Administrator account
export const register = async ({ full_name, email, password }) => {
    // Registration is only for initial setup. Serialize attempts so two public
    // requests cannot both become the first account at the same time.
    const hashedPassword = await bcrypt.hash(password, 10);
    const connection = await pool.getConnection();
    let lockAcquired = false;
    let newUser;

    try {
        const [lockRows] = await connection.query(
            "SELECT GET_LOCK('hertzsoft_erp_initial_admin', 10) AS acquired"
        );
        lockAcquired = Number(lockRows[0]?.acquired) === 1;

        if (!lockAcquired) {
            const error = new Error('Initial account setup is busy. Please try again.');
            error.statusCode = 503;
            error.code = 'REGISTRATION_BUSY';
            throw error;
        }

        await connection.beginTransaction();

        const [users] = await connection.query('SELECT id FROM users LIMIT 1');
        if (users.length > 0) {
            const error = new Error('Initial setup is complete. Public registration is closed.');
            error.statusCode = 403;
            error.code = 'REGISTRATION_CLOSED';
            throw error;
        }

        const [roleRows] = await connection.query(
            "SELECT id FROM roles WHERE name = 'Administrator' LIMIT 1"
        );
        if (roleRows.length === 0) {
            const error = new Error('Administrator role is missing. Initialize the database roles first.');
            error.statusCode = 500;
            error.code = 'ADMIN_ROLE_NOT_CONFIGURED';
            throw error;
        }

        await connection.query(
            'INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)',
            [full_name, email, hashedPassword]
        );

        const [userRows] = await connection.query(
            'SELECT id, full_name, email, is_active FROM users WHERE email = ?',
            [email]
        );
        newUser = { ...userRows[0], role: 'Administrator' };

        await connection.query(
            'INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)',
            [newUser.id, roleRows[0].id]
        );
        await connection.commit();
    } catch (error) {
        try {
            await connection.rollback();
        } catch {
            // Preserve the original setup error.
        }
        throw error;
    } finally {
        if (lockAcquired) {
            await connection.query("SELECT RELEASE_LOCK('hertzsoft_erp_initial_admin')").catch(() => {});
        }
        connection.release();
    }

    const accessToken = generateAccessToken(newUser);
    const refreshToken = generateRefreshToken(newUser);
    await storeRefreshToken(newUser.id, refreshToken);

    return {
        user: newUser,
        token: accessToken,
        accessToken,
        refreshToken
    };
};

// 2. Login Service
export const login = async ({ email, password }) => {
    // Find User with role
    const [rows] = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.password_hash, u.is_active, r.name as role
     FROM users u
     LEFT JOIN user_roles ur ON u.id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.id
     WHERE u.email = ?`,
        [email]
    );

    if (rows.length === 0) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        error.code = 'INVALID_CREDENTIALS';
        throw error;
    }

    const user = rows[0];

    if (!user.is_active) {
        const error = new Error('Account is deactivated. Please contact admin.');
        error.statusCode = 403;
        error.code = 'ACCOUNT_DEACTIVATED';
        throw error;
    }

    // Compare Password
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        error.code = 'INVALID_CREDENTIALS';
        throw error;
    }

    // Update Last Login Time
    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    // Clean user object before sending
    delete user.password_hash;

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    await storeRefreshToken(user.id, refreshToken);

    return { 
        user, 
        token: accessToken, 
        accessToken, 
        refreshToken 
    };
};

// 3. Refresh Access Token Service (with Token Rotation)
export const refreshAccessToken = async (refreshToken) => {
    if (!refreshToken) {
        const error = new Error('Refresh token is required');
        error.statusCode = 400;
        error.code = 'REFRESH_TOKEN_REQUIRED';
        throw error;
    }

    await initRefreshTokenTable();
    let decoded;
    try {
        decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch (err) {
        // Expired or invalid signature -> purge matching token from DB
        await pool.query('DELETE FROM refresh_tokens WHERE token = ?', [refreshToken]).catch(() => {});
        const error = new Error('Invalid or expired refresh token. Please login again.');
        error.statusCode = 401;
        error.code = 'INVALID_REFRESH_TOKEN';
        throw error;
    }

    // Check token existence in DB and expiry
    const [tokenRows] = await pool.query(
        'SELECT * FROM refresh_tokens WHERE token = ? AND user_id = ? AND expires_at > NOW()',
        [refreshToken, decoded.id]
    );

    if (tokenRows.length === 0) {
        const error = new Error('Refresh token is invalid, revoked, or expired. Please login again.');
        error.statusCode = 401;
        error.code = 'REVOKED_REFRESH_TOKEN';
        throw error;
    }

    // Check user active status
    const [userRows] = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.is_active, r.name as role
         FROM users u
         LEFT JOIN user_roles ur ON u.id = ur.user_id
         LEFT JOIN roles r ON ur.role_id = r.id
         WHERE u.id = ?`,
        [decoded.id]
    );

    if (userRows.length === 0 || !userRows[0].is_active) {
        await pool.query('DELETE FROM refresh_tokens WHERE user_id = ?', [decoded.id]).catch(() => {});
        const error = new Error('User account is deactivated or no longer exists.');
        error.statusCode = 403;
        error.code = 'ACCOUNT_DEACTIVATED';
        throw error;
    }

    const user = userRows[0];

    // Token Rotation: Generate new access token and new rotated refresh token
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + 7);

    // Delete used refresh token & insert new rotated refresh token
    await pool.query('DELETE FROM refresh_tokens WHERE token = ?', [refreshToken]);
    await pool.query(
        'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
        [user.id, newRefreshToken, newExpiresAt]
    );

    return {
        user,
        token: newAccessToken,
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
    };
};

// 4. Revoke Refresh Token on Logout
export const revokeRefreshToken = async (refreshToken) => {
    if (refreshToken) {
        await pool.query('DELETE FROM refresh_tokens WHERE token = ?', [refreshToken]).catch(() => {});
    }
    return { success: true };
};

// 5. Update User Profile & Account Settings
export const updateProfile = async (userId, { full_name, email, current_password, new_password }) => {
    if (new_password) await initRefreshTokenTable();
    // 1. Fetch current user
    const [rows] = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.password_hash, u.is_active, r.name as role
         FROM users u
         LEFT JOIN user_roles ur ON u.id = ur.user_id
         LEFT JOIN roles r ON ur.role_id = r.id
         WHERE u.id = ?`,
        [userId]
    );

    if (rows.length === 0) {
        const error = new Error('User account not found');
        error.statusCode = 404;
        throw error;
    }

    const user = rows[0];

    // 2. Validate email uniqueness if changed
    if (email && email.toLowerCase() !== user.email.toLowerCase()) {
        const [existing] = await pool.query('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
        if (existing.length > 0) {
            const error = new Error('This email address is already taken by another account');
            error.statusCode = 409;
            error.code = 'DUPLICATE_EMAIL';
            throw error;
        }
    }

    // 3. Password change handling
    let newPasswordHash = null;
    if (new_password) {
        if (!current_password) {
            const error = new Error('Current password is required to set a new password');
            error.statusCode = 400;
            error.code = 'CURRENT_PASSWORD_REQUIRED';
            throw error;
        }

        const isMatch = await bcrypt.compare(current_password, user.password_hash);
        if (!isMatch) {
            const error = new Error('Current password does not match');
            error.statusCode = 400;
            error.code = 'INVALID_CURRENT_PASSWORD';
            throw error;
        }

        if (new_password.length < 6) {
            const error = new Error('New password must be at least 6 characters long');
            error.statusCode = 400;
            throw error;
        }

        newPasswordHash = await bcrypt.hash(new_password, 10);
    }

    const updatedFullName = full_name?.trim() || user.full_name;
    const updatedEmail = email?.trim()?.toLowerCase() || user.email;

    const updatedUser = {
        id: user.id,
        full_name: updatedFullName,
        email: updatedEmail,
        role: user.role,
        is_active: user.is_active
    };

    const connection = await pool.getConnection();
    let refreshToken = null;
    try {
        await connection.beginTransaction();
        if (newPasswordHash) {
            await connection.query(
                'UPDATE users SET full_name = ?, email = ?, password_hash = ? WHERE id = ?',
                [updatedFullName, updatedEmail, newPasswordHash, userId]
            );
            // Changing the password revokes every existing session, then keeps this browser signed in.
            await connection.query('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
            refreshToken = generateRefreshToken(updatedUser);
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + 7);
            await connection.query(
                'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)',
                [userId, refreshToken, expiresAt]
            );
        } else {
            await connection.query(
                'UPDATE users SET full_name = ?, email = ? WHERE id = ?',
                [updatedFullName, updatedEmail, userId]
            );
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    const token = generateAccessToken(updatedUser);
    return { user: updatedUser, token, accessToken: token, ...(refreshToken ? { refreshToken } : {}) };
};

export const requestPasswordReset = async (email) => {
    await initPasswordResetTable();
    const [users] = await pool.query(
        'SELECT id, full_name, email FROM users WHERE email = ? AND is_active = 1 LIMIT 1',
        [String(email).trim().toLowerCase()]
    );
    if (users.length === 0) return;

    const user = users[0];
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.query('DELETE FROM password_reset_tokens WHERE user_id = ?', [user.id]);
        await connection.query(
            'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))',
            [user.id, tokenHash]
        );
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    const frontendUrl = String(process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
    try {
        await sendPasswordResetEmail({ recipient: user.email, name: user.full_name, resetUrl });
    } catch (error) {
        // Keep the public response identical for existing and unknown email addresses.
        console.error('Password reset email delivery failed:', error.code || error.message);
    }
};

export const resetPassword = async ({ token, new_password }) => {
    await initPasswordResetTable();
    await initRefreshTokenTable();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const passwordHash = await bcrypt.hash(new_password, 10);
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.query(
            `SELECT prt.id, prt.user_id
             FROM password_reset_tokens prt
             JOIN users u ON u.id = prt.user_id
             WHERE prt.token_hash = ? AND prt.expires_at > NOW() AND u.is_active = 1
             FOR UPDATE`,
            [tokenHash]
        );
        if (rows.length === 0) {
            const error = new Error('This password reset link is invalid, expired, or already used. Request a new link.');
            error.statusCode = 400;
            error.code = 'INVALID_RESET_TOKEN';
            throw error;
        }

        const userId = rows[0].user_id;
        await connection.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
        await connection.query('DELETE FROM password_reset_tokens WHERE user_id = ?', [userId]);
        await connection.query('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

