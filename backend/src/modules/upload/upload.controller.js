const multer = require('multer');
const asyncHandler = require('../../utils/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');
const service = require('./upload.service');

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req, file, cb) => {
    const mime = file.mimetype || '';
    const isMediaMime =
      mime.startsWith('image/') ||
      mime.startsWith('video/') ||
      mime === 'application/pdf';
    const isMediaExt = /\.(jpe?g|png|webp|gif|heic|heif|avif|mp4|mov|webm|m4v|pdf)$/i.test(file.originalname || '');
    if (isMediaMime || ((mime === '' || mime === 'application/octet-stream') && isMediaExt)) {
      cb(null, true);
    } else {
      cb(new ApiError(400, 'Only image, video, and PDF files are allowed'), false);
    }
  },
});

const uploadSingle = asyncHandler(async (req, res) => {
  const file = req.file || (req.files && req.files[0]) || (req.files && Object.values(req.files).flat()[0]);
  if (!file) {
    if (req.body?.url || req.body?.image) {
      return res.status(200).json(new ApiResponse(200, { url: req.body.url || req.body.image }, 'File received'));
    }
    throw new ApiError(400, 'No file uploaded');
  }
  const data = await service.uploadMediaFile(file);
  res.status(200).json(new ApiResponse(200, data, 'File uploaded successfully'));
});

const uploadMultiple = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) throw new ApiError(400, 'No files uploaded');
  const results = await Promise.all(req.files.map((file) => service.uploadMediaFile(file)));
  res.status(200).json(new ApiResponse(200, results, 'Files uploaded successfully'));
});

module.exports = {
  upload,
  uploadSingle,
  uploadMultiple,
};
