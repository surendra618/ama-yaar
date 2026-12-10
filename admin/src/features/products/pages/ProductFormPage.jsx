import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowLeft,
  Save,
  X,
  Plus,
  Upload,
  Image as ImageIcon,
  Link as LinkIcon,
  Sparkles,
  Check,
  Trash2,
  ListChecks,
  Layers,
  ShieldCheck,
  FileText,
  RotateCcw,
  Eye,
  Tag,
  Ruler,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  fetchCategoriesForSelect,
  fetchProductById,
  createProduct,
  updateProduct,
  clearCurrentProduct,
} from '../productsSlice';
import { uploadMedia } from '../../../lib/uploadMedia';
import UploadProgress from '../../../components/UploadProgress';
import { fileDropProps, isImageFile } from '../../../lib/fileDrop';
import getMediaUrl from '../../../utils/mediaUrl';
import toast from '../../../utils/toast';
import SizeChartPreviewModal from '../components/SizeChartPreviewModal';
import CustomerProductPreview from '../components/CustomerProductPreview';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

function fileLabel(file) {
  const name = String(file?.name || '').trim();
  return name || 'This file';
}

function sizeLabel(bytes) {
  const mb = bytes / (1024 * 1024);
  if (!Number.isFinite(mb) || mb <= 0) return '0MB';
  return mb >= 10 ? `${Math.round(mb)}MB` : `${mb.toFixed(1)}MB`;
}

function toastIssues(issues) {
  const unique = [...new Set(issues.filter(Boolean))];
  if (!unique.length) return;
  if (unique.length === 1) {
    toast.error(unique[0]);
    return;
  }
  const listed = unique.slice(0, 3).join(' ');
  const hidden = unique.length - 3;
  toast.error(hidden > 0 ? `${listed} ${hidden} more file${hidden === 1 ? '' : 's'} could not be used.` : listed);
}

function uploadErrorMessage(err, name) {
  const status = err?.response?.status;
  const serverMessage = err?.response?.data?.message;
  if (!err?.response) {
    if (err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')) {
      return `The upload of "${name}" timed out. Try that file again.`;
    }
    return `Could not reach the server while uploading "${name}". Check your connection and try again.`;
  }
  if (status === 413 || /too large|file size|50\s?mb/i.test(serverMessage || '')) {
    return `"${name}" is over the 50MB limit.`;
  }
  if (status === 401) {
    return 'Your session expired. Sign in again, then upload the file.';
  }
  if (serverMessage) return `"${name}": ${serverMessage}`;
  return `Could not upload "${name}".`;
}

function imageUrlError(value, existing = []) {
  if (!value) return 'Paste an image link first.';
  if (value.startsWith('data:')) {
    return 'Pasted image data is too large to save. Upload the photo as a file instead.';
  }
  if (!/^https?:\/\//i.test(value)) {
    return 'Use a full image link that starts with http:// or https://.';
  }
  if (existing.includes(value)) return 'That image is already on this product.';
  return '';
}

async function compressImageFile(file) {
  if (file?.type === 'image/gif') return { file, resized: false };
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) return { file, resized: false };
    const name = (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg';
    return { file: new File([blob], name, { type: 'image/jpeg' }), resized: true };
  } catch {
    return { file, resized: false };
  }
}

async function prepareImageUpload(file) {
  const name = fileLabel(file);
  if (!isImageFile(file)) {
    return { error: `"${name}" is not an image. Use JPG, PNG, WEBP, GIF, or HEIC.` };
  }
  if (!file.size) return { error: `"${name}" is empty.` };
  if (file.type === 'image/gif') {
    if (file.size > MAX_UPLOAD_BYTES) {
      return { error: `"${name}" is ${sizeLabel(file.size)}. GIFs are not resized and must be under 50MB.` };
    }
    return { file };
  }
  const { file: prepared, resized } = await compressImageFile(file);
  if (prepared.size > MAX_UPLOAD_BYTES) {
    return {
      error: resized
        ? `"${name}" is still ${sizeLabel(prepared.size)} after resizing. Each photo must be under 50MB.`
        : `"${name}" is ${sizeLabel(file.size)} and could not be resized. Each photo must be under 50MB.`,
    };
  }
  const warning = !resized && file.size > 8 * 1024 * 1024
    ? `"${name}" could not be resized, so the original ${sizeLabel(file.size)} file will be uploaded.`
    : '';
  return { file: prepared, warning };
}

function preparePdfUpload(file) {
  const name = fileLabel(file);
  const isPdf = file?.type === 'application/pdf' || /\.pdf$/i.test(file?.name || '');
  if (!isPdf) return { error: `"${name}" is not a PDF.` };
  if (!file.size) return { error: `"${name}" is empty.` };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: `"${name}" is ${sizeLabel(file.size)}. A PDF must be under 50MB.` };
  }
  return { file };
}

async function storeImageUrl(url) {
  const value = String(url || '').trim();
  if (!value.startsWith('data:')) return value;
  let blob;
  try {
    const response = await fetch(value);
    blob = await response.blob();
  } catch {
    throw new Error('A pasted photo could not be read. Upload it as a file instead.');
  }
  const file = new File([blob], 'product-image.jpg', { type: blob.type || 'image/jpeg' });
  const prepared = await prepareImageUpload(file);
  if (prepared.error) throw new Error(prepared.error);
  const uploaded = await uploadMedia(prepared.file, { skipErrorToast: true });
  if (!uploaded) throw new Error('The photo was sent, but the server did not return a link.');
  return uploaded;
}

async function storeImageList(urls) {
  const stored = [];
  for (const url of urls || []) {
    if (!url) continue;
    stored.push(await storeImageUrl(url));
  }
  return stored;
}

const emptyForm = {
  name: '',
  brand: 'AMAYAAR',
  sku: '',
  category: '',
  additionalCategories: [],
  gender: 'Unisex',
  description: '',
  detailedDescription: '',
  keyFeatures: [],
  fabric: '',
  gsm: '',
  fit: '',
  countryOfOrigin: 'India',
  washCare: '',
  whatsOnPrint: '',
  stylingTip: '',
  exchangePolicy: '',
  exchangeDays: 7,
  gstTreatment: 'slab',
  gstRate: 0,
  hsnCode: '',
  modelInfo: '',
  sizeChartType: 'default',
  sizeChartImage: '',
  sizeChartPdf: '',
  customSizeChart: [],
  price: '',
  mrp: '',
  stock: '',
  variants: [],
  colorOptions: [],
  images: [],
  isFeatured: false,
  isActive: true,
};

function Shimmer({ className = '' }) {
  return (
    <div
      className={`rounded-md bg-[linear-gradient(90deg,#e2e8f0_25%,#f8fafc_50%,#e2e8f0_75%)] bg-[length:200%_100%] [animation:ay-shimmer_1.15s_ease-in-out_infinite] ${className}`}
    />
  );
}

function ProductFormSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <style>{`@keyframes ay-shimmer { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }`}</style>
      <div className="space-y-4 lg:col-span-7">
        <div className="flex items-center justify-between px-1">
          <Shimmer className="h-3 w-36" />
          <Shimmer className="h-3 w-28" />
        </div>
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
          <Shimmer className="h-4 w-48" />
          <Shimmer className="h-3 w-32" />
          <Shimmer className="h-10 w-full" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Shimmer className="h-10" />
            <Shimmer className="h-10" />
            <Shimmer className="h-10" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Shimmer className="h-24" />
            <Shimmer className="h-28" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Shimmer className="h-10" />
            <Shimmer className="h-10" />
            <Shimmer className="h-10" />
          </div>
          <Shimmer className="h-10 w-full sm:w-2/3" />
        </div>
        {[0, 1, 2].map((row) => (
          <div key={row} className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
            <Shimmer className="h-4 w-44" />
          </div>
        ))}
      </div>
      <div className="lg:col-span-5">
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <Shimmer className="h-8 w-full" />
          <Shimmer className="aspect-[4/3] w-full" />
          <Shimmer className="h-3 w-16" />
          <Shimmer className="h-4 w-3/4" />
          <Shimmer className="h-4 w-24" />
        </div>
      </div>
    </div>
  );
}

const FEATURE_SUGGESTIONS = [
  '100% Super Combed Terry Cotton',
  'Heavyweight 380 GSM Fabric',
  'Oversized Streetwear Silhouette',
  'Dropped Shoulder Loose Fit',
  'High-Density Screen & Puff Print',
  'Pre-Shrunk Bio-Washed Finish',
  'Reinforced Twin-Needle Stitching',
  'Ribbed Lycra Collar & Hem',
];

export default function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { categories, current, saving } = useSelector((state) => state.products);

  const [form, setForm] = useState(emptyForm);
  const [hydrated, setHydrated] = useState(!isEdit);
  const [loadError, setLoadError] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [featureInput, setFeatureInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadLive, setUploadLive] = useState(false);
  const [uploadTarget, setUploadTarget] = useState(null);
  const uploadLock = useRef(false);
  const [previewTab, setPreviewTab] = useState('card'); // 'card' | 'details' | 'sizeChart'
  const [storefrontActiveTab, setStorefrontActiveTab] = useState('description'); // 'description' | 'details' | 'exchange'
  const [isSizeModalPreviewOpen, setIsSizeModalPreviewOpen] = useState(false);
  const [section5PreviewUnit, setSection5PreviewUnit] = useState('in'); // 'in' | 'cm'
  const [customerPreviewOpen, setCustomerPreviewOpen] = useState(false);

  // Collapsible section state (false = expanded, true = contracted/collapsed)
  // Start with only the first section open.
  const [collapsed, setCollapsed] = useState({
    basic: false,
    description: true,
    features: true,
    details: true,
    sizeChart: true,
    exchange: true,
    images: true,
    visibility: true,
  });

  const toggleCollapse = (section) => {
    setCollapsed((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const collapseAll = () => {
    setCollapsed({
      basic: true,
      description: true,
      features: true,
      details: true,
      sizeChart: true,
      exchange: true,
      images: true,
      visibility: true,
    });
  };

  const expandAll = () => {
    setCollapsed({
      basic: false,
      description: false,
      features: false,
      details: false,
      sizeChart: false,
      exchange: false,
      images: false,
      visibility: false,
    });
  };

  useEffect(() => {
    setHydrated(!isEdit);
    setLoadError('');
    dispatch(fetchCategoriesForSelect());
    if (!isEdit) return undefined;
    let cancelled = false;
    dispatch(fetchProductById(id)).then((result) => {
      if (cancelled || result.meta.requestStatus !== 'rejected') return;
      setLoadError(result.payload || 'Could not load this product.');
    });
    return () => {
      cancelled = true;
      dispatch(clearCurrentProduct());
    };
  }, [dispatch, id, isEdit]);

  useEffect(() => {
    if (!isEdit || !current) return;
    const currentId = String(current._id || current.id || '');
    if (currentId !== String(id)) return;
    setForm({
        name: current.name || '',
        brand: current.brand || 'AMAYAAR',
        sku: current.sku || '',
        category: current.category?._id || current.category || '',
        additionalCategories: Array.isArray(current.additionalCategories)
          ? current.additionalCategories.map((c) => (typeof c === 'object' ? c._id : c)).filter(Boolean)
          : [],
        gender: current.gender || 'Unisex',
        description: current.description || '',
        detailedDescription: current.detailedDescription || '',
        keyFeatures:
          Array.isArray(current.keyFeatures) && current.keyFeatures.length
            ? current.keyFeatures
            : Array.isArray(current.highlights) && current.highlights.length
              ? current.highlights
              : [],
        fabric: current.fabric || '',
        gsm: current.gsm || '',
        fit: current.fit || '',
        countryOfOrigin: current.countryOfOrigin || 'India',
        washCare: current.washCare || '',
        whatsOnPrint: current.whatsOnPrint || '',
        stylingTip: current.stylingTip || '',
        exchangePolicy: current.exchangePolicy || '',
        exchangeDays: current.exchangeDays ?? 7,
        gstTreatment: current.gstTreatment || 'slab',
        gstRate: current.gstRate ?? 0,
        hsnCode: current.hsnCode || '',
        modelInfo: current.modelInfo || '',
        sizeChartType: current.sizeChartType || 'default',
        sizeChartImage: current.sizeChartImage || '',
        sizeChartPdf: current.sizeChartPdf || '',
        customSizeChart: Array.isArray(current.customSizeChart) ? current.customSizeChart : [],
        price: current.price ?? '',
        mrp: current.mrp ?? '',
        stock: current.stock ?? '',
        variants: current.variants?.length
          ? current.variants.map((v) => ({
            size: v.size || 'M',
            stock: v.stock ?? 0,
            price: v.price || current.price || 0,
            sku: v.sku || '',
          }))
          : [],
        colorOptions: Array.isArray(current.colorOptions) ? current.colorOptions : [],
        images: current.images?.length ? current.images : [],
        isFeatured: !!current.isFeatured,
        isActive: current.isActive !== false,
      });
    setHydrated(true);
  }, [isEdit, current, id]);

  const handleChange = (e) => {
    const { name, type, value, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
  };

  const noteUploadPercent = (percent) => {
    const next = Math.max(0, Math.min(99, Math.round(Number(percent) || 0)));
    if (next > 0 && next < 99) setUploadLive(true);
    setUploadPercent(next);
  };

  const beginUpload = (target) => {
    if (uploadLock.current) {
      toast.info('Wait for the current upload to finish.');
      return false;
    }
    uploadLock.current = true;
    setUploading(true);
    setUploadPercent(0);
    setUploadLive(false);
    setUploadTarget(target || null);
    return true;
  };

  const endUpload = () => {
    uploadLock.current = false;
    setUploading(false);
    setUploadPercent(0);
    setUploadLive(false);
    setUploadTarget(null);
  };

  const uploadImageFiles = async (fileList, target) => {
    const files = Array.from(fileList || []);
    if (!files.length) return [];
    if (!beginUpload(target)) return [];

    const errors = [];
    const warnings = [];
    const prepared = [];
    try {
      for (const original of files) {
        const result = await prepareImageUpload(original);
        if (result.error) errors.push(result.error);
        else {
          if (result.warning) warnings.push(result.warning);
          prepared.push(result.file);
        }
      }
      toastIssues(errors);
      if (warnings.length === 1) toast.warning(warnings[0]);
      else if (warnings.length > 1) {
        toast.warning(`${warnings.length} photos could not be resized and will upload at their original size.`);
      }
      if (!prepared.length) return [];

      const urls = [];
      const failed = [];
      const total = prepared.reduce((sum, file) => sum + (file.size || 1), 0) || 1;
      let done = 0;
      for (const file of prepared) {
        const name = fileLabel(file);
        try {
          const url = await uploadMedia(file, {
            skipErrorToast: true,
            onProgress: (percent) => {
              const loaded = done + ((file.size || 1) * percent) / 100;
              noteUploadPercent((loaded / total) * 100);
            },
          });
          if (url) urls.push(url);
          else failed.push(`"${name}" was sent, but the server did not return a link.`);
        } catch (err) {
          failed.push(uploadErrorMessage(err, name));
        }
        done += file.size || 1;
      }
      toastIssues(failed);
      if (urls.length) {
        toast.success(urls.length === 1 ? '1 photo added.' : `${urls.length} photos added.`);
      }
      return urls;
    } finally {
      endUpload();
    }
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const urls = await uploadImageFiles(files, 'images');
    if (urls.length) {
      setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
    }
  };

  const DEFAULT_TOPS_ROWS = [
    { size: 'XS', chest: '38', length: '27', shoulder: '18.5', sleeve: '8.5', waist: '', hip: '', inseam: '' },
    { size: 'S', chest: '40', length: '28', shoulder: '19.5', sleeve: '9.0', waist: '', hip: '', inseam: '' },
    { size: 'M', chest: '42', length: '29', shoulder: '20.5', sleeve: '9.5', waist: '', hip: '', inseam: '' },
    { size: 'L', chest: '44', length: '30', shoulder: '21.5', sleeve: '10.0', waist: '', hip: '', inseam: '' },
    { size: 'XL', chest: '46', length: '31', shoulder: '22.5', sleeve: '10.5', waist: '', hip: '', inseam: '' },
    { size: 'XXL', chest: '48', length: '32', shoulder: '23.5', sleeve: '11.0', waist: '', hip: '', inseam: '' },
    { size: '3XL', chest: '50', length: '33', shoulder: '24.5', sleeve: '11.5', waist: '', hip: '', inseam: '' },
  ];

  const DEFAULT_BOTTOMS_ROWS = [
    { size: '28 (XS)', waist: '28 - 29', hip: '38', length: '39', inseam: '28', chest: '', shoulder: '', sleeve: '' },
    { size: '30 (S)', waist: '30 - 31', hip: '40', length: '40', inseam: '29', chest: '', shoulder: '', sleeve: '' },
    { size: '32 (M)', waist: '32 - 33', hip: '42', length: '41', inseam: '30', chest: '', shoulder: '', sleeve: '' },
    { size: '34 (L)', waist: '34 - 35', hip: '44', length: '42', inseam: '30.5', chest: '', shoulder: '', sleeve: '' },
    { size: '36 (XL)', waist: '36 - 37', hip: '46', length: '42.5', inseam: '31', chest: '', shoulder: '', sleeve: '' },
    { size: '38 (XXL)', waist: '38 - 39', hip: '48', length: '43', inseam: '31.5', chest: '', shoulder: '', sleeve: '' },
  ];

  const handleSelectSizeChartMode = (modeId) => {
    setForm((f) => {
      let customRows = f.customSizeChart || [];
      if (modeId === 'custom' && (!customRows || customRows.length === 0)) {
        customRows = DEFAULT_TOPS_ROWS;
      }
      return { ...f, sizeChartType: modeId, customSizeChart: customRows };
    });
  };

  const handleUpdateCustomSizeRow = (index, field, value) => {
    setForm((f) => {
      const updated = [...(f.customSizeChart || [])];
      updated[index] = { ...updated[index], [field]: value };
      return { ...f, customSizeChart: updated };
    });
  };

  const handleAddCustomSizeRow = () => {
    setForm((f) => ({
      ...f,
      customSizeChart: [
        ...(f.customSizeChart || []),
        { size: '', chest: '', length: '', shoulder: '', sleeve: '', waist: '', hip: '', inseam: '' },
      ],
    }));
  };

  const handleRemoveCustomSizeRow = (index) => {
    setForm((f) => ({
      ...f,
      customSizeChart: (f.customSizeChart || []).filter((_, i) => i !== index),
    }));
  };

  const formatMeasurement = (val, targetUnit) => {
    if (!val || (typeof val !== 'string' && typeof val !== 'number')) return '—';
    const str = String(val).trim();
    if (!str) return '—';

    if (targetUnit === 'in') {
      return str.endsWith('"') || str.toLowerCase().endsWith('in') ? str : `${str}"`;
    }

    const rangeMatch = str.match(/^([\d.]+)\s*-\s*([\d.]+)$/);
    if (rangeMatch) {
      const c1 = Math.round(parseFloat(rangeMatch[1]) * 2.54 * 10) / 10;
      const c2 = Math.round(parseFloat(rangeMatch[2]) * 2.54 * 10) / 10;
      return `${c1} - ${c2} cm`;
    }
    const singleNum = parseFloat(str.replace(/[^\d.]/g, ''));
    if (!isNaN(singleNum) && singleNum > 0) {
      const cmVal = Math.round(singleNum * 2.54 * 10) / 10;
      return `${cmVal} cm`;
    }
    return str;
  };

  const selectedCatDoc = categories.find((c) => (c._id || c.id) === form.category);
  const catName = (selectedCatDoc?.name || selectedCatDoc?.slug || '').toLowerCase();
  const prodName = (form.name || '').toLowerCase();
  const isBottomAuto =
    catName.includes('pant') ||
    catName.includes('cargo') ||
    catName.includes('jean') ||
    catName.includes('lower') ||
    catName.includes('trouser') ||
    catName.includes('short') ||
    prodName.includes('pant') ||
    prodName.includes('cargo') ||
    prodName.includes('jean') ||
    prodName.includes('jogger');
  const resolvedAutoMode = isBottomAuto ? 'bottoms' : 'tops';
  const effectiveSizeChartMode =
    form.sizeChartType === 'default' ? resolvedAutoMode : form.sizeChartType;

  const previewCustomRows = Array.isArray(form.customSizeChart) ? form.customSizeChart : [];
  const previewHasChest = previewCustomRows.some((r) => r.chest && String(r.chest).trim());
  const previewHasLength = previewCustomRows.some((r) => r.length && String(r.length).trim());
  const previewHasShoulder = previewCustomRows.some((r) => r.shoulder && String(r.shoulder).trim());
  const previewHasSleeve = previewCustomRows.some((r) => r.sleeve && String(r.sleeve).trim());
  const previewHasWaist = previewCustomRows.some((r) => r.waist && String(r.waist).trim());
  const previewHasHip = previewCustomRows.some((r) => r.hip && String(r.hip).trim());
  const previewHasInseam = previewCustomRows.some((r) => r.inseam && String(r.inseam).trim());

  const handleSizeChartUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const urls = await uploadImageFiles([file], 'size-chart');
    if (urls[0]) {
      setForm((f) => ({ ...f, sizeChartImage: urls[0], sizeChartType: 'image' }));
    }
  };

  const handleSizeChartPdfUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const prepared = preparePdfUpload(file);
    if (prepared.error) {
      toast.error(prepared.error);
      return;
    }
    if (!beginUpload('size-pdf')) return;
    try {
      const url = await uploadMedia(prepared.file, {
        fieldName: 'file',
        skipErrorToast: true,
        onProgress: noteUploadPercent,
      });
      if (!url) {
        toast.error(`"${fileLabel(file)}" was sent, but the server did not return a link.`);
        return;
      }
      setForm((f) => ({ ...f, sizeChartPdf: url }));
      toast.success('Sizing chart PDF added.');
    } catch (err) {
      toast.error(uploadErrorMessage(err, fileLabel(file)));
    } finally {
      endUpload();
    }
  };

  const handleAddUrl = () => {
    const value = urlInput.trim();
    const problem = imageUrlError(value, form.images);
    if (problem) {
      toast.error(problem);
      return;
    }
    setForm((f) => ({ ...f, images: [...f.images, value] }));
    setUrlInput('');
    toast.success('Image link added.');
  };

  const removeImage = (idx) => {
    setForm((f) => ({ ...f, images: f.images.filter((_, i) => i !== idx) }));
  };

  // Key Features handler
  const handleAddFeature = (text) => {
    const feat = (text || featureInput).trim();
    if (!feat) return;
    if (form.keyFeatures.includes(feat)) {
      setFeatureInput('');
      return;
    }
    setForm((f) => ({ ...f, keyFeatures: [...f.keyFeatures, feat] }));
    setFeatureInput('');
  };

  const handleRemoveFeature = (idx) => {
    setForm((f) => ({ ...f, keyFeatures: f.keyFeatures.filter((_, i) => i !== idx) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    let currentImages = [...form.images];
    const pendingUrl = urlInput.trim();
    if (pendingUrl && !currentImages.includes(pendingUrl)) {
      const problem = imageUrlError(pendingUrl, currentImages);
      if (problem) {
        toast.error(problem);
        return;
      }
      currentImages.push(pendingUrl);
      setUrlInput('');
      setForm((f) => ({ ...f, images: currentImages }));
    }

    if (!currentImages.length) {
      toast.error('Please upload at least one product image.');
      return;
    }

    const needsStore = currentImages.some((url) => String(url).startsWith('data:'))
      || (form.colorOptions || []).some((color) => (color.images || []).some((url) => String(url).startsWith('data:')))
      || String(form.sizeChartImage || '').startsWith('data:');
    if (needsStore) {
      if (!beginUpload('images')) return;
      try {
        currentImages = await storeImageList(currentImages);
        const colorOptions = [];
        for (const color of form.colorOptions || []) {
          colorOptions.push({
            ...color,
            images: await storeImageList(color.images),
          });
        }
        const sizeChartImage = await storeImageUrl(form.sizeChartImage || '');
        setForm((f) => ({ ...f, images: currentImages, colorOptions, sizeChartImage }));
        form.colorOptions = colorOptions;
        form.sizeChartImage = sizeChartImage;
      } catch (err) {
        toast.error(
          err?.response
            ? uploadErrorMessage(err, 'a saved photo')
            : err?.message || 'One photo could not be stored. Remove it and upload it again.'
        );
        return;
      } finally {
        endUpload();
      }
    }

    const cleanFeatures = form.keyFeatures.filter((f) => f && f.trim());

    const calculatedDiscount =
      form.mrp && form.price && Number(form.mrp) > Number(form.price)
        ? Math.round(((Number(form.mrp) - Number(form.price)) / Number(form.mrp)) * 100)
        : 0;

    const payload = {
      ...form,
      sku: form.sku?.trim() || undefined,
      category: form.category || null,
      additionalCategories: Array.isArray(form.additionalCategories)
        ? form.additionalCategories.filter((cid) => cid && cid !== form.category)
        : [],
      gender: form.gender || 'Unisex',
      price: Number(form.price),
      mrp: Number(form.mrp),
      discount: calculatedDiscount,
      stock: Number(form.stock),
      variants: form.variants || [],
      colorOptions: Array.isArray(form.colorOptions)
        ? form.colorOptions
            .filter((c) => c && c.name && c.name.trim())
            .map((c) => ({
              name: c.name.trim(),
              hex: c.hex || '#000000',
              images: Array.isArray(c.images) ? c.images.filter(Boolean) : [],
              ...(c.price !== undefined && c.price !== '' && Number(c.price) > 0 ? { price: Number(c.price) } : {}),
              ...(c.stock !== undefined && c.stock !== '' ? { stock: Number(c.stock) } : {}),
            }))
        : [],
      exchangeDays: form.exchangeDays ? Number(form.exchangeDays) : 7,
      gstTreatment: ['exempt', 'fixed', 'slab'].includes(form.gstTreatment) ? form.gstTreatment : 'slab',
      gstRate: Number(form.gstRate) || 0,
      hsnCode: String(form.hsnCode || '').replace(/\D/g, '').slice(0, 8),
      customSizeChart: Array.isArray(form.customSizeChart)
        ? form.customSizeChart
            .filter((r) => r.size && r.size.trim())
            .map((r) => ({
              size: (r.size || '').trim(),
              chest: (r.chest || '').trim(),
              length: (r.length || '').trim(),
              shoulder: (r.shoulder || '').trim(),
              sleeve: (r.sleeve || '').trim(),
              waist: (r.waist || '').trim(),
              hip: (r.hip || '').trim(),
              inseam: (r.inseam || '').trim(),
            }))
        : [],
      keyFeatures: cleanFeatures,
      highlights: cleanFeatures,
      images: currentImages.filter(Boolean),
    };

    const action = isEdit ? updateProduct({ id, payload }) : createProduct(payload);
    const result = await dispatch(action);
    if (result.error) return;
    toast.success(isEdit ? 'Product updated' : 'Product created');
    if (!isEdit) navigate('/products');
  };

  const discountPercent =
    form.mrp && form.price && Number(form.mrp) > Number(form.price)
      ? Math.round(((Number(form.mrp) - Number(form.price)) / Number(form.mrp)) * 100)
      : 0;

  const mainImage = form.images[0]
    ? getMediaUrl(form.images[0])
    : null;
  const loadedId = String(current?._id || current?.id || '');
  const showShimmer = isEdit && !loadError && (!hydrated || loadedId !== String(id));

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/products')}
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Products
        </button>

        {!showShimmer && !loadError && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCustomerPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-xs hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" /> Customer view
          </button>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold ${form.isActive
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${form.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {form.isActive ? 'Active Status' : 'Draft / Hidden'}
          </span>
        </div>
        )}
      </div>

      <div className="border-b border-slate-200 pb-3">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          {isEdit ? 'Edit Product' : 'Add New Product'}
          {/*      <Sparkles className="h-4 w-4 text-amber-50 */}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 font-normal">
          {isEdit
            ? 'Update product title, description, key features, specifications, and exchange policy'
            : 'Fill in all details to publish a complete product catalog entry'}
        </p>
      </div>

      {loadError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {loadError}
        </div>
      ) : showShimmer ? (
        <ProductFormSkeleton />
      ) : (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* FORM LEFT COLUMN */}
        <form onSubmit={handleSubmit} className="space-y-4 lg:col-span-7">
          {/* Section Toolbar: Expand All / Contract All */}
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Form Sections ({8 - Object.values(collapsed).filter(Boolean).length}/8 Open)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={expandAll}
                className="text-xs font-bold text-slate-600 hover:text-black transition cursor-pointer"
              >
                Expand All
              </button>
              <span className="text-slate-300">•</span>
              <button
                type="button"
                onClick={collapseAll}
                className="text-xs font-bold text-slate-600 hover:text-black transition cursor-pointer"
              >
                Contract All
              </button>
            </div>
          </div>

          {/* SECTION 1: BASIC INFO & TITLE */}
          <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => toggleCollapse('basic')}
              className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-4 w-4 text-slate-700 shrink-0" />
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    1. Product Title & Info
                  </h2>
                  {collapsed.basic && form.name && (
                    <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                      {form.name} • ₹{form.price || 0} • Stock: {form.stock || 0}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                  {collapsed.basic ? 'Expand' : 'Contract'}
                </span>
                <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.basic ? '' : 'rotate-180'}`}>
                  <ChevronDown className="h-4 w-4" />
                </span>
              </div>
            </button>

            {!collapsed.basic && (
              <div className="p-5 space-y-4">

            {/* Product Title / Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Product Title / Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                name="name"
                required
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. Oversized Heavyweight Cotton T-Shirt"
                className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-black focus:outline-none transition"
              />
            </div>

            {/* Brand, Category & SKU ID */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Brand Name</label>
                <input
                  type="text"
                  name="brand"
                  value={form.brand}
                  onChange={handleChange}
                  placeholder="e.g. AMAYAAR"
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  SKU / Product ID <span className="text-slate-400 font-normal text-[11px]">(Auto-gen if empty)</span>
                </label>
                <input
                  type="text"
                  name="sku"
                  value={form.sku}
                  onChange={handleChange}
                  placeholder="e.g. AY-TEE-001"
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-slate-900 placeholder:text-slate-400 focus:border-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Primary Category <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                </label>
                <select
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                >
                  <option value="">None / Uncategorized</option>
                  {categories.map((c) => {
                    const parentName =
                      c.parent?.name ||
                      (typeof c.parent === 'string' && categories.find((p) => p._id === c.parent)?.name);
                    return (
                      <option key={c._id} value={c._id}>
                        {parentName ? `${parentName} → ${c.name}` : c.name}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Audience / Gender & Additional Multi-Category Mapping (for common items like Belts) */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Audience / Gender
                </label>
                <select
                  name="gender"
                  value={form.gender || 'Unisex'}
                  onChange={handleChange}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-black focus:outline-none"
                >
                  <option value="Unisex">Unisex (Common — Men & Women)</option>
                  <option value="Men">Men</option>
                  <option value="Women">Women</option>
                  <option value="Kids">Kids</option>
                </select>
                <p className="mt-1 text-[10.5px] text-slate-500">
                  Unisex items (e.g. Belts, Caps) automatically show in both Men & Women filters.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Also Show In Categories <span className="text-slate-400 font-normal text-[10.5px]">(Multi-Category)</span>
                </label>
                <div className="max-h-24 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 space-y-1">
                  {categories
                    .filter((c) => c._id !== form.category)
                    .map((c) => {
                      const checked = (form.additionalCategories || []).includes(c._id);
                      const parentName =
                        c.parent?.name ||
                        (typeof c.parent === 'string' && categories.find((p) => p._id === c.parent)?.name);
                      return (
                        <label
                          key={c._id}
                          className="flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer hover:text-black"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...(form.additionalCategories || []), c._id]
                                : (form.additionalCategories || []).filter((idVal) => idVal !== c._id);
                              setForm((f) => ({ ...f, additionalCategories: next }));
                            }}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-black focus:ring-black"
                          />
                          <span className="truncate">{parentName ? `${parentName} → ${c.name}` : c.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Pricing & Stock */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Selling Price (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  name="price"
                  required
                  min="0"
                  value={form.price}
                  onChange={handleChange}
                  placeholder="499"
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  MRP (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  name="mrp"
                  required
                  min="0"
                  value={form.mrp}
                  onChange={handleChange}
                  placeholder="999"
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                />
                {discountPercent > 0 && (
                  <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
                    {discountPercent}% OFF
                  </span>
                )}
                {form.mrp && form.price && Number(form.price) > Number(form.mrp) && (
                  <span className="text-[10px] font-bold text-amber-600 mt-0.5 block">
                    ⚠️ Selling Price is higher than MRP
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Stock Quantity <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  name="stock"
                  required
                  min="0"
                  value={form.stock}
                  onChange={handleChange}
                  placeholder="50"
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">GST</label>
                <select
                  name="gstTreatment"
                  value={form.gstTreatment || 'slab'}
                  onChange={handleChange}
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                >
                  <option value="slab">Apparel slab (by price per piece)</option>
                  <option value="exempt">Exempt — no GST</option>
                  <option value="fixed">Fixed rate</option>
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  Slab uses the store rates on the value of one piece (see Settings for how the slab is judged). Exempt goods are not taxed.
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">HSN code</label>
                <input
                  type="text"
                  name="hsnCode"
                  inputMode="numeric"
                  maxLength={8}
                  value={form.hsnCode || ''}
                  onChange={handleChange}
                  placeholder="e.g. 6109"
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                />
                <p className="text-[10px] text-slate-500 mt-1">Printed on GST invoices for this product.</p>
              </div>
              {form.gstTreatment === 'fixed' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">GST rate %</label>
                  <input
                    type="number"
                    name="gstRate"
                    min="0"
                    max="100"
                    step="0.1"
                    value={form.gstRate}
                    onChange={handleChange}
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Size Variants & Inventory Manager */}
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-xs font-bold text-slate-800">
                    Size Variants & Inventory <span className="text-[11px] font-normal text-slate-400">(XS, S, M, L, XL, XXL, Free Size, etc.)</span>
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Add or edit stock for each specific size. Customers will see these as selectable size pills.
                  </p>
                </div>
                <span className="text-xs font-bold text-slate-800 bg-slate-100 px-3 py-1 rounded-full border border-slate-200 shrink-0">
                  Total: {form.variants?.reduce((sum, v) => sum + (Number(v.stock) || 0), 0) || form.stock || 0} pcs
                </span>
              </div>

              {/* Quick-add buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-semibold mr-1">Quick Add:</span>
                {['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'].map((sz) => {
                  const alreadyHas = form.variants?.some((v) => v.size?.toUpperCase() === sz.toUpperCase());
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={alreadyHas}
                      onClick={() => {
                        const next = [
                          ...(form.variants || []),
                          {
                            size: sz,
                            stock: 10,
                            price: Number(form.price) || 0,
                            sku: form.sku ? `${form.sku}-${sz}` : '',
                          },
                        ];
                        setForm((f) => ({
                          ...f,
                          variants: next,
                          stock: next.reduce((sum, v) => sum + (Number(v.stock) || 0), 0),
                        }));
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${alreadyHas
                        ? 'bg-slate-100 text-slate-300 cursor-not-allowed border border-slate-200/50'
                        : 'bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400 border border-slate-300 shadow-2xs'
                        }`}
                    >
                      + {sz}
                    </button>
                  );
                })}
              </div>

              {/* Active size variants grid */}
              {form.variants?.length > 0 ? (
                <div className="flex flex-wrap gap-2.5 pt-1.5">
                  {form.variants.map((v, vIdx) => (
                    <div
                      key={vIdx}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/60 pl-2 pr-1.5 py-1.5 shadow-2xs hover:border-slate-300 hover:bg-white transition"
                    >
                      <span className="flex h-6 min-w-7 px-1.5 items-center justify-center rounded-md bg-black text-[11px] font-black tracking-wide text-white shrink-0 select-none">
                        {v.size}
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={v.sku || ''}
                          onChange={(e) => {
                            const updated = [...form.variants];
                            updated[vIdx] = { ...updated[vIdx], sku: e.target.value.toUpperCase() };
                            setForm((f) => ({ ...f, variants: updated }));
                          }}
                          placeholder="SKU"
                          className="w-20 h-6 rounded border border-slate-200 px-1 text-[10px] font-bold text-slate-800 bg-white focus:border-black focus:outline-none uppercase text-center"
                          title="Variant SKU ID"
                        />
                        <input
                          type="number"
                          min="0"
                          value={v.stock}
                          onChange={(e) => {
                            const updated = [...form.variants];
                            updated[vIdx] = { ...updated[vIdx], stock: Number(e.target.value) || 0 };
                            setForm((f) => ({
                              ...f,
                              variants: updated,
                              stock: updated.reduce((sum, item) => sum + (Number(item.stock) || 0), 0),
                            }));
                          }}
                          placeholder="0"
                          className="w-12 h-6 rounded border border-slate-200 px-1 text-xs font-bold text-slate-800 bg-white focus:border-black focus:outline-none text-center"
                          title="In-stock quantity"
                        />
                        <span className="text-[11px] text-slate-400 font-semibold select-none">pcs</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = form.variants.filter((_, idx) => idx !== vIdx);
                          setForm((f) => ({
                            ...f,
                            variants: updated,
                            stock: updated.reduce((sum, item) => sum + (Number(item.stock) || 0), 0),
                          }));
                        }}
                        className="h-5 w-5 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-100 transition"
                        title="Remove size"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">
                  No individual size counts configured. Click a Quick Add button above to add sizes like XS, XXL, or Free Size.
                </p>
              )}
            </div>

            {/* Color Variants & Swatches Manager */}
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-800">
                    Color Variants & Swatches <span className="text-[11px] font-normal text-slate-400">(Same design in multiple colours)</span>
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Add multiple colours with swatch hex &amp; colour-specific images. Customers can switch colours on the product page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      colorOptions: [
                        { name: '', hex: '#18181b', images: [] },
                        ...(f.colorOptions || []),
                      ],
                    }));
                    setTimeout(() => {
                      const row = document.getElementById('new-custom-color');
                      row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      row?.querySelector('input[type="text"]')?.focus();
                    }, 40);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer shadow-2xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Custom Color
                </button>
              </div>

              {/* Quick-add preset colour chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { name: 'Black', hex: '#111111' },
                  { name: 'White', hex: '#f8fafc' },
                  { name: 'Navy', hex: '#1e3a8a' },
                  { name: 'Olive', hex: '#3f6212' },
                  { name: 'Beige', hex: '#d6c7b2' },
                  { name: 'Grey', hex: '#64748b' },
                  { name: 'Maroon', hex: '#7f1d1d' },
                  { name: 'Sky Blue', hex: '#38bdf8' },
                ].map((preset) => {
                  const alreadyAdded = (form.colorOptions || []).some(
                    (c) => c.name?.toLowerCase() === preset.name.toLowerCase()
                  );
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          colorOptions: [
                            ...(f.colorOptions || []),
                            { name: preset.name, hex: preset.hex, images: [] },
                          ],
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                        alreadyAdded
                          ? 'bg-slate-100 text-slate-300 border-slate-200/50 cursor-not-allowed'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400 hover:bg-slate-50 cursor-pointer shadow-2xs'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-slate-300 shrink-0"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>+ {preset.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active color option cards */}
              {(form.colorOptions || []).length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {form.colorOptions.map((col, cIdx) => (
                    <div
                      key={`${cIdx}-${col.name || 'new'}`}
                      id={cIdx === 0 && !col.name ? 'new-custom-color' : undefined}
                      className="scroll-mb-28 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input
                          type="color"
                          value={col.hex || '#000000'}
                          onChange={(e) => {
                            const updated = [...form.colorOptions];
                            updated[cIdx] = { ...updated[cIdx], hex: e.target.value };
                            setForm((f) => ({ ...f, colorOptions: updated }));
                          }}
                          className="h-8 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0.5 shrink-0"
                          title="Pick colour swatch"
                        />
                        <input
                          type="text"
                          value={col.name || ''}
                          onChange={(e) => {
                            const updated = [...form.colorOptions];
                            updated[cIdx] = { ...updated[cIdx], name: e.target.value };
                            setForm((f) => ({ ...f, colorOptions: updated }));
                          }}
                          placeholder="Colour Name (e.g. Washed Black)"
                          className="flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                        />
                        <div className="relative w-28 shrink-0">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">₹</span>
                          <input
                            type="number"
                            min="0"
                            value={col.price ?? ''}
                            onChange={(e) => {
                              const updated = [...form.colorOptions];
                              updated[cIdx] = { ...updated[cIdx], price: e.target.value === '' ? '' : Number(e.target.value) };
                              setForm((f) => ({ ...f, colorOptions: updated }));
                            }}
                            placeholder={form.price ? String(form.price) : 'Price'}
                            title="Optional colour-specific selling price (leave blank to use default product price)"
                            className="w-full rounded-lg border border-slate-300 bg-white pl-6 pr-2 py-1.5 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                          />
                        </div>
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                          <Upload className="h-3.5 w-3.5" />
                          {uploadTarget === `color-${cIdx}` ? (
                            <UploadProgress percent={uploadPercent} live={uploadLive} compact label="Uploading" />
                          ) : (
                            <span>Upload Colour Image(s)</span>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            disabled={uploading}
                            onChange={async (e) => {
                              const files = Array.from(e.target.files || []);
                              e.target.value = '';
                              const uploadedUrls = await uploadImageFiles(files, `color-${cIdx}`);
                              if (!uploadedUrls.length) return;
                              setForm((f) => {
                                const updated = [...(f.colorOptions || [])];
                                const existingImgs = Array.isArray(updated[cIdx]?.images) ? updated[cIdx].images : [];
                                updated[cIdx] = {
                                  ...updated[cIdx],
                                  images: [...existingImgs, ...uploadedUrls],
                                };
                                return { ...f, colorOptions: updated };
                              });
                            }}
                          />
                        </label>
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded">
                          900 × 1260 px (5:7 Portrait)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              colorOptions: f.colorOptions.filter((_, idx) => idx !== cIdx),
                            }))
                          }
                          className="h-7 w-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-100 transition cursor-pointer"
                          title="Remove colour"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Colour-specific image thumbnails */}
                      {Array.isArray(col.images) && col.images.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {col.images.map((imgUrl, imgIdx) => (
                            <div key={imgIdx} className="relative h-12 w-12 rounded-lg overflow-hidden border border-slate-200 bg-white group">
                              <img
                                src={getMediaUrl(imgUrl)}
                                alt={`${col.name} ${imgIdx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...form.colorOptions];
                                  updated[cIdx] = {
                                    ...updated[cIdx],
                                    images: updated[cIdx].images.filter((_, i) => i !== imgIdx),
                                  };
                                  setForm((f) => ({ ...f, colorOptions: updated }));
                                }}
                                className="absolute top-0.5 right-0.5 h-4 w-4 rounded-full bg-black/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                title="Remove image"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[10.5px] text-slate-400">
                          No colour-specific images uploaded (main product images will be used as fallback).
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          )}
        </div>

        {/* SECTION 2: PRODUCT DESCRIPTION */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleCollapse('description')}
            className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="h-4 w-4 text-slate-700 shrink-0" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">2. Product Description</h2>
                {collapsed.description && form.description && (
                  <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                    {form.description}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                {collapsed.description ? 'Expand' : 'Contract'}
              </span>
              <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.description ? '' : 'rotate-180'}`}>
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </button>

          {!collapsed.description && (
            <div className="p-5 space-y-4">
              {/* Main Description */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Main Description <span className="text-slate-400 font-normal text-[11px]">(Storefront Overview)</span>
                </label>
                <textarea
                  name="description"
                  rows={3}
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Write a concise product summary, highlight its standout appeal, streetwear cut..."
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-normal text-slate-900 placeholder:text-slate-400 focus:border-black focus:outline-none transition"
                />
              </div>

              {/* Detailed Description */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Detailed Description / Story <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                </label>
                <textarea
                  name="detailedDescription"
                  rows={3}
                  value={form.detailedDescription}
                  onChange={handleChange}
                  placeholder="Elaborate on product design philosophy, inspiration, craftsmanship, fit notes..."
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-normal text-slate-900 placeholder:text-slate-400 focus:border-black focus:outline-none transition"
                />
              </div>

              {/* What's on Print & Styling Tip */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    What's on Print <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    name="whatsOnPrint"
                    value={form.whatsOnPrint}
                    onChange={handleChange}
                    placeholder="e.g. High-density puff and screen print"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Styling Tip <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    name="stylingTip"
                    value={form.stylingTip}
                    onChange={handleChange}
                    placeholder="e.g. Pair with raw black relaxed denim & sneakers"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 3: KEY FEATURES */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleCollapse('features')}
            className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ListChecks className="h-4 w-4 text-slate-700 shrink-0" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  3. Key Features / Bullets
                </h2>
                {collapsed.features && (
                  <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                    {form.keyFeatures.length} feature(s) configured
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                {collapsed.features ? 'Expand' : 'Contract'}
              </span>
              <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.features ? '' : 'rotate-180'}`}>
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </button>

          {!collapsed.features && (
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-500">
                Add bullet points displayed directly below the description on the product page (e.g. Fit, Fabric, Finish, Collar).
              </p>

              {/* Feature Input Row */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={featureInput}
                  onChange={(e) => setFeatureInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddFeature();
                    }
                  }}
                  placeholder="e.g. 100% Breathable Heavyweight Cotton (Press Enter or click Add)"
                  className="flex-1 rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-black focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddFeature()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-black transition"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>

              {/* Quick Suggestions */}
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider block mb-1.5">
                  Quick Suggestions:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FEATURE_SUGGESTIONS.map((sug, i) => {
                    const isAdded = form.keyFeatures.includes(sug);
                    return (
                      <button
                        key={i}
                        type="button"
                        disabled={isAdded}
                        onClick={() => handleAddFeature(sug)}
                        className={`text-[11px] rounded-md px-2.5 py-1 border transition flex items-center gap-1 ${isAdded
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-default'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-black hover:bg-slate-50'
                          }`}
                      >
                        <Plus className="h-3 w-3" /> {sug}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Features List */}
              {form.keyFeatures.length > 0 ? (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-700 block">Current Key Features:</span>
                  <div className="space-y-1.5">
                    {form.keyFeatures.map((feat, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800"
                      >
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-black shrink-0" />
                          <span className="font-medium">{feat}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFeature(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 transition"
                          title="Remove feature"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/50 p-3 text-center text-xs text-slate-400 font-medium">
                  No key features added yet. Type above or click a suggestion to add.
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 4: PRODUCT DETAILS & SPECIFICATIONS */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleCollapse('details')}
            className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Layers className="h-4 w-4 text-slate-700 shrink-0" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  4. Product Details & Fabric Specs
                </h2>
                {collapsed.details && (
                  <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                    {form.fabric || 'Fabric Specs'} • {form.fit || 'Fit Specs'}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                {collapsed.details ? 'Expand' : 'Contract'}
              </span>
              <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.details ? '' : 'rotate-180'}`}>
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </button>

          {!collapsed.details && (
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-500">
                These specifications populate the "Details" tab on the product details storefront page.
              </p>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fabric Composition</label>
                  <input
                    type="text"
                    name="fabric"
                    value={form.fabric}
                    onChange={handleChange}
                    placeholder="e.g. 100% Super Combed Terry Cotton"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fabric Weight / GSM</label>
                  <input
                    type="text"
                    name="gsm"
                    value={form.gsm}
                    onChange={handleChange}
                    placeholder="e.g. 380 GSM Heavyweight Fabric"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fit & Silhouette</label>
                  <input
                    type="text"
                    name="fit"
                    value={form.fit}
                    onChange={handleChange}
                    placeholder="e.g. Oversized Streetwear Fit, Dropped Shoulder"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Model Wearing Info / Height</label>
                  <input
                    type="text"
                    name="modelInfo"
                    value={form.modelInfo}
                    onChange={handleChange}
                    placeholder="e.g. Model is 1.90 m and wears size M"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Country of Origin</label>
                  <input
                    type="text"
                    name="countryOfOrigin"
                    value={form.countryOfOrigin}
                    onChange={handleChange}
                    placeholder="e.g. India"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Wash & Care Instructions</label>
                <textarea
                  name="washCare"
                  rows={2}
                  value={form.washCare}
                  onChange={handleChange}
                  placeholder="e.g. Machine wash cold inside out with similar colors. Do not iron directly on print. Tumble dry low."
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-normal text-slate-900 focus:border-black focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* SECTION 5: SIZE CHART & FIT GUIDE */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleCollapse('sizeChart')}
            className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Ruler className="h-4 w-4 text-slate-700 shrink-0" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">5. Size Chart & Fit Guide</h2>
                {collapsed.sizeChart && (
                  <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                    Mode: {form.sizeChartType} {form.modelInfo ? `• ${form.modelInfo}` : ''}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                {collapsed.sizeChart ? 'Expand' : 'Contract'}
              </span>
              <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.sizeChart ? '' : 'rotate-180'}`}>
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </button>

          {!collapsed.sizeChart && (
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-500">
                Controls the customer "Sizing chart" popup and fit reference displayed on the storefront.
              </p>

              {/* Template / Mode Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Size Chart Mode</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { id: 'default', label: 'Auto (Category Preset)', desc: 'Tops / Bottoms based on category' },
                    { id: 'tops', label: 'Tops / Streetwear Tees', desc: 'Chest, Length, Shoulder, Sleeve' },
                    { id: 'bottoms', label: 'Bottoms / Cargos / Pants', desc: 'Waist, Hip, Inseam, Outseam' },
                    { id: 'custom', label: 'Custom Measurement Table', desc: 'Custom size rows & table values' },
                    { id: 'image', label: 'Upload Graphic Image', desc: 'Custom size chart diagram/photo' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectSizeChartMode(t.id)}
                      className={`rounded-lg border p-2.5 text-left transition ${
                        form.sizeChartType === t.id
                          ? 'border-black bg-slate-50 ring-1 ring-black'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900">{t.label}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">{t.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* If Custom Measurement Table Mode */}
              {form.sizeChartType === 'custom' && (
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-800">
                        Custom Sizing Table Measurements (Inches)
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Enter exact measurements for each size. Customers will see these values in the storefront Sizing Chart modal.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, customSizeChart: DEFAULT_TOPS_ROWS }))}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        title="Load Tops (Tees/Hoodies/Jackets) standard values"
                      >
                        Reset to Tops Preset
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, customSizeChart: DEFAULT_BOTTOMS_ROWS }))}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        title="Load Bottoms (Pants/Cargos) standard values"
                      >
                        Reset to Bottoms Preset
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCustomSizeRow}
                        className="inline-flex items-center gap-1 rounded-md bg-black px-3 py-1 text-[11px] font-bold text-white hover:bg-slate-800 transition cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add Size</span>
                      </button>
                    </div>
                  </div>

                  {/* Measurement Table */}
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-2xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-white uppercase text-[10px] font-black tracking-wider">
                          <th className="py-2 px-3 w-28">Size Label</th>
                          <th className="py-2 px-3">Chest / Bust (in)</th>
                          <th className="py-2 px-3">Front Length (in)</th>
                          <th className="py-2 px-3">Shoulder (in)</th>
                          <th className="py-2 px-3">Sleeve (in)</th>
                          <th className="py-2 px-3">Waist (in)</th>
                          <th className="py-2 px-3">Hip / Inseam</th>
                          <th className="py-2 px-2 text-center w-12">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(form.customSizeChart || []).map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/70 transition">
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.size || ''}
                                onChange={(e) => handleUpdateCustomSizeRow(idx, 'size', e.target.value)}
                                placeholder="e.g. M"
                                className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-black text-slate-900 focus:bg-white focus:border-black focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.chest || ''}
                                onChange={(e) => handleUpdateCustomSizeRow(idx, 'chest', e.target.value)}
                                placeholder='42"'
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800 focus:border-black focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.length || ''}
                                onChange={(e) => handleUpdateCustomSizeRow(idx, 'length', e.target.value)}
                                placeholder='29"'
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800 focus:border-black focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.shoulder || ''}
                                onChange={(e) => handleUpdateCustomSizeRow(idx, 'shoulder', e.target.value)}
                                placeholder='20.5"'
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800 focus:border-black focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.sleeve || ''}
                                onChange={(e) => handleUpdateCustomSizeRow(idx, 'sleeve', e.target.value)}
                                placeholder='9.5"'
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800 focus:border-black focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.waist || ''}
                                onChange={(e) => handleUpdateCustomSizeRow(idx, 'waist', e.target.value)}
                                placeholder='—'
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800 focus:border-black focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.hip || row.inseam || ''}
                                onChange={(e) => handleUpdateCustomSizeRow(idx, 'hip', e.target.value)}
                                placeholder='—'
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800 focus:border-black focus:outline-none"
                              />
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomSizeRow(idx)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                title="Delete row"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* If Graphic Image Upload Mode */}
              {form.sizeChartType === 'image' && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-bold text-slate-700">Custom Size Chart Graphic / Diagram</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 rounded-md bg-black px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadTarget === 'size-chart' ? (
                        <UploadProgress percent={uploadPercent} live={uploadLive} compact label="Uploading" />
                      ) : (
                        <span>Upload Chart Image</span>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSizeChartUpload}
                        className="hidden"
                      />
                    </label>
                    <span className="text-xs text-slate-400 font-medium">or paste image URL:</span>
                    <input
                      type="text"
                      value={form.sizeChartImage}
                      onChange={(e) => setForm((f) => ({ ...f, sizeChartImage: e.target.value }))}
                      placeholder="https://.../size-chart.png"
                      className="flex-1 min-w-[200px] rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-black focus:outline-none"
                    />
                  </div>
                  {form.sizeChartImage && (
                    <div className="relative inline-block border rounded-lg p-1 bg-slate-50 mt-2">
                      <img
                        src={getMediaUrl(form.sizeChartImage)}
                        alt="Size Chart Preview"
                        className="max-h-48 rounded object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, sizeChartImage: '' }))}
                        className="absolute top-2 right-2 rounded-full bg-rose-600 text-white p-1 shadow hover:bg-rose-700"
                        title="Remove image"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Size Chart PDF Section (Default or Custom Product-Specific PDF) */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Sizing Chart PDF Document</label>
                    <p className="text-[11px] text-slate-500">
                      Storefront Sizing Chart modal directly displays this PDF. Leave blank to use the official default (<code>/sizing-chart.pdf</code>).
                    </p>
                  </div>
                  {form.sizeChartPdf && (
                    <span className="rounded bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                      Custom PDF Configured
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-md bg-black px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadTarget === 'size-pdf' ? (
                      <UploadProgress percent={uploadPercent} live={uploadLive} compact label="Uploading" />
                    ) : (
                      <span>Upload Custom PDF</span>
                    )}
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handleSizeChartPdfUpload}
                      className="hidden"
                    />
                  </label>
                  <span className="text-xs text-slate-400 font-medium">or paste PDF URL:</span>
                  <input
                    type="text"
                    value={form.sizeChartPdf || ''}
                    onChange={(e) => setForm((f) => ({ ...f, sizeChartPdf: e.target.value }))}
                    placeholder="/sizing-chart.pdf or https://.../guide.pdf"
                    className="flex-1 min-w-[200px] rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-black focus:outline-none"
                  />
                  {form.sizeChartPdf && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, sizeChartPdf: '' }))}
                      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
                    >
                      Reset to Default
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-700">Active PDF:</span>
                  <code className="text-slate-800 font-mono text-[11px]">
                    {form.sizeChartPdf ? getMediaUrl(form.sizeChartPdf) : '/sizing-chart.pdf (Official Amayaar Guide)'}
                  </code>
                  <a
                    href={form.sizeChartPdf ? getMediaUrl(form.sizeChartPdf) : '/sizing-chart.pdf'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto text-xs font-bold text-black underline flex items-center gap-1 hover:text-slate-700"
                  >
                    View PDF ↗
                  </a>
                </div>
              </div>

              {/* LIVE CUSTOMER STOREFRONT PREVIEW (WHAT USERS WILL SEE ON ALL MODES) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-black text-white">
                      <Eye className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-tight text-slate-900">
                          Live Customer Preview
                        </h4>
                        <span className="rounded bg-black text-white px-2 py-0.5 text-[9px] font-black uppercase tracking-wider">
                          {form.sizeChartType === 'default'
                            ? `Auto Preset (${resolvedAutoMode === 'bottoms' ? 'Bottoms' : 'Tops'})`
                            : form.sizeChartType === 'tops'
                            ? 'Tops Preset'
                            : form.sizeChartType === 'bottoms'
                            ? 'Bottoms Preset'
                            : form.sizeChartType === 'custom'
                            ? 'Custom Table'
                            : 'Graphic Image'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium">
                        Realtime preview of what customers see when clicking "Sizing chart" on this product.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Unit Toggle */}
                    <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setSection5PreviewUnit('in')}
                        className={`rounded px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          section5PreviewUnit === 'in' ? 'bg-black text-white shadow-2xs' : 'text-slate-500 hover:text-black'
                        }`}
                      >
                        Inches (in)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection5PreviewUnit('cm')}
                        className={`rounded px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          section5PreviewUnit === 'cm' ? 'bg-black text-white shadow-2xs' : 'text-slate-500 hover:text-black'
                        }`}
                      >
                        CM (cm)
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsSizeModalPreviewOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer shadow-xs"
                    >
                      <Ruler className="h-3.5 w-3.5" />
                      <span>Preview Customer Modal</span>
                    </button>
                  </div>
                </div>

                {/* Live Preview Display based on mode */}
                {effectiveSizeChartMode === 'image' ? (
                  form.sizeChartImage ? (
                    <div className="flex flex-col items-center justify-center p-4 bg-white rounded-lg border border-slate-200">
                      <img
                        src={getMediaUrl(form.sizeChartImage)}
                        alt="Product Size Chart"
                        className="max-h-64 object-contain rounded"
                      />
                      <span className="text-[11px] text-slate-500 mt-2 font-medium">
                        Customers will see this visual diagram inside the modal.
                      </span>
                    </div>
                  ) : (
                    <div className="p-6 text-center bg-white rounded-lg border border-dashed border-slate-300 text-slate-400 text-xs">
                      <ImageIcon className="h-8 w-8 mx-auto mb-1 opacity-40" />
                      Upload a graphic image above to preview it here.
                    </div>
                  )
                ) : effectiveSizeChartMode === 'custom' ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-white uppercase text-[10px] font-black tracking-wider">
                          <th className="py-2.5 px-3">Size</th>
                          {previewHasChest && <th className="py-2.5 px-3">Chest / Bust</th>}
                          {previewHasLength && <th className="py-2.5 px-3">Front Length</th>}
                          {previewHasShoulder && <th className="py-2.5 px-3">Shoulder</th>}
                          {previewHasSleeve && <th className="py-2.5 px-3">Sleeve</th>}
                          {previewHasWaist && <th className="py-2.5 px-3">Waist</th>}
                          {previewHasHip && <th className="py-2.5 px-3">Hip</th>}
                          {previewHasInseam && <th className="py-2.5 px-3">Inseam</th>}
                          <th className="py-2.5 px-3 text-right">Customer Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewCustomRows.length > 0 ? (
                          previewCustomRows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-50 transition">
                              <td className="py-2 px-3 font-black text-slate-900">{row.size || '—'}</td>
                              {previewHasChest && (
                                <td className="py-2 px-3 font-medium text-slate-700">
                                  {formatMeasurement(row.chest, section5PreviewUnit)}
                                </td>
                              )}
                              {previewHasLength && (
                                <td className="py-2 px-3 font-medium text-slate-700">
                                  {formatMeasurement(row.length, section5PreviewUnit)}
                                </td>
                              )}
                              {previewHasShoulder && (
                                <td className="py-2 px-3 font-medium text-slate-700">
                                  {formatMeasurement(row.shoulder, section5PreviewUnit)}
                                </td>
                              )}
                              {previewHasSleeve && (
                                <td className="py-2 px-3 font-medium text-slate-700">
                                  {formatMeasurement(row.sleeve, section5PreviewUnit)}
                                </td>
                              )}
                              {previewHasWaist && (
                                <td className="py-2 px-3 font-medium text-slate-700">
                                  {formatMeasurement(row.waist, section5PreviewUnit)}
                                </td>
                              )}
                              {previewHasHip && (
                                <td className="py-2 px-3 font-medium text-slate-700">
                                  {formatMeasurement(row.hip, section5PreviewUnit)}
                                </td>
                              )}
                              {previewHasInseam && (
                                <td className="py-2 px-3 font-medium text-slate-700">
                                  {formatMeasurement(row.inseam, section5PreviewUnit)}
                                </td>
                              )}
                              <td className="py-2 px-3 text-right">
                                <span className="rounded bg-black text-white px-2 py-0.5 text-[9px] font-bold uppercase">
                                  Select
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="8" className="p-4 text-center text-xs text-slate-400">
                              No sizes added yet. Use the table editor above to configure sizes.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : effectiveSizeChartMode === 'bottoms' ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-white uppercase text-[10px] font-black tracking-wider">
                          <th className="py-2.5 px-3">Size / Waist</th>
                          <th className="py-2.5 px-3">Waist Span</th>
                          <th className="py-2.5 px-3">Hip</th>
                          <th className="py-2.5 px-3">Outseam Length</th>
                          <th className="py-2.5 px-3">Inseam</th>
                          <th className="py-2.5 px-3 text-right">Customer Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {DEFAULT_BOTTOMS_ROWS.map((row) => (
                          <tr key={row.size} className="hover:bg-slate-50 transition">
                            <td className="py-2 px-3 font-black text-slate-900">{row.size}</td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.waist, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.hip, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.length, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.inseam, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <span className="rounded bg-black text-white px-2 py-0.5 text-[9px] font-bold uppercase">
                                Select
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-white uppercase text-[10px] font-black tracking-wider">
                          <th className="py-2.5 px-3">Size</th>
                          <th className="py-2.5 px-3">Chest / Bust</th>
                          <th className="py-2.5 px-3">Front Length</th>
                          <th className="py-2.5 px-3">Shoulder</th>
                          <th className="py-2.5 px-3">Sleeve</th>
                          <th className="py-2.5 px-3 text-right">Customer Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {DEFAULT_TOPS_ROWS.map((row) => (
                          <tr key={row.size} className="hover:bg-slate-50 transition">
                            <td className="py-2 px-3 font-black text-slate-900">{row.size}</td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.chest, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.length, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.shoulder, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700">
                              {formatMeasurement(row.sleeve, section5PreviewUnit)}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <span className="rounded bg-black text-white px-2 py-0.5 text-[9px] font-bold uppercase">
                                Select
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Model Fit Reference Footnote */}
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>
                    Fit Reference:{' '}
                    <strong className="text-slate-800">
                      {form.modelInfo || "Model is 5'8\" (172 cm), 70 kg, Wearing M Size."}
                    </strong>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Auto-synced with Section 5 fit settings
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 6: EXCHANGE POLICY */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleCollapse('exchange')}
            className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <RotateCcw className="h-4 w-4 text-slate-700 shrink-0" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">6. Exchange Policy</h2>
                {collapsed.exchange && (
                  <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                    {form.exchangeDays || 7} Days Return/Exchange Policy
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                {collapsed.exchange ? 'Expand' : 'Contract'}
              </span>
              <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.exchange ? '' : 'rotate-180'}`}>
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </button>

          {!collapsed.exchange && (
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-500">
                Set product-specific return or doorstep exchange rules. Leave empty to use global store settings.
              </p>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exchange Window (Days)</label>
                  <input
                    type="number"
                    name="exchangeDays"
                    min="0"
                    max="90"
                    value={form.exchangeDays}
                    onChange={handleChange}
                    placeholder="7"
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-black focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">e.g. 7 days doorstep pickup</span>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Product Specific Exchange Policy Notes <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    name="exchangePolicy"
                    rows={2}
                    value={form.exchangePolicy}
                    onChange={handleChange}
                    placeholder="e.g. Hassle-free 7-day doorstep exchange & return. Items must be in original condition with tags attached."
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-xs font-normal text-slate-900 focus:border-black focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 7: PRODUCT IMAGES */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleCollapse('images')}
            className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ImageIcon className="h-4 w-4 text-slate-700 shrink-0" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">7. Product Images</h2>
                {collapsed.images && (
                  <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                    {form.images.length} image(s) selected
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                {collapsed.images ? 'Expand' : 'Contract'}
              </span>
              <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.images ? '' : 'rotate-180'}`}>
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </button>

          {!collapsed.images && (
            <div className="p-5 space-y-4">
              {/* Option A: Direct File Upload */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                    <Upload className="h-3.5 w-3.5 text-black" /> Option A: Select File(s) from Computer
                  </span>
                  <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    Recommended: 900 × 1260 px or 1080 × 1440 px (5:7 Portrait)
                  </span>
                </div>
                <label
                  className="relative flex flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 p-3.5 text-center cursor-pointer hover:bg-slate-100/70 hover:border-slate-400 transition data-[dragging=true]:border-black data-[dragging=true]:bg-slate-100"
                  {...fileDropProps(handleFileUpload, {
                    accept: 'image/*',
                    disabled: uploading,
                    onReject: () => toast.error('Drop an image file. JPG, PNG, WEBP, GIF, and HEIC are accepted.'),
                  })}
                >
                  <input type="file" accept="image/*" multiple onChange={handleFileUpload} className="hidden" />
                  {uploadTarget === 'images' ? (
                    <UploadProgress percent={uploadPercent} live={uploadLive} label="Uploading image" />
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-black">
                        <ImageIcon className="h-4 w-4" />
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-bold text-slate-800">
                          Choose Product Image(s) <span className="text-black font-semibold underline">or drag & drop</span>
                        </p>
                        <p className="text-[10px] text-slate-500 font-medium">JPG, PNG, WEBP, GIF, or HEIC. Photos are resized. Each file must be under 50MB.</p>
                      </div>
                    </div>
                  )}
                </label>
              </div>

              {/* Divider OR */}
              <div className="relative flex items-center justify-center my-1">
                <div className="w-full border-t border-slate-200" />
                <span className="absolute bg-white px-2.5 text-[10px] font-bold text-slate-400">OR</span>
              </div>

              {/* Option B: Image URL Input */}
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                  <LinkIcon className="h-3.5 w-3.5 text-black" /> Option B: Add Image URL
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://images.unsplash.com/photo-..."
                    className="flex-1 rounded-md border border-slate-300 px-3.5 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-black focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddUrl}
                    className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-black transition"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Uploaded Images Thumbnails Grid */}
              {form.images.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-600">Selected Product Images ({form.images.length}):</span>
                  <div className="grid grid-cols-4 gap-2.5">
                    {form.images.map((imgUrl, idx) => {
                      const fullSrc = getMediaUrl(imgUrl);
                      return (
                        <div
                          key={idx}
                          className="group relative aspect-square rounded-md overflow-hidden border border-slate-300 bg-slate-100 shadow-xs"
                        >
                          <img src={fullSrc} alt={`Product ${idx + 1}`} className="h-full w-full object-cover" />
                          {idx === 0 && (
                            <span className="absolute top-1 left-1 rounded bg-black/70 px-1 py-0.5 text-[8px] font-bold text-white uppercase">
                              Main
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => removeImage(idx)}
                            className="absolute top-1 right-1 rounded bg-rose-600 p-1 text-white opacity-90 hover:bg-rose-700 transition"
                            title="Remove Image"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 8: VISIBILITY & PUBLISHING */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => toggleCollapse('visibility')}
            className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition cursor-pointer text-left border-b border-slate-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Eye className="h-4 w-4 text-slate-700 shrink-0" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">8. Visibility & Publishing</h2>
                {collapsed.visibility && (
                  <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm mt-0.5">
                    Status: {form.isActive ? 'Active (Live)' : 'Draft (Hidden)'} {form.isFeatured ? '• Featured' : ''}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500 hover:text-black hidden sm:inline">
                {collapsed.visibility ? 'Expand' : 'Contract'}
              </span>
              <span className={`p-1 rounded-md text-slate-500 hover:bg-slate-200/60 transition-transform duration-200 ${collapsed.visibility ? '' : 'rotate-180'}`}>
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </button>

          {!collapsed.visibility && (
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div>
                  <span className="block text-xs font-bold text-slate-900">Featured Product</span>
                  <span className="block text-[11px] text-slate-500">Show on homepage featured collection</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    name="isFeatured"
                    checked={form.isFeatured}
                    onChange={handleChange}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div>
                  <span className="block text-xs font-bold text-slate-900">Active Status</span>
                  <span className="block text-[11px] text-slate-500">Visible for customers to buy</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    name="isActive"
                    checked={form.isActive}
                    onChange={handleChange}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>
          )}
        </div>

          <div className="fixed bottom-0 left-0 right-0 z-30 bg-transparent px-4 py-3 md:left-64 sm:px-6">
            <div className="mx-auto flex max-w-6xl items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/products')}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex items-center gap-1.5 rounded-md bg-black px-6 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-neutral-800 active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : isEdit ? 'Update Product' : 'Create Product'}
              </button>
            </div>
          </div>
        </form>

        {/* RIGHT PREVIEW COLUMN */}
        <div className="lg:col-span-5">
          <div className="sticky top-4 z-20 max-h-[calc(100vh-9.5rem)] space-y-3 overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            {/* Preview Mode Switcher */}
            <div className="space-y-2 border-b border-slate-200 pb-2.5">
              <div className="grid grid-cols-3 gap-0.5 rounded-md bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewTab('card')}
                  className={`whitespace-nowrap rounded px-1.5 py-1.5 text-center text-[11px] font-bold transition ${previewTab === 'card' ? 'bg-white text-black shadow-xs' : 'text-slate-600 hover:text-black'
                    }`}
                >
                  Card Preview
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('details')}
                  className={`whitespace-nowrap rounded px-1.5 py-1.5 text-center text-[11px] font-bold transition ${previewTab === 'details' ? 'bg-white text-black shadow-xs' : 'text-slate-600 hover:text-black'
                    }`}
                >
                  Storefront Tabs
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('sizeChart')}
                  className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded px-1.5 py-1.5 text-[11px] font-bold transition ${previewTab === 'sizeChart' ? 'bg-white text-black shadow-xs' : 'text-slate-600 hover:text-black'
                    }`}
                >
                  <Ruler className="h-3 w-3 shrink-0" />
                  <span>Size Chart</span>
                </button>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCustomerPreviewOpen(true)}
                  className="inline-flex items-center gap-1 rounded-md bg-black px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  <Eye className="h-3 w-3" /> Full page
                </button>
                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-black">
                  <Check className="h-3 w-3" /> Realtime
                </span>
              </div>
            </div>

            {/* PREVIEW VIEW 1: PRODUCT CARD */}
            {previewTab === 'card' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shadow-xs">
                <div className="relative aspect-[4/3] bg-slate-900">
                  {mainImage ? (
                    <img src={mainImage} alt="Preview" className="h-full w-full object-cover object-top" />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500">
                      <ImageIcon className="h-8 w-8 mb-1 opacity-40" />
                      <span className="text-xs font-medium">Product image preview</span>
                    </div>
                  )}
                  {form.isFeatured && (
                    <span className="absolute top-2 left-2 bg-amber-500 px-2 py-0.5 text-[9px] font-extrabold uppercase text-white rounded">
                      Featured
                    </span>
                  )}
                  {discountPercent > 0 && (
                    <span className="absolute top-2 right-2 bg-rose-600 px-2 py-0.5 text-[9px] font-extrabold text-white rounded">
                      {discountPercent}% OFF
                    </span>
                  )}
                </div>

                <div className="p-3.5 space-y-1.5 bg-white">
                  <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
                    {form.brand || 'BRAND'}
                  </p>
                  <h4 className="text-xs font-bold text-slate-900 truncate">
                    {form.name || 'Product Title'}
                  </h4>
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-extrabold text-slate-900">
                      ₹{form.price ? Number(form.price).toLocaleString('en-IN') : '0'}
                    </span>
                    {form.mrp && Number(form.mrp) > Number(form.price) && (
                      <span className="text-xs text-slate-400 line-through font-medium">
                        ₹{Number(form.mrp).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <div className="pt-1 flex items-center justify-between text-[10px] text-slate-500 font-medium border-t border-slate-100 mt-2">
                    <span>
                      Stock: <strong className="text-slate-800">{form.stock || 0} units</strong>
                    </span>
                    <span className={form.isActive ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                      {form.isActive ? 'In Stock' : 'Draft'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* PREVIEW VIEW 2: STOREFRONT TABS PREVIEW */}
            {previewTab === 'details' && (
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
                {/* Sizing Chart Bar matching Storefront */}
                <div className="flex items-center justify-between text-[11px] text-neutral-600 pb-2 border-b border-neutral-100">
                  <span className="font-medium text-neutral-600 truncate max-w-[170px]">
                    {form.modelInfo || "Model is 5'8\" (172 cm), 70 kg, Wearing M Size"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSizeModalPreviewOpen(true)}
                    className="text-neutral-900 font-bold flex items-center gap-1 hover:underline cursor-pointer shrink-0"
                  >
                    <Ruler className="h-3 w-3 text-neutral-900" />
                    <span>Sizing chart</span>
                  </button>
                </div>

                <div className="flex items-center justify-between border-b border-neutral-200 text-xs font-medium text-neutral-500 pb-1">
                  <button
                    type="button"
                    onClick={() => setStorefrontActiveTab('description')}
                    className={`pb-1 px-1.5 transition text-[11px] font-bold relative ${storefrontActiveTab === 'description' ? 'text-black' : 'text-neutral-400 hover:text-black'
                      }`}
                  >
                    Description
                    {storefrontActiveTab === 'description' && (
                      <div className="absolute bottom-[-5px] left-0 right-0 h-[2px] bg-black" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setStorefrontActiveTab('details')}
                    className={`pb-1 px-1.5 transition text-[11px] font-bold relative ${storefrontActiveTab === 'details' ? 'text-black' : 'text-neutral-400 hover:text-black'
                      }`}
                  >
                    Details
                    {storefrontActiveTab === 'details' && (
                      <div className="absolute bottom-[-5px] left-0 right-0 h-[2px] bg-black" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setStorefrontActiveTab('exchange')}
                    className={`pb-1 px-1.5 transition text-[11px] font-bold relative ${storefrontActiveTab === 'exchange' ? 'text-black' : 'text-neutral-400 hover:text-black'
                      }`}
                  >
                    Exchange Policy
                    {storefrontActiveTab === 'exchange' && (
                      <div className="absolute bottom-[-5px] left-0 right-0 h-[2px] bg-black" />
                    )}
                  </button>
                </div>

                {/* Tab 1 Content: Description + Key Features */}
                {storefrontActiveTab === 'description' && (
                  <div className="space-y-3 text-[11px] text-neutral-700 leading-relaxed">
                    <p className="text-neutral-600">
                      {form.description || 'Product description will appear here as entered in the form.'}
                    </p>

                    {form.keyFeatures.length > 0 && (
                      <div className="pt-2 border-t border-neutral-100">
                        <p className="font-bold text-neutral-900 mb-1">Key Features:</p>
                        <ul className="space-y-1 text-neutral-600">
                          {form.keyFeatures.map((feat, i) => (
                            <li key={i} className="flex items-start gap-1.5 text-[11px]">
                              <span className="text-black font-bold">•</span>
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {form.detailedDescription && (
                      <div className="pt-2 border-t border-neutral-100">
                        <p className="font-bold text-neutral-900 mb-0.5">Detailed Description:</p>
                        <p className="text-neutral-600 whitespace-pre-line">{form.detailedDescription}</p>
                      </div>
                    )}

                    {form.whatsOnPrint && (
                      <div>
                        <p className="font-bold text-neutral-900 mb-0.5">Whats on Print:</p>
                        <p className="text-neutral-600">{form.whatsOnPrint}</p>
                      </div>
                    )}

                    {form.stylingTip && (
                      <div>
                        <p className="font-bold text-neutral-900 mb-0.5">Styling Tip:</p>
                        <p className="text-neutral-600">{form.stylingTip}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 2 Content: Details */}
                {storefrontActiveTab === 'details' && (
                  <div className="space-y-1.5 text-[11px] text-neutral-700 leading-relaxed">
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Fabric</span>
                      <span className="font-medium text-neutral-900">
                        {form.fabric || '100% Super Combed Terry Cotton (Default)'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Fabric Weight</span>
                      <span className="font-medium text-neutral-900">
                        {form.gsm || '380 GSM Heavyweight Fabric (Default)'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Fit</span>
                      <span className="font-medium text-neutral-900">
                        {form.fit || 'Oversized Streetwear Fit, Dropped Shoulder (Default)'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-neutral-100">
                      <span className="font-semibold text-neutral-500">Country of Origin</span>
                      <span className="font-medium text-neutral-900">
                        {form.countryOfOrigin || 'India'}
                      </span>
                    </div>
                    <div className="py-1">
                      <span className="font-semibold text-neutral-500 block mb-0.5">Care Instructions</span>
                      <p className="text-neutral-600 text-[10px] leading-normal">
                        {form.washCare ||
                          'Machine wash cold inside out with similar colors. Do not iron directly on print. Tumble dry low.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Tab 3 Content: Exchange Policy */}
                {storefrontActiveTab === 'exchange' && (
                  <div className="space-y-2 text-[11px] text-neutral-700 leading-relaxed">
                    <div className="p-2 rounded bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                      <span className="font-bold text-neutral-900 flex items-center gap-1 text-[11px]">
                        <RotateCcw className="h-3.5 w-3.5 text-neutral-800" />
                        <span>{form.exchangeDays || 7} Days Doorstep Exchange & Return</span>
                      </span>
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-full">
                        FREE EXCHANGE
                      </span>
                    </div>

                    <div>
                      <p className="font-bold text-neutral-900 mb-0.5">Exchange Policy:</p>
                      <p className="text-[10px] text-neutral-600">
                        {form.exchangePolicy ||
                          'Hassle-free doorstep exchange & return. Items must be in original condition, unworn, unwashed with original brand tags attached.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PREVIEW VIEW 3: STOREFRONT SIZE CHART PREVIEW */}
            {previewTab === 'sizeChart' && (
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Ruler className="h-3.5 w-3.5 text-black" />
                    <span className="text-xs font-black uppercase text-slate-900">
                      Storefront Size Chart
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSizeModalPreviewOpen(true)}
                    className="text-[10px] font-bold text-black underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Full Modal</span>
                    <Eye className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span className="font-semibold text-slate-700">
                    Mode:{' '}
                    {form.sizeChartType === 'default'
                      ? `Auto (${resolvedAutoMode})`
                      : form.sizeChartType}
                  </span>
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
                    <button
                      type="button"
                      onClick={() => setSection5PreviewUnit('in')}
                      className={`px-1.5 py-0.5 text-[9px] font-bold rounded cursor-pointer ${
                        section5PreviewUnit === 'in' ? 'bg-black text-white' : 'text-slate-600'
                      }`}
                    >
                      in
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection5PreviewUnit('cm')}
                      className={`px-1.5 py-0.5 text-[9px] font-bold rounded cursor-pointer ${
                        section5PreviewUnit === 'cm' ? 'bg-black text-white' : 'text-slate-600'
                      }`}
                    >
                      cm
                    </button>
                  </div>
                </div>

                {effectiveSizeChartMode === 'image' && form.sizeChartImage ? (
                  <div className="flex justify-center p-2 bg-slate-50 rounded border border-slate-100">
                    <img
                      src={getMediaUrl(form.sizeChartImage)}
                      alt="Chart"
                      className="max-h-40 object-contain rounded"
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded border border-slate-200 text-[10px]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-white font-bold">
                          <th className="p-1.5">Size</th>
                          <th className="p-1.5">
                            {effectiveSizeChartMode === 'bottoms' ? 'Waist' : 'Chest'}
                          </th>
                          <th className="p-1.5">Length</th>
                          <th className="p-1.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(effectiveSizeChartMode === 'custom'
                          ? previewCustomRows
                          : effectiveSizeChartMode === 'bottoms'
                          ? DEFAULT_BOTTOMS_ROWS
                          : DEFAULT_TOPS_ROWS
                        ).map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="p-1.5 font-bold text-slate-900">{row.size}</td>
                            <td className="p-1.5 text-slate-700">
                              {formatMeasurement(
                                row.chest || row.waist,
                                section5PreviewUnit
                              )}
                            </td>
                            <td className="p-1.5 text-slate-700">
                              {formatMeasurement(row.length, section5PreviewUnit)}
                            </td>
                            <td className="p-1.5 text-right">
                              <span className="rounded bg-black text-white px-1.5 py-0.5 text-[8px] font-bold uppercase">
                                Select
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="rounded bg-slate-50 p-2 border border-slate-100 text-[10px] text-slate-600 space-y-0.5">
                  <p className="font-bold text-slate-800">
                    Fit:{' '}
                    <span className="font-normal">
                      {form.modelInfo || "Model is 5'8\", 70 kg, Wearing M"}
                    </span>
                  </p>
                  <p className="text-[9px] text-slate-400">
                    Free 7-day size exchange enabled for customer reassurance.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* FULL SCREEN CUSTOMER SIZING CHART PREVIEW MODAL */}
      <SizeChartPreviewModal
        isOpen={isSizeModalPreviewOpen}
        onClose={() => setIsSizeModalPreviewOpen(false)}
        product={form}
        categories={categories}
      />
      <CustomerProductPreview
        open={customerPreviewOpen}
        onClose={() => setCustomerPreviewOpen(false)}
        product={form}
        categoryName={categories.find((category) => category._id === form.category)?.name || ''}
        related={current?.related || []}
      />
    </div>
  );
}
