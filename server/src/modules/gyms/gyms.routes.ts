import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { updateGymProfileSchema } from '@fitledger/shared';
import { uploadsDir } from '../../config/paths.js';
import { requireAuth, requireCsrf, requireFeature, requireRole } from '../../middleware/auth.js';
import { asyncHandler, validateBody } from '../../middleware/validate.js';
import { BadRequestError } from '../../utils/errors.js';
import * as gymsController from './gyms.controller.js';

const logoDir = path.join(uploadsDir, 'logos');

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(logoDir, { recursive: true });
      cb(null, logoDir);
    },
    filename: (_req, file, cb) => {
      const ext =
        file.mimetype === 'image/png'
          ? '.png'
          : file.mimetype === 'image/webp'
            ? '.webp'
            : '.jpg';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(new BadRequestError('Only JPEG, PNG, and WebP images are supported'));
      return;
    }
    cb(null, true);
  },
});

export const gymsRouter = Router();

gymsRouter.use(requireAuth, requireCsrf);

gymsRouter.get('/current', asyncHandler(gymsController.getCurrent));
gymsRouter.put(
  '/current',
  requireRole('OWNER', 'MANAGER'),
  validateBody(updateGymProfileSchema),
  asyncHandler(gymsController.updateCurrent),
);
gymsRouter.post(
  '/current/logo',
  requireRole('OWNER', 'MANAGER'),
  upload.single('logo'),
  asyncHandler(gymsController.uploadLogo),
);
gymsRouter.get(
  '/current/export',
  requireRole('OWNER'),
  requireFeature('dataExport'),
  asyncHandler(gymsController.exportData),
);
