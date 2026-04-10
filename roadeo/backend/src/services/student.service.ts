import crypto from 'crypto';
import { eq, and, gt, isNull } from 'drizzle-orm';
import { db } from '../config/database.js';
import { userProfiles, studentVerificationTokens } from '../db/schema.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendEmail } from './email.service.js'; // your mailer (nodemailer, Resend, etc.)

const UCALGARY_DOMAIN = '@ucalgary.ca';
const TOKEN_TTL_MINUTES = 30;

export async function requestStudentVerification(userId: string, studentEmail: string) {
  // 1. Enforce the domain
  if (!studentEmail.toLowerCase().endsWith(UCALGARY_DOMAIN)) {
    throw new AppError(400, 'INVALID_STUDENT_EMAIL', 'Must use a @ucalgary.ca email address');
  }

  // 2. Ensure no one else has already verified this student email
  const alreadyClaimed = await db.select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(and(
      eq(userProfiles.studentEmail, studentEmail.toLowerCase()),
      eq(userProfiles.studentVerified, true)
    ))
    .limit(1);

  if (alreadyClaimed.length > 0 && alreadyClaimed[0].userId !== userId) {
    throw new AppError(409, 'STUDENT_EMAIL_TAKEN', 'This student email is already verified on another account');
  }

  // 3. Generate a secure token
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000);
  const id = `svt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  await db.insert(studentVerificationTokens).values({
    id, userId, studentEmail: studentEmail.toLowerCase(), token, expiresAt,
  });

  // 4. Send email to the ucalgary.ca inbox
  const verifyUrl = `${process.env.FRONTEND_URL}/verify-student?token=${token}`;
  await sendEmail({
    to: studentEmail,
    subject: 'Verify your University of Calgary student status on Roadeo',
    html: `<p>Click the link below to verify your student status. It expires in ${TOKEN_TTL_MINUTES} minutes.</p>
           <a href="${verifyUrl}">${verifyUrl}</a>`,
  });
}

export async function confirmStudentVerification(token: string) {
  const now = new Date();

  const rows = await db.select()
    .from(studentVerificationTokens)
    .where(and(
      eq(studentVerificationTokens.token, token),
      isNull(studentVerificationTokens.usedAt),
      gt(studentVerificationTokens.expiresAt, now)
    ))
    .limit(1);

  if (rows.length === 0) {
    throw new AppError(400, 'INVALID_OR_EXPIRED_TOKEN', 'This verification link is invalid or has expired');
  }

  const row = rows[0];

  await db.transaction(async (tx) => {
    // Mark token as used
    await tx.update(studentVerificationTokens)
      .set({ usedAt: now })
      .where(eq(studentVerificationTokens.id, row.id));

    // Stamp the user profile
    await tx.update(userProfiles)
      .set({
        studentEmail: row.studentEmail,
        studentVerified: true,
        studentVerifiedAt: now,
      })
      .where(eq(userProfiles.userId, row.userId));
  });

  return { userId: row.userId, studentEmail: row.studentEmail };
}