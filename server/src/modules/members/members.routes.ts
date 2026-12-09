import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { createMemberSchema, memberQuerySchema, updateMemberSchema } from '@fitledger/shared';
import { uploadsDir } from '../../config/paths.js';
import { requireAuth, requireCsrf, requireFeature } from '../../middleware/auth.js';
import {
  asyncHandler,
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../../middleware/validate.js';
import { BadRequestError } from '../../utils/errors.js';
import * as membersController from './members.controller.js';

const memberPhotoDir = path.join(uploadsDir, 'members');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(memberPhotoDir, { recursive: true });
    cb(null, memberPhotoDir);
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
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      cb(new BadRequestError('Only JPEG, PNG, and WebP images are supported'));
      return;
    }
    cb(null, true);
  },
});

export const membersRouter = Router();

membersRouter.use(requireAuth, requireFeature('members'), requireCsrf);

membersRouter.get('/', validateQuery(memberQuerySchema), asyncHandler(membersController.list));
membersRouter.get(
  '/export.csv',
  requireFeature('dataExport'),
  validateQuery(memberQuerySchema),
  asyncHandler(membersController.exportCsv),
);
membersRouter.post('/', validateBody(createMemberSchema), asyncHandler(membersController.create));
membersRouter.get('/:id', validateUuidParam('id'), asyncHandler(membersController.profile));
membersRouter.patch(
  '/:id',
  validateUuidParam('id'),
  validateBody(updateMemberSchema),
  asyncHandler(membersController.update),
);
membersRouter.post(
  '/:id/photo',
  validateUuidParam('id'),
  upload.single('photo'),
  asyncHandler(membersController.uploadPhoto),
);
membersRouter.post('/:id/archive', validateUuidParam('id'), asyncHandler(membersController.archive));
membersRouter.post('/:id/restore', validateUuidParam('id'), asyncHandler(membersController.restore));
