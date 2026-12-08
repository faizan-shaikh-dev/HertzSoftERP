import { z } from 'zod';

export const registerSchema = z.object({
  full_name: z.string().min(2, 'Full name must be at least 2 characters'),
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters long')
});

export const loginSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required')
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required')
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Please provide a valid email address').transform((value) => value.trim().toLowerCase())
});

export const resetPasswordSchema = z.object({
  token: z.string().min(32, 'The password reset link is invalid or expired'),
  new_password: z.string().min(6, 'Password must be at least 6 characters long'),
  confirm_password: z.string().min(1, 'Please confirm your new password')
}).refine((value) => value.new_password === value.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password']
});
