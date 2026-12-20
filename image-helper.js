/**
 * KTECH Home Appliances - Shared Image Organization, Validation & Naming Engine
 * Enforces standardized folders & formats:
 *   - Images/Home/
 *   - Images/categories/
 *   - Images/<Specific Category>/<Product Name>/<Product_name>.<ext>
 */

const fs = require('fs');
const path = require('path');

/**
 * Sanitize a string to be safe as a folder name segment across macOS/Linux/Windows.
 */
function sanitizeFolderSegment(name, fallback = 'General') {
  const clean = String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '');
  return clean || fallback;
}

/**
 * Convert Product Name into strict `Product_name` underscore filename format.
 */
function toProductFileBase(productName) {
  const clean = String(productName || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'KTECH_Product';
}

/**
 * Detect actual binary image format from magic header bytes.
 * Ensures files always match their true format extension (.jpg, .png, .webp, .gif).
 */
function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
    buffer.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  // GIF: "GIF8"
  if (buffer.slice(0, 4).toString('ascii') === 'GIF8') {
    return { ext: '.gif', mime: 'image/gif' };
  }
  return null;
}

/**
 * Resolve true extension for an existing image file on disk via magic bytes,
 * falling back to its current extension if valid.
 */
function getVerifiedFileExt(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    const fmt = detectImageFormat(buf);
    if (fmt) return fmt.ext;
  } catch (_) {}
  const ext = path.extname(filePath).toLowerCase();
  return ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)
    ? (ext === '.jpeg' ? '.jpg' : ext)
    : '.jpg';
}

/**
 * Build web URL path for a product image inside:
 * /Images/<Category Name>/<Product Name>/<Product_name>[_N].<ext>
 */
function buildProductImageWebPath(categoryName, productName, ext, index = 0) {
  const catSeg = sanitizeFolderSegment(categoryName, 'Cookware');
  const prodSeg = sanitizeFolderSegment(productName, 'Product');
  const fileBase = toProductFileBase(productName);
  const safeExt = ext === '.jpeg' ? '.jpg' : (ext || '.jpg').toLowerCase();
  const fileName = index > 0 ? `${fileBase}_${index + 1}${safeExt}` : `${fileBase}${safeExt}`;
  return `/Images/${catSeg}/${prodSeg}/${fileName}`;
}

/**
 * Safely resolve a web path (/Images/...) to absolute disk path inside baseDir.
 */
function resolveWebToDisk(baseDir, webPath) {
  if (!webPath || typeof webPath !== 'string') return null;
  if (webPath.startsWith('http://') || webPath.startsWith('https://') || webPath.startsWith('data:')) {
    return null;
  }
  const cleanRel = decodeURIComponent(webPath).replace(/^\/+/, '');
  const full = path.resolve(baseDir, cleanRel);
  if (!full.startsWith(path.resolve(baseDir) + path.sep)) return null;
  return full;
}

/**
 * Decode and validate a base64 / data-URL image upload payload.
 */
function decodeImageUpload(dataUrlOrBase64, maxBytes = 8 * 1024 * 1024) {
  if (!dataUrlOrBase64 || typeof dataUrlOrBase64 !== 'string') {
    throw new Error('Missing image upload payload');
  }

  let rawBase64 = dataUrlOrBase64.trim();
  const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    rawBase64 = dataUrlMatch[2];
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded image buffer is empty');
  }
  if (buffer.length > maxBytes) {
    throw new Error(`Uploaded image exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit`);
  }

  const fmt = detectImageFormat(buffer);
  if (!fmt) {
    throw new Error('Invalid image format. Only PNG, JPG/JPEG, WEBP, and GIF images are supported.');
  }

  return { buffer, ext: fmt.ext, mime: fmt.mime };
}

/**
 * Resolve a non-colliding webPath when deploying on read-only static hosts (e.g. Vercel)
 * where files built into avoidStaticDir would otherwise shadow runtime updates.
 */
function avoidStaticCollision(webPath, avoidStaticDir) {
  if (!avoidStaticDir) return webPath;
  const staticCandidate = resolveWebToDisk(avoidStaticDir, webPath);
  if (!staticCandidate || !fs.existsSync(staticCandidate)) return webPath;
  const parsed = path.posix.parse(webPath);
  const ts = Date.now().toString(36);
  return `${parsed.dir}/${parsed.name}_${ts}${parsed.ext}`;
}

/**
 * Save a base64 uploaded image to Images/<Category Name>/<Product Name>/<Product_name>[_N].<ext>
 */
function saveProductUploadedImage({
  baseDir,
  categoryName,
  productName,
  dataUrlOrBase64,
  index = 0,
  avoidStaticDir = null,
  returnMeta = false
}) {
  const { buffer, ext, mime } = decodeImageUpload(dataUrlOrBase64);
  let webPath = buildProductImageWebPath(categoryName, productName, ext, index);
  webPath = avoidStaticCollision(webPath, avoidStaticDir);
  const diskPath = resolveWebToDisk(baseDir, webPath);
  fs.mkdirSync(path.dirname(diskPath), { recursive: true });
  fs.writeFileSync(diskPath, buffer);

  return returnMeta ? { webPath, buffer, mime } : webPath;
}

/**
 * Save a base64 uploaded blog image (banner or cover) into /Images/Blogs/<Blog_title>[_variant].<ext>
 */
function saveBlogUploadedImage({
  baseDir,
  blogTitle,
  variant = 'banner',
  dataUrlOrBase64,
  avoidStaticDir = null,
  returnMeta = false
}) {
  const { buffer, ext, mime } = decodeImageUpload(dataUrlOrBase64);
  const fileBase = toProductFileBase(blogTitle || 'KTECH_Blog');
  const tag = variant === 'cover' ? 'cover' : 'banner';
  let webPath = `/Images/Blogs/${fileBase}_${tag}_${Date.now().toString(36)}${ext}`;
  webPath = avoidStaticCollision(webPath, avoidStaticDir);
  const diskPath = resolveWebToDisk(baseDir, webPath);
  fs.mkdirSync(path.dirname(diskPath), { recursive: true });
  fs.writeFileSync(diskPath, buffer);
  return returnMeta ? { webPath, buffer, mime } : webPath;
}

/**
 * Save a base64 uploaded category image into Images/categories/<Category_name>.<ext>
 */
function saveCategoryUploadedImage({
  baseDir,
  categoryName,
  dataUrlOrBase64,
  avoidStaticDir = null,
  returnMeta = false
}) {
  const { buffer, ext, mime } = decodeImageUpload(dataUrlOrBase64);
  const fileName = `${toProductFileBase(categoryName)}${ext}`;
  let webPath = `/Images/categories/${fileName}`;
  webPath = avoidStaticCollision(webPath, avoidStaticDir);
  const diskPath = resolveWebToDisk(baseDir, webPath);
  fs.mkdirSync(path.dirname(diskPath), { recursive: true });
  fs.writeFileSync(diskPath, buffer);
  return returnMeta ? { webPath, buffer, mime } : webPath;
}

/**
 * Save a base64 uploaded blog image (banner or cover) into /Images/Blogs/<Blog_title>[_variant].<ext>
 */
function saveBlogUploadedImage({
  baseDir,
  blogTitle,
  variant = 'banner',
  dataUrlOrBase64,
  avoidStaticDir = null,
  returnMeta = false
}) {
  const { buffer, ext, mime } = decodeImageUpload(dataUrlOrBase64);
  const fileBase = toProductFileBase(blogTitle || 'KTECH_Blog');
  const tag = variant === 'cover' ? 'cover' : 'banner';
  let webPath = `/Images/Blogs/${fileBase}_${tag}_${Date.now().toString(36)}${ext}`;
  webPath = avoidStaticCollision(webPath, avoidStaticDir);
  const diskPath = resolveWebToDisk(baseDir, webPath);
  fs.mkdirSync(path.dirname(diskPath), { recursive: true });
  fs.writeFileSync(diskPath, buffer);
  return returnMeta ? { webPath, buffer, mime } : webPath;
}

/**
 * Remove empty directory cleanly (only inside Images/<cat>/<prod> structure).
 */
function cleanupEmptyProductDir(baseDir, dirPath) {
  try {
    if (!dirPath) return;
    const imagesRoot = path.resolve(baseDir, 'Images');
    const resolved = path.resolve(dirPath);
    if (!resolved.startsWith(imagesRoot + path.sep)) return;
    if (fs.existsSync(resolved) && fs.readdirSync(resolved).length === 0) {
      fs.rmdirSync(resolved);
      const parent = path.dirname(resolved);
      if (parent !== imagesRoot && fs.existsSync(parent) && fs.readdirSync(parent).length === 0) {
        fs.rmdirSync(parent);
      }
    }
  } catch (_) {}
}

/**
 * Copy/Rename existing product main image and gallery images to match:
 *   Images/<targetCategoryName>/<targetProductName>/<Target_Product_Name>[_N].<ext>
 * Automatically cleans up stale files/folders when product is renamed or moved.
 */
function syncProductImages({
  baseDir,
  targetCategoryName,
  targetProductName,
  currentImage,
  currentGallery = [],
  skipMainSync = false
}) {
  const catSeg = sanitizeFolderSegment(targetCategoryName, 'Cookware');
  const prodSeg = sanitizeFolderSegment(targetProductName, 'Product');
  const targetDirDisk = path.join(baseDir, 'Images', catSeg, prodSeg);
  fs.mkdirSync(targetDirDisk, { recursive: true });

  const dirsToCleanup = new Set();
  const movedAssets = [];
  const isInsideProductTree = webP =>
    webP &&
    webP.startsWith('/Images/') &&
    !webP.startsWith('/Images/Home/') &&
    !webP.startsWith('/Images/categories/');

  let finalMainImage = currentImage;

  if (!skipMainSync && currentImage) {
    const srcDisk = resolveWebToDisk(baseDir, currentImage);
    if (srcDisk && fs.existsSync(srcDisk)) {
      const ext = getVerifiedFileExt(srcDisk);
      const expectedWeb = buildProductImageWebPath(targetCategoryName, targetProductName, ext, 0);
      const expectedDisk = resolveWebToDisk(baseDir, expectedWeb);

      if (path.resolve(srcDisk) !== path.resolve(expectedDisk)) {
        fs.copyFileSync(srcDisk, expectedDisk);
        movedAssets.push({ from: currentImage, to: expectedWeb });
        if (isInsideProductTree(currentImage)) {
          try {
            fs.unlinkSync(srcDisk);
            dirsToCleanup.add(path.dirname(srcDisk));
          } catch (_) {}
        }
      }
      finalMainImage = expectedWeb;
    }
  }

  // Sync extra gallery items if any
  const rawGallery = Array.isArray(currentGallery) && currentGallery.length > 0
    ? currentGallery
    : [finalMainImage];

  const finalGallery = [];
  rawGallery.forEach((gPath, idx) => {
    if (idx === 0 && finalMainImage) {
      finalGallery.push(finalMainImage);
      return;
    }
    const srcDisk = resolveWebToDisk(baseDir, gPath);
    if (srcDisk && fs.existsSync(srcDisk)) {
      const ext = getVerifiedFileExt(srcDisk);
      const expectedWeb = buildProductImageWebPath(targetCategoryName, targetProductName, ext, idx);
      const expectedDisk = resolveWebToDisk(baseDir, expectedWeb);

      if (path.resolve(srcDisk) !== path.resolve(expectedDisk)) {
        fs.copyFileSync(srcDisk, expectedDisk);
        movedAssets.push({ from: gPath, to: expectedWeb });
        if (isInsideProductTree(gPath)) {
          try {
            fs.unlinkSync(srcDisk);
            dirsToCleanup.add(path.dirname(srcDisk));
          } catch (_) {}
        }
      }
      finalGallery.push(expectedWeb);
    } else if (gPath) {
      finalGallery.push(gPath);
    }
  });

  dirsToCleanup.forEach(d => cleanupEmptyProductDir(baseDir, d));

  return {
    image: finalMainImage,
    gallery: finalGallery.filter(Boolean),
    movedAssets
  };
}

/**
 * Delete product's dedicated image directory files when product is deleted.
 */
function deleteProductImages({ baseDir, categoryName, productName, image, gallery = [] }) {
  const dirsToCheck = new Set();
  const allPaths = [image, ...(Array.isArray(gallery) ? gallery : [])].filter(Boolean);

  allPaths.forEach(p => {
    if (
      p.startsWith('/Images/') &&
      !p.startsWith('/Images/Home/') &&
      !p.startsWith('/Images/categories/')
    ) {
      const disk = resolveWebToDisk(baseDir, p);
      if (disk && fs.existsSync(disk)) {
        try {
          fs.unlinkSync(disk);
          dirsToCheck.add(path.dirname(disk));
        } catch (_) {}
      }
    }
  });

  const expectedDir = path.join(
    baseDir,
    'Images',
    sanitizeFolderSegment(categoryName, 'Cookware'),
    sanitizeFolderSegment(productName, 'Product')
  );
  dirsToCheck.add(expectedDir);
  dirsToCheck.forEach(d => cleanupEmptyProductDir(baseDir, d));
}

module.exports = {
  sanitizeFolderSegment,
  toProductFileBase,
  detectImageFormat,
  decodeImageUpload,
  getVerifiedFileExt,
  buildProductImageWebPath,
  resolveWebToDisk,
  saveProductUploadedImage,
  saveCategoryUploadedImage,
  saveBlogUploadedImage,
  syncProductImages,
  deleteProductImages
};
