const fs = require('fs');
const path = require('path');
const cloudinary = require('../../config/cloudinary');
const env = require('../../config/env');
const ApiError = require('../../utils/ApiError');

async function uploadImage(file) {
  return uploadMediaFile(file);
}

async function uploadMediaFile(file) {
  if (!file) {
    throw new ApiError(400, 'No file provided');
  }

  const isVideo = file.mimetype.startsWith('video/');
  const isPdf = file.mimetype === 'application/pdf';

  // Send the original bytes. A base64 data URI is about a third larger and
  // keeps the request open long enough for several phone photos to time out.
  if (env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret) {
    try {
      const result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'ama-yaar',
            resource_type: isVideo ? 'video' : (isPdf ? 'raw' : 'image'),
          },
          (err, uploaded) => {
            if (err) reject(err);
            else resolve(uploaded);
          }
        );
        stream.end(file.buffer);
      });
      return {
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
        format: result.format,
        bytes: result.bytes,
      };
    } catch (err) {
      console.warn('Cloudinary upload failed, using local storage fallback:', err.message);
    }
  }

  // Fallback: Save locally to public/uploads (skip /tmp in serverless since it's ephemeral and not served)
  try {
    const uploadDir = path.join(__dirname, '../../../public/uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const prefix = isVideo ? 'video' : (isPdf ? 'pdf' : 'img');
    const ext = path.extname(file.originalname || '') || (isVideo ? '.mp4' : (isPdf ? '.pdf' : '.jpg'));
    const filename = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    const filePath = path.join(uploadDir, filename);

    fs.writeFileSync(filePath, file.buffer);

    return {
      url: `/uploads/${filename}`,
      filename,
    };
  } catch (fsWriteErr) {
    throw new ApiError(500, 'Could not store the uploaded file. Try a smaller image.');
  }
}

module.exports = { uploadImage, uploadMediaFile };
