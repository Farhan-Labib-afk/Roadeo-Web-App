import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { requestStudentVerification, confirmStudentVerification } from '../services/student.service.js';

const router = Router();

// POST /api/student/verify-request
router.post('/verify-request', authenticate, validate(z.object({
  studentEmail: z.string().email().endsWith('@ucalgary.ca'),
})), async (req, res, next) => {
  try {
    await requestStudentVerification(req.user!.userId, req.body.studentEmail);
    res.status(200).json({ message: 'Verification email sent to your UofC inbox' });
  } catch (err) { next(err); }
});

// GET /api/student/verify-confirm?token=xxx
router.get('/verify-confirm', async (req, res, next) => {
  try {
    const token = z.string().min(1).parse(req.query.token);
    const result = await confirmStudentVerification(token);
    res.status(200).json({ message: 'Student status verified!', ...result });
  } catch (err) { next(err); }
});

export default router;