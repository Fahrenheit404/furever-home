const multer = require('multer');
const sharp = require('sharp');
const { randomUUID, timingSafeEqual } = require('node:crypto');
const { mkdir, writeFile, unlink } = require('node:fs/promises');
const path = require('node:path');
const { fail, HttpError } = require('../utils/validation');

const PHOTO_LIMIT = 5 * 1024 * 1024;
function isPetUpload(req) {
  return (
    req.method === 'POST' &&
    /^\/staff\/pets\/(?:new|\d+\/edit)\/?$/.test(req.path) &&
    req.is('multipart/form-data')
  );
}
function verifyCsrf(req) {
  const supplied = Buffer.from(typeof req.body?.csrf === 'string' ? req.body.csrf : '');
  const expected = Buffer.from(req.session.csrf);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
    fail(400, 'The form expired. Reload the page and try again.');
}
function photoUploads(directory) {
  const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: PHOTO_LIMIT, files: 1, fields: 20, fieldSize: 4096, parts: 22 },
    fileFilter(req, file, callback) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype))
        return callback(new HttpError(400, 'Choose a JPG, PNG, or WebP image.'));
      callback(null, true);
    },
  }).single('photo');
  return {
    // Only attached to staff create/edit routes, after the role guard.
    parse(req, res, next) {
      parser(req, res, (error) => {
        if (error) {
          if (error.code === 'LIMIT_FILE_SIZE')
            return next(
              new HttpError(413, 'The photo is too large. Choose an image smaller than 5 MB.'),
            );
          return next(
            error instanceof HttpError
              ? error
              : new HttpError(400, 'Upload one JPG, PNG, or WebP photo, up to 5 MB.'),
          );
        }
        try {
          verifyCsrf(req);
          res.locals.request.form = req.body;
          next();
        } catch (error) {
          next(error);
        }
      });
    },
    async store(file) {
      if (!file) return null;
      let output;
      try {
        const image = sharp(file.buffer, { limitInputPixels: 20_000_000, failOn: 'warning' });
        const metadata = await image.metadata();
        if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1)
          fail(400, 'Choose a single JPG, PNG, or WebP photo.');
        // Decode the file, apply camera orientation, strip metadata, and save a
        // standardized image. Never use a client's filename as a storage path.
        output = await image
          .rotate()
          .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85 })
          .toBuffer();
      } catch (error) {
        if (error instanceof HttpError) throw error;
        fail(
          400,
          'This file could not be read as a photo. Choose a valid JPG, PNG, or WebP image, up to 20 megapixels.',
        );
      }
      await mkdir(directory, { recursive: true });
      const filename = randomUUID() + '.webp';
      await writeFile(path.join(directory, filename), output, { flag: 'wx' });
      return '/uploads/pets/' + filename;
    },
    async remove(url) {
      // Existing HTTPS seed images and other files must never be deleted.
      if (!/^\/uploads\/pets\/[a-f0-9-]{36}\.webp$/.test(url || '')) return;
      try {
        await unlink(path.join(directory, path.basename(url)));
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn('Could not remove an unused pet photo.');
      }
    },
  };
}

module.exports = { PHOTO_LIMIT, isPetUpload, verifyCsrf, photoUploads };

module.exports.parsePhoto = (req, res, next) => req.app.locals.uploads.parse(req, res, next);
