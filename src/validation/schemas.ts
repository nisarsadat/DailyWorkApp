import { z } from 'zod';

/**
 * Shared validation schemas using Zod.
 * Used by React Hook Form for consistent validation across the app.
 */

/**
 * Email validation.
 */
export const emailSchema = z
  .string()
  .min(1, 'Email is required')
  .email('Please enter a valid email address');

/**
 * Password validation — at least 8 characters.
 */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be less than 128 characters');

/**
 * Login form schema.
 */
export const loginFormSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type LoginFormInput = z.infer<typeof loginFormSchema>;

/**
 * Sign-up form schema.
 */
export const signupFormSchema = z
  .object({
    name: z.string().min(1, 'Name is required').max(100, 'Name is too long'),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type SignupFormInput = z.infer<typeof signupFormSchema>;

/**
 * Account form schema.
 */
export const accountFormSchema = z.object({
  name: z.string().min(1, 'Account name is required').max(100),
  type: z.enum(['cash', 'bank', 'mobile_wallet', 'savings', 'other']),
  currency: z.string().min(3).max(5).default('AFN'),
  initialBalance: z.number().default(0),
});

export type AccountFormInput = z.infer<typeof accountFormSchema>;

/**
 * Transaction form schema.
 */
export const transactionFormSchema = z.object({
  amount_cents: z.number().min(1, 'Amount must be greater than 0'),
  type: z.enum(['income', 'expense', 'transfer']),
  account_id: z.string().uuid('Please select an account'),
  category_id: z.string().uuid('Please select a category'),
  description: z.string().max(500).optional(),
  transaction_date: z.string().datetime().or(z.date()),
  to_account_id: z.string().uuid().optional().nullable(),
  loan_id: z.string().uuid().optional().nullable(),
});

export type TransactionFormInput = z.infer<typeof transactionFormSchema>;

/**
 * Loan form schema.
 */
export const loanFormSchema = z.object({
  contact_name: z.string().min(1, 'Contact name is required').max(200),
  contact_phone: z.string().max(20).optional().nullable(),
  type: z.enum(['lent', 'borrowed']),
  principal_cents: z.number().min(1, 'Principal must be greater than 0'),
  interest_rate: z.number().min(0).max(100).default(0),
  currency: z.string().min(3).max(5).default('AFN'),
  description: z.string().max(500).optional().nullable(),
  loan_date: z.string().datetime().or(z.date()),
  due_date: z.string().datetime().or(z.date()).optional().nullable(),
  account_id: z.string().uuid().optional().nullable(),
});

export type LoanFormInput = z.infer<typeof loanFormSchema>;

/**
 * Loan repayment schema.
 */
export const loanRepaymentSchema = z.object({
  amount_cents: z.number().min(1, 'Repayment amount must be greater than 0'),
  account_id: z.string().uuid('Please select an account'),
  date: z.string().datetime().or(z.date()),
});

export type LoanRepaymentInput = z.infer<typeof loanRepaymentSchema>;
