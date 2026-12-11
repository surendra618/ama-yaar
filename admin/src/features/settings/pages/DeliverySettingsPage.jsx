import { useState, useEffect } from 'react';
import {
  Truck,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  Save,
  Sparkles,
  RefreshCw,
  Clock,
  ShieldCheck,
  ShoppingBag,
  Info,
  RotateCcw,
  FileText,
  Eye,
  Check,
  Box,
  Key,
  ExternalLink,
  Copy,
  MapPin,
  Zap,
  Lock,
  EyeOff,
  Link2,
  Phone,
  Smartphone,
  Mail,
} from 'lucide-react';
import api from '../../../lib/axios';
import Loader from '../../../components/Loader';
import { calculateGst } from '../../../utils/gst';

const GST_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
];

export default function DeliverySettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('delivery'); // 'delivery' | 'exchange' | 'details' | 'preview' | 'shiprocket'
  const [previewTab, setPreviewTab] = useState('description'); // for the storefront tab preview

  // Shiprocket states
  const [pickupLocations, setPickupLocations] = useState([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [webhookCopied, setWebhookCopied] = useState(false);

  const [formData, setFormData] = useState({
    // Delivery
    deliveryCharge: 49,
    freeDeliveryThreshold: 500,
    isFreeDeliveryEnabled: true,
    isDeliveryFeeActive: true,
    estimatedDeliveryDays: '2-4 business days',
    // Exchange Policy
    exchangePolicyEnabled: true,
    exchangeDays: 7,
    exchangeCharge: 0,
    isExchangeFree: true,
    exchangePolicyText:
      'Hassle-free 7-day doorstep exchange & return. Items must be in original condition, unworn, unwashed with original brand tags attached.',
    returnPolicyText:
      'Easy returns within 7 days of delivery. Refunds are credited to the original payment mode or store credit within 24-48 hours after quality check.',
    // Product Details Defaults
    defaultFabric: '100% Super Combed Terry Cotton',
    defaultGsm: '380 GSM Heavyweight Fabric',
    defaultFit: 'Oversized Streetwear Fit, Dropped Shoulder',
    defaultCare:
      'Machine wash cold inside out with similar colors. Do not iron directly on print. Tumble dry low.',
    defaultCountryOfOrigin: 'India',
    defaultStylingTip:
      'Complete the look with our Black Rugged Jeans or Cargo Pants and clean white sneakers for an effortless street vibe.',
    defaultWhatsOnPrint:
      'High-density puff and screen print with reinforced twin needle stitching.',
    // Shiprocket Logistics
    shiprocketEnabled: false,
    shiprocketEmail: '',
    shiprocketPassword: '',
    shiprocketToken: '',
    shiprocketPickupLocation: 'Primary',
    shiprocketSenderPincode: '110001',
    shiprocketAutoCreateOrder: false,
    shiprocketAutoGenerateAwb: false,
    defaultPackageWeight: 0.5,
    defaultPackageLength: 25,
    defaultPackageBreadth: 20,
    defaultPackageHeight: 5,
    // Contact & Support Info
    contactPhone: '+91 98765 43210 / +91 88000 11223',
    contactPhoneHours: 'Available Mon – Sat, 10:00 AM to 7:00 PM IST',
    contactEmail: 'support@amayaan.in',
    contactEmailNote: 'We respond to all customer emails within 24 hours.',
    contactAddress:
      'AMA YAAR Apparel HQ, Plot 42, Fashion Hub Complex, Okhla Phase III, New Delhi, India 110020',
    contactHours: 'Monday – Saturday: 10:00 AM – 7:00 PM IST',
    contactHoursNote: 'Sunday: Closed for drop processing & maintenance',
    platformFeeEnabled: false,
    platformFeeType: 'flat',
    platformFeeValue: 0,
    platformFeeLabel: 'Platform fee',
    gstEnabled: true,
    gstPriceMode: 'exclusive',
    gstin: '',
    gstLegalName: '',
    gstStoreState: 'Delhi',
    gstSlabThreshold: 2500,
    gstRateUpto: 5,
    gstRateAbove: 18,
    gstCgstUpto: 2.5,
    gstSgstUpto: 2.5,
    gstIgstUpto: 5,
    gstCgstAbove: 9,
    gstSgstAbove: 9,
    gstIgstAbove: 18,
    gstOnDelivery: true,
    gstOnPlatformFee: true,
    gstSlabBasis: 'net',
    gstChargesInclusive: true,
    gstDeliveryRateMode: 'goods',
    gstDeliveryRate: 18,
    gstPlatformFeeRateMode: 'goods',
    gstPlatformFeeRate: 18,
    creatorCommissionBase: 'excl_gst',
    phoneLoginEnabled: true,
  });

  const [previewSubtotal, setPreviewSubtotal] = useState(399);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/settings/delivery');
      const data = res.data?.data || res.data;
      if (data) {
        setFormData({
          deliveryCharge: data.deliveryCharge ?? 49,
          freeDeliveryThreshold: data.freeDeliveryThreshold ?? 500,
          isFreeDeliveryEnabled: data.isFreeDeliveryEnabled ?? true,
          isDeliveryFeeActive: data.isDeliveryFeeActive ?? true,
          estimatedDeliveryDays: data.estimatedDeliveryDays || '2-4 business days',
          exchangePolicyEnabled: data.exchangePolicyEnabled ?? true,
          exchangeDays: data.exchangeDays ?? 7,
          exchangeCharge: data.exchangeCharge ?? 0,
          isExchangeFree: data.isExchangeFree ?? true,
          exchangePolicyText:
            data.exchangePolicyText ||
            'Hassle-free 7-day doorstep exchange & return. Items must be in original condition, unworn, unwashed with original brand tags attached.',
          returnPolicyText:
            data.returnPolicyText ||
            'Easy returns within 7 days of delivery. Refunds are credited to the original payment mode or store credit within 24-48 hours after quality check.',
          defaultFabric: data.defaultFabric || '100% Super Combed Terry Cotton',
          defaultGsm: data.defaultGsm || '380 GSM Heavyweight Fabric',
          defaultFit: data.defaultFit || 'Oversized Streetwear Fit, Dropped Shoulder',
          defaultCare:
            data.defaultCare ||
            'Machine wash cold inside out with similar colors. Do not iron directly on print. Tumble dry low.',
          defaultCountryOfOrigin: data.defaultCountryOfOrigin || 'India',
          defaultStylingTip:
            data.defaultStylingTip ||
            'Complete the look with our Black Rugged Jeans or Cargo Pants and clean white sneakers for an effortless street vibe.',
          defaultWhatsOnPrint:
            data.defaultWhatsOnPrint ||
            'High-density puff and screen print with reinforced twin needle stitching.',
          shiprocketEnabled: data.shiprocketEnabled ?? false,
          shiprocketEmail: data.shiprocketEmail || '',
          shiprocketPassword: data.shiprocketPassword || '',
          shiprocketToken: data.shiprocketToken || '',
          shiprocketPickupLocation: data.shiprocketPickupLocation || 'Primary',
          shiprocketSenderPincode: data.shiprocketSenderPincode || '110001',
          shiprocketAutoCreateOrder: data.shiprocketAutoCreateOrder ?? false,
          shiprocketAutoGenerateAwb: data.shiprocketAutoGenerateAwb ?? false,
          defaultPackageWeight: data.defaultPackageWeight ?? 0.5,
          defaultPackageLength: data.defaultPackageLength ?? 25,
          defaultPackageBreadth: data.defaultPackageBreadth ?? 20,
          defaultPackageHeight: data.defaultPackageHeight ?? 5,
          contactPhone: data.contactPhone || '+91 98765 43210 / +91 88000 11223',
          contactPhoneHours: data.contactPhoneHours || 'Available Mon – Sat, 10:00 AM to 7:00 PM IST',
          contactEmail: data.contactEmail || 'support@amayaan.in',
          contactEmailNote: data.contactEmailNote || 'We respond to all customer emails within 24 hours.',
          contactAddress:
            data.contactAddress ||
            'AMA YAAR Apparel HQ, Plot 42, Fashion Hub Complex, Okhla Phase III, New Delhi, India 110020',
          contactHours: data.contactHours || 'Monday – Saturday: 10:00 AM – 7:00 PM IST',
          contactHoursNote: data.contactHoursNote || 'Sunday: Closed for drop processing & maintenance',
          platformFeeEnabled: data.platformFeeEnabled ?? false,
          platformFeeType: data.platformFeeType === 'percent' ? 'percent' : 'flat',
          platformFeeValue: data.platformFeeValue ?? 0,
          platformFeeLabel: data.platformFeeLabel || 'Platform fee',
          gstEnabled: data.gstEnabled !== false,
          gstPriceMode: data.gstPriceMode === 'inclusive' ? 'inclusive' : 'exclusive',
          gstin: data.gstin || '',
          gstLegalName: data.gstLegalName || '',
          gstStoreState: data.gstStoreState || 'Delhi',
          gstSlabThreshold: data.gstSlabThreshold ?? 2500,
          gstRateUpto: data.gstRateUpto ?? 5,
          gstRateAbove: data.gstRateAbove ?? 18,
          gstCgstUpto: data.gstCgstUpto ?? (Number(data.gstRateUpto ?? 5) / 2),
          gstSgstUpto: data.gstSgstUpto ?? (Number(data.gstRateUpto ?? 5) / 2),
          gstIgstUpto: data.gstIgstUpto ?? (data.gstRateUpto ?? 5),
          gstCgstAbove: data.gstCgstAbove ?? (Number(data.gstRateAbove ?? 18) / 2),
          gstSgstAbove: data.gstSgstAbove ?? (Number(data.gstRateAbove ?? 18) / 2),
          gstIgstAbove: data.gstIgstAbove ?? (data.gstRateAbove ?? 18),
          gstOnDelivery: data.gstOnDelivery !== false,
          gstOnPlatformFee: data.gstOnPlatformFee !== false,
          gstSlabBasis: data.gstSlabBasis === 'listed' ? 'listed' : 'net',
          gstChargesInclusive: data.gstChargesInclusive !== false,
          gstDeliveryRateMode: data.gstDeliveryRateMode === 'fixed' ? 'fixed' : 'goods',
          gstDeliveryRate: data.gstDeliveryRate ?? 18,
          gstPlatformFeeRateMode: data.gstPlatformFeeRateMode === 'fixed' ? 'fixed' : 'goods',
          gstPlatformFeeRate: data.gstPlatformFeeRate ?? 18,
          creatorCommissionBase: data.creatorCommissionBase === 'incl_gst' ? 'incl_gst' : 'excl_gst',
          phoneLoginEnabled: data.phoneLoginEnabled ?? true,
        });
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
      setError('Failed to fetch settings. Please check backend connection.');
    } finally {
      setLoading(false);
    }
  };

  const fetchPickupLocations = async () => {
    setLoadingLocations(true);
    try {
      const res = await api.get('/shiprocket/pickup-locations');
      const locs = res.data?.data || res.data || [];
      setPickupLocations(locs);
      if (locs.length > 0 && !formData.shiprocketPickupLocation) {
        setFormData((prev) => ({ ...prev, shiprocketPickupLocation: locs[0].pickupLocation }));
      }
    } catch (err) {
      console.warn('Failed to fetch pickup locations:', err);
    } finally {
      setLoadingLocations(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'shiprocket') {
      fetchPickupLocations();
    }
  }, [activeTab]);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const res = await api.post('/shiprocket/test-connection', {
        email: formData.shiprocketEmail,
        password: formData.shiprocketPassword,
        token: formData.shiprocketToken,
      });
      const data = res.data?.data || res.data;
      setTestResult({
        success: true,
        message: res.data?.message || 'Connection successful! Verified Shiprocket credentials.',
        userData: data?.userData,
      });
      fetchPickupLocations();
    } catch (err) {
      setTestResult({
        success: false,
        message: err.response?.data?.message || 'Connection failed. Please check your credentials.',
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const getBackendOrigin = () => {
    const base = api.defaults.baseURL || import.meta.env.VITE_API_BASE_URL || '';
    return base.replace(/\/api\/v1\/?$/, '') || (typeof window !== 'undefined' ? window.location.origin : '');
  };

  const copyWebhookUrl = () => {
    const backendOrigin = getBackendOrigin();
    const url = `${backendOrigin}/api/v1/shiprocket/webhook`;
    navigator.clipboard.writeText(url);
    setWebhookCopied(true);
    setTimeout(() => setWebhookCopied(false), 2500);
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    setSaveSuccess(false);
  };

  const handleDeliveryPreset = (preset) => {
    if (preset === 'free_all') {
      setFormData((prev) => ({
        ...prev,
        isDeliveryFeeActive: false,
      }));
    } else if (preset === 'standard') {
      setFormData((prev) => ({
        ...prev,
        isDeliveryFeeActive: true,
        deliveryCharge: 49,
        freeDeliveryThreshold: 499,
        isFreeDeliveryEnabled: true,
      }));
    } else if (preset === 'premium') {
      setFormData((prev) => ({
        ...prev,
        isDeliveryFeeActive: true,
        deliveryCharge: 99,
        freeDeliveryThreshold: 999,
        isFreeDeliveryEnabled: true,
      }));
    }
    setSaveSuccess(false);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setError(null);
    setSaveSuccess(false);

    try {
      const payload = {
        deliveryCharge: Number(formData.deliveryCharge),
        freeDeliveryThreshold: Number(formData.freeDeliveryThreshold),
        isFreeDeliveryEnabled: Boolean(formData.isFreeDeliveryEnabled),
        isDeliveryFeeActive: Boolean(formData.isDeliveryFeeActive),
        estimatedDeliveryDays: String(formData.estimatedDeliveryDays).trim(),
        exchangePolicyEnabled: Boolean(formData.exchangePolicyEnabled),
        exchangeDays: Number(formData.exchangeDays),
        exchangeCharge: Number(formData.exchangeCharge),
        isExchangeFree: Boolean(formData.isExchangeFree),
        exchangePolicyText: String(formData.exchangePolicyText).trim(),
        returnPolicyText: String(formData.returnPolicyText).trim(),
        defaultFabric: String(formData.defaultFabric).trim(),
        defaultGsm: String(formData.defaultGsm).trim(),
        defaultFit: String(formData.defaultFit).trim(),
        defaultCare: String(formData.defaultCare).trim(),
        defaultCountryOfOrigin: String(formData.defaultCountryOfOrigin).trim(),
        defaultStylingTip: String(formData.defaultStylingTip).trim(),
        defaultWhatsOnPrint: String(formData.defaultWhatsOnPrint).trim(),
        shiprocketEnabled: Boolean(formData.shiprocketEnabled),
        shiprocketEmail: String(formData.shiprocketEmail).trim(),
        shiprocketPassword: String(formData.shiprocketPassword).trim(),
        shiprocketToken: String(formData.shiprocketToken || '').trim(),
        shiprocketPickupLocation: String(formData.shiprocketPickupLocation).trim(),
        shiprocketSenderPincode: String(formData.shiprocketSenderPincode).trim(),
        shiprocketAutoCreateOrder: Boolean(formData.shiprocketAutoCreateOrder),
        shiprocketAutoGenerateAwb: Boolean(formData.shiprocketAutoGenerateAwb),
        defaultPackageWeight: Number(formData.defaultPackageWeight) || 0.5,
        defaultPackageLength: Number(formData.defaultPackageLength) || 25,
        defaultPackageBreadth: Number(formData.defaultPackageBreadth) || 20,
        defaultPackageHeight: Number(formData.defaultPackageHeight) || 5,
        contactPhone: String(formData.contactPhone).trim(),
        contactPhoneHours: String(formData.contactPhoneHours).trim(),
        contactEmail: String(formData.contactEmail).trim(),
        contactEmailNote: String(formData.contactEmailNote).trim(),
        contactAddress: String(formData.contactAddress).trim(),
        contactHours: String(formData.contactHours).trim(),
        contactHoursNote: String(formData.contactHoursNote).trim(),
        platformFeeEnabled: Boolean(formData.platformFeeEnabled),
        platformFeeType: formData.platformFeeType === 'percent' ? 'percent' : 'flat',
        platformFeeValue: Number(formData.platformFeeValue) || 0,
        platformFeeLabel: String(formData.platformFeeLabel || 'Platform fee').trim(),
        gstEnabled: Boolean(formData.gstEnabled),
        gstPriceMode: formData.gstPriceMode === 'inclusive' ? 'inclusive' : 'exclusive',
        gstin: String(formData.gstin || '').trim(),
        gstLegalName: String(formData.gstLegalName || '').trim(),
        gstStoreState: String(formData.gstStoreState || '').trim(),
        gstSlabThreshold: Number(formData.gstSlabThreshold) || 0,
        gstCgstUpto: Number(formData.gstCgstUpto) || 0,
        gstSgstUpto: Number(formData.gstSgstUpto) || 0,
        gstIgstUpto: Number(formData.gstIgstUpto) || 0,
        gstCgstAbove: Number(formData.gstCgstAbove) || 0,
        gstSgstAbove: Number(formData.gstSgstAbove) || 0,
        gstIgstAbove: Number(formData.gstIgstAbove) || 0,
        gstRateUpto: (Number(formData.gstCgstUpto) || 0) + (Number(formData.gstSgstUpto) || 0),
        gstRateAbove: (Number(formData.gstCgstAbove) || 0) + (Number(formData.gstSgstAbove) || 0),
        gstOnDelivery: Boolean(formData.gstOnDelivery),
        gstOnPlatformFee: Boolean(formData.gstOnPlatformFee),
        gstSlabBasis: formData.gstSlabBasis === 'listed' ? 'listed' : 'net',
        gstChargesInclusive: Boolean(formData.gstChargesInclusive),
        gstDeliveryRateMode: formData.gstDeliveryRateMode === 'fixed' ? 'fixed' : 'goods',
        gstDeliveryRate: Math.min(100, Math.max(0, Number(formData.gstDeliveryRate) || 0)),
        gstPlatformFeeRateMode: formData.gstPlatformFeeRateMode === 'fixed' ? 'fixed' : 'goods',
        gstPlatformFeeRate: Math.min(100, Math.max(0, Number(formData.gstPlatformFeeRate) || 0)),
        creatorCommissionBase: formData.creatorCommissionBase === 'incl_gst' ? 'incl_gst' : 'excl_gst',
        phoneLoginEnabled: Boolean(formData.phoneLoginEnabled),
      };

      const res = await api.put('/settings/delivery', payload);
      if (res.data?.success || res.status === 200) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 4000);
      }
    } catch (err) {
      console.error('Failed to update settings:', err);
      setError(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  // Preview calculations
  const isFreeInPreview =
    !formData.isDeliveryFeeActive ||
    (formData.isFreeDeliveryEnabled && previewSubtotal >= formData.freeDeliveryThreshold);
  const calculatedFeeInPreview = isFreeInPreview ? 0 : Number(formData.deliveryCharge);
  const previewNet = Math.max(0, Number(previewSubtotal) || 0);
  const previewPlatformFee = formData.platformFeeEnabled
    ? (formData.platformFeeType === 'percent'
      ? Math.round((previewNet * Math.min(100, Number(formData.platformFeeValue) || 0)) / 100)
      : Math.round(Number(formData.platformFeeValue) || 0))
    : 0;
  // Same GST rules as checkout, for one item at the simulated price, to a customer in the store state.
  const previewGst = calculateGst({
    lines: previewNet > 0 ? [{ price: previewNet, quantity: 1 }] : [],
    deliveryCharge: calculatedFeeInPreview,
    platformFee: previewPlatformFee,
    customerState: formData.gstStoreState,
    settings: formData,
  });
  const previewTotal = Math.round(previewNet + calculatedFeeInPreview + previewPlatformFee + previewGst.taxAdded);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader />
      </div>
    );
  }

  const tabs = [
    { id: 'delivery', label: 'Delivery Charges', icon: Truck },
    { id: 'exchange', label: 'Exchange Policy & Charges', icon: RotateCcw },
    { id: 'details', label: 'Description & Details Defaults', icon: FileText },
    { id: 'shiprocket', label: 'Shiprocket', icon: Box, live: formData.shiprocketEnabled },
    { id: 'logixwave', label: 'LogixWave OS', icon: Zap, iconClass: 'text-amber-500', badge: 'Own Platform' },
    { id: 'contact', label: 'Contact & Support Info', icon: Phone },
    { id: 'auth', label: 'Customer Login', icon: Smartphone, live: formData.phoneLoginEnabled },
    { id: 'preview', label: 'Storefront Live Preview', icon: Eye },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Truck className="h-6 w-6 text-indigo-600" /> Delivery, Exchange & Details Settings
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure delivery charges, exchange policies, and default product description & details shown across your storefront.
          </p>
        </div>

        <button
          onClick={handleSubmit}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition disabled:opacity-50 cursor-pointer"
        >
          {saving ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" /> Saving Changes...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" /> Save All Settings
            </>
          )}
        </button>
      </div>

      {/* Success Notification Alert */}
      {saveSuccess && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 animate-in fade-in duration-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span className="font-medium">
            Settings successfully saved and published! Storefront delivery calculations, exchange policy, and product details are now live.
          </span>
        </div>
      )}

      {/* Error Notification Alert */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 animate-in fade-in duration-200">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Navigation Tabs — one line, scroll if the window is narrow */}
      <div className="flex flex-nowrap items-end gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map(({ id, label, icon: Icon, iconClass, badge, live }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 pb-3 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                selected
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${iconClass || ''}`} />
              <span>{label}</span>
              {badge && (
                <span className="shrink-0 whitespace-nowrap rounded-full bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-indigo-700">
                  {badge}
                </span>
              )}
              {live && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" title="Active" />}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DELIVERY CHARGES */}
      {activeTab === 'delivery' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-6">
            {/* Quick Presets */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 uppercase tracking-wider mb-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" /> One-Click Presets
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDeliveryPreset('free_all')}
                  className="rounded-lg border border-slate-200 p-3 text-left hover:border-indigo-500 hover:bg-indigo-50/30 transition cursor-pointer"
                >
                  <p className="text-xs font-bold text-slate-900">Free Everywhere</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">₹0 delivery on all orders</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeliveryPreset('standard')}
                  className="rounded-lg border border-slate-200 p-3 text-left hover:border-indigo-500 hover:bg-indigo-50/30 transition cursor-pointer"
                >
                  <p className="text-xs font-bold text-slate-900">Standard Tier</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">₹49 fee, Free above ₹499</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeliveryPreset('premium')}
                  className="rounded-lg border border-slate-200 p-3 text-left hover:border-indigo-500 hover:bg-indigo-50/30 transition cursor-pointer"
                >
                  <p className="text-xs font-bold text-slate-900">Express Tier</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">₹99 fee, Free above ₹999</p>
                </button>
              </div>
            </div>

            {/* Main Delivery Controls Form */}
            <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                Delivery Fee & Free Shipping Rules
              </h2>

              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs font-bold text-slate-900">Enable Delivery Charges</p>
                  <p className="text-[11px] text-slate-500">When disabled, all orders get free shipping across the store.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isDeliveryFeeActive}
                    onChange={(e) => handleChange('isDeliveryFeeActive', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Standard Delivery Fee (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                    <input
                      type="number"
                      min="0"
                      value={formData.deliveryCharge}
                      onChange={(e) => handleChange('deliveryCharge', e.target.value)}
                      disabled={!formData.isDeliveryFeeActive}
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <p className="text-[10.5px] text-slate-500 mt-1">Default fee charged on eligible orders.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Free Delivery Threshold (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                    <input
                      type="number"
                      min="0"
                      value={formData.freeDeliveryThreshold}
                      onChange={(e) => handleChange('freeDeliveryThreshold', e.target.value)}
                      disabled={!formData.isFreeDeliveryEnabled || !formData.isDeliveryFeeActive}
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <p className="text-[10.5px] text-slate-500 mt-1">Orders at or above this subtotal ship free.</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estimated Delivery Timeline
                </label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={formData.estimatedDeliveryDays}
                    onChange={(e) => handleChange('estimatedDeliveryDays', e.target.value)}
                    placeholder="e.g. 2-4 business days"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                  />
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1">Shown on product details and checkout.</p>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Platform Fee</h2>
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Charge a platform fee</p>
                    <p className="text-[11px] text-slate-500">Added on every order, after discounts and before the payable total.</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.platformFeeEnabled}
                      onChange={(e) => handleChange('platformFeeEnabled', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Label on checkout</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={formData.platformFeeLabel}
                      onChange={(e) => handleChange('platformFeeLabel', e.target.value)}
                      disabled={!formData.platformFeeEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Fee type</label>
                    <select
                      value={formData.platformFeeType}
                      onChange={(e) => handleChange('platformFeeType', e.target.value)}
                      disabled={!formData.platformFeeEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      <option value="flat">Flat amount (₹)</option>
                      <option value="percent">Percent of order</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {formData.platformFeeType === 'percent' ? 'Percent' : 'Amount (₹)'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={formData.platformFeeType === 'percent' ? 100 : undefined}
                      step={formData.platformFeeType === 'percent' ? '0.1' : '1'}
                      value={formData.platformFeeValue}
                      onChange={(e) => handleChange('platformFeeValue', e.target.value)}
                      disabled={!formData.platformFeeEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    <p className="text-[10.5px] text-slate-500 mt-1">
                      {formData.platformFeeType === 'percent'
                        ? 'Taken from the item total after coupon discount.'
                        : 'Same rupee amount on every order.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">GST</h2>
                <p className="text-[11px] text-slate-500">
                  Readymade garments follow the Indian slab. Up to the price per piece, and above it, you set CGST, SGST, and IGST. Same-state orders use CGST and SGST. Other states use IGST. Exempt products are not taxed.
                </p>
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Charge GST</p>
                    <p className="text-[11px] text-slate-500">Turn this off and no GST is added anywhere.</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.gstEnabled}
                      onChange={(e) => handleChange('gstEnabled', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                    <input
                      type="text"
                      value={formData.gstin}
                      onChange={(e) => handleChange('gstin', e.target.value.toUpperCase())}
                      disabled={!formData.gstEnabled}
                      placeholder="07AAAAA0000A1Z5"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Legal name</label>
                    <input
                      type="text"
                      value={formData.gstLegalName}
                      onChange={(e) => handleChange('gstLegalName', e.target.value)}
                      disabled={!formData.gstEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Store state</label>
                    <select
                      value={formData.gstStoreState}
                      onChange={(e) => handleChange('gstStoreState', e.target.value)}
                      disabled={!formData.gstEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    >
                      {GST_STATES.map((state) => (
                        <option key={state} value={state}>{state}</option>
                      ))}
                    </select>
                    <p className="text-[10.5px] text-slate-500 mt-1">Same state as the customer means CGST + SGST. Any other state means IGST. Pick the state your GSTIN is registered in (the default is Delhi).</p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Prices</label>
                    <select
                      value={formData.gstPriceMode}
                      onChange={(e) => handleChange('gstPriceMode', e.target.value)}
                      disabled={!formData.gstEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    >
                      <option value="exclusive">Add GST on top</option>
                      <option value="inclusive">Prices already include GST</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Slab up to (₹ per piece)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.gstSlabThreshold}
                      onChange={(e) => handleChange('gstSlabThreshold', e.target.value)}
                      disabled={!formData.gstEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Slab is judged on</label>
                    <select
                      value={formData.gstSlabBasis}
                      onChange={(e) => handleChange('gstSlabBasis', e.target.value)}
                      disabled={!formData.gstEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    >
                      <option value="net">Value per piece before coupon discount, without GST (GST rule)</option>
                      <option value="listed">Listed price per piece</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">Up to the slab, per piece</p>
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          ['gstCgstUpto', 'CGST %'],
                          ['gstSgstUpto', 'SGST %'],
                          ['gstIgstUpto', 'IGST %'],
                        ].map(([field, label]) => (
                          <div key={field}>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={formData[field]}
                              onChange={(e) => handleChange(field, e.target.value)}
                              disabled={!formData.gstEnabled}
                              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-2">Above the slab, per piece</p>
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          ['gstCgstAbove', 'CGST %'],
                          ['gstSgstAbove', 'SGST %'],
                          ['gstIgstAbove', 'IGST %'],
                        ].map(([field, label]) => (
                          <div key={field}>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={formData[field]}
                              onChange={(e) => handleChange(field, e.target.value)}
                              disabled={!formData.gstEnabled}
                              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                    <p className="text-[10.5px] text-slate-500">
                      CGST and SGST apply when the customer is in the store state. IGST applies for every other state. Change these if the GST council changes the rates.
                    </p>
                  </div>
                </div>
                <label className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.gstOnDelivery}
                    onChange={(e) => handleChange('gstOnDelivery', e.target.checked)}
                    disabled={!formData.gstEnabled}
                    className="mt-0.5"
                  />
                  <span>GST on delivery charges. Off means shipping is not taxed.</span>
                </label>
                {formData.gstOnDelivery && (
                  <div className="ml-6 grid grid-cols-2 gap-3">
                    <select
                      value={formData.gstDeliveryRateMode}
                      onChange={(e) => handleChange('gstDeliveryRateMode', e.target.value)}
                      disabled={!formData.gstEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    >
                      <option value="goods">At the goods' GST rate</option>
                      <option value="fixed">At a fixed rate</option>
                    </select>
                    {formData.gstDeliveryRateMode === 'fixed' && (
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={formData.gstDeliveryRate}
                        onChange={(e) => handleChange('gstDeliveryRate', e.target.value)}
                        disabled={!formData.gstEnabled}
                        placeholder="GST %"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                      />
                    )}
                  </div>
                )}
                <label className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.gstOnPlatformFee}
                    onChange={(e) => handleChange('gstOnPlatformFee', e.target.checked)}
                    disabled={!formData.gstEnabled}
                    className="mt-0.5"
                  />
                  <span>GST on the platform fee. Off means that fee is not taxed.</span>
                </label>
                {formData.gstOnPlatformFee && (
                  <div className="ml-6 grid grid-cols-2 gap-3">
                    <select
                      value={formData.gstPlatformFeeRateMode}
                      onChange={(e) => handleChange('gstPlatformFeeRateMode', e.target.value)}
                      disabled={!formData.gstEnabled}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                    >
                      <option value="goods">At the goods' GST rate</option>
                      <option value="fixed">At a fixed rate (e.g. 18% for a service fee)</option>
                    </select>
                    {formData.gstPlatformFeeRateMode === 'fixed' && (
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={formData.gstPlatformFeeRate}
                        onChange={(e) => handleChange('gstPlatformFeeRate', e.target.value)}
                        disabled={!formData.gstEnabled}
                        placeholder="GST %"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                      />
                    )}
                  </div>
                )}
                {formData.gstPriceMode === 'inclusive' && (
                  <label className="flex items-start gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={formData.gstChargesInclusive}
                      onChange={(e) => handleChange('gstChargesInclusive', e.target.checked)}
                      disabled={!formData.gstEnabled}
                      className="mt-0.5"
                    />
                    <span>Delivery and platform fee amounts already include GST, like product prices. Off means GST is added on top of them.</span>
                  </label>
                )}
                <div className="pt-3 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Creator commission is paid on</label>
                  <select
                    value={formData.creatorCommissionBase}
                    onChange={(e) => handleChange('creatorCommissionBase', e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden disabled:bg-slate-100"
                  >
                    <option value="excl_gst">Goods value after coupon, without GST</option>
                    <option value="incl_gst">Goods value after coupon, including GST</option>
                  </select>
                  <p className="text-[10.5px] text-slate-500 mt-1">Delivery and platform fees never earn commission. Applies to new orders.</p>
                </div>
              </div>
            </form>
          </div>

          {/* Checkout Preview Sidebar */}
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
              <h3 className="text-xs font-bold text-indigo-900 flex items-center gap-1.5 uppercase tracking-wider mb-2">
                <ShoppingBag className="h-4 w-4 text-indigo-600" /> Live Checkout Simulator
              </h3>
              <p className="text-[11px] text-slate-600 mb-3">
                Test how the configured shipping fees apply based on customer cart value.
              </p>

              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Simulated Cart Subtotal (₹)
              </label>
              <input
                type="range"
                min="0"
                max="2000"
                step="50"
                value={previewSubtotal}
                onChange={(e) => setPreviewSubtotal(Number(e.target.value))}
                className="w-full accent-indigo-600 mb-2 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-bold text-slate-700 mb-3">
                <span>₹0</span>
                <span className="text-indigo-600 font-extrabold text-sm">₹{previewSubtotal}</span>
                <span>₹2,000+</span>
              </div>

              <div className="p-3 rounded-lg bg-white border border-indigo-100 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-semibold text-slate-800">₹{previewSubtotal}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee:</span>
                  <span className={`font-bold ${isFreeInPreview ? 'text-emerald-600' : 'text-slate-800'}`}>
                    {isFreeInPreview ? 'FREE' : `₹${calculatedFeeInPreview}`}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{formData.platformFeeLabel || 'Platform fee'}:</span>
                  <span className="font-bold text-slate-800">₹{previewPlatformFee}</span>
                </div>
                {previewGst.tax > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{previewGst.taxAdded > 0 ? 'GST added:' : 'GST (included):'}</span>
                    <span className="font-bold text-slate-800">₹{previewGst.taxAdded > 0 ? previewGst.taxAdded : previewGst.tax}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 flex justify-between font-bold text-slate-900">
                  <span>Total Payable:</span>
                  <span className="text-indigo-600 font-extrabold">₹{previewTotal}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXCHANGE POLICY & CHARGES */}
      {activeTab === 'exchange' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-6">
            <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-indigo-600" /> Exchange & Return Rules
              </h2>

              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs font-bold text-slate-900">Enable Exchange Policy Tab</p>
                  <p className="text-[11px] text-slate-500">Show the Exchange Policy tab on the product details page.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.exchangePolicyEnabled}
                    onChange={(e) => handleChange('exchangePolicyEnabled', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Exchange Window (Days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={formData.exchangeDays}
                    onChange={(e) => handleChange('exchangeDays', e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                  />
                  <p className="text-[10.5px] text-slate-500 mt-1">e.g. 7 days or 14 days after delivery.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Exchange / Reverse Pickup Fee (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                    <input
                      type="number"
                      min="0"
                      value={formData.exchangeCharge}
                      onChange={(e) => handleChange('exchangeCharge', e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                    />
                  </div>
                  <p className="text-[10.5px] text-slate-500 mt-1">Set ₹0 for completely free exchanges.</p>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs font-bold text-slate-900">Free Exchange on Size & Fit Issues</p>
                  <p className="text-[11px] text-slate-500">Waive exchange fee if customer requests size change or defect.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isExchangeFree}
                    onChange={(e) => handleChange('isExchangeFree', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Exchange Policy Details (Displayed under Exchange Policy Tab)
                </label>
                <textarea
                  rows="3"
                  value={formData.exchangePolicyText}
                  onChange={(e) => handleChange('exchangePolicyText', e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Return & Refund Policy Details
                </label>
                <textarea
                  rows="3"
                  value={formData.returnPolicyText}
                  onChange={(e) => handleChange('returnPolicyText', e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden leading-relaxed"
                />
              </div>
            </form>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider mb-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Policy Summary
              </h3>
              <ul className="space-y-2 text-xs text-slate-600">
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>{formData.exchangeDays} Days Window:</strong> Customers can initiate exchange within {formData.exchangeDays} days.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Fee:</strong> {formData.exchangeCharge > 0 ? `₹${formData.exchangeCharge} reverse pickup charge` : '100% Free doorstep exchange'}.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Doorstep Pickup:</strong> Couriers pick up returned item during exchange delivery.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DESCRIPTION & DETAILS DEFAULTS */}
      {activeTab === 'details' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-6">
            <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-600" /> Default Product Details Specifications
              </h2>
              <p className="text-xs text-slate-500">
                These defaults are displayed under the <strong>Details</strong> and <strong>Description</strong> tabs on the product page when custom product values are not specified.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fabric / Material
                  </label>
                  <input
                    type="text"
                    value={formData.defaultFabric}
                    onChange={(e) => handleChange('defaultFabric', e.target.value)}
                    placeholder="e.g. 100% Super Combed Terry Cotton"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fabric Weight / GSM
                  </label>
                  <input
                    type="text"
                    value={formData.defaultGsm}
                    onChange={(e) => handleChange('defaultGsm', e.target.value)}
                    placeholder="e.g. 380 GSM Heavyweight Fabric"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fit & Silhouette
                  </label>
                  <input
                    type="text"
                    value={formData.defaultFit}
                    onChange={(e) => handleChange('defaultFit', e.target.value)}
                    placeholder="e.g. Oversized Streetwear Fit, Dropped Shoulder"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Country of Origin
                  </label>
                  <input
                    type="text"
                    value={formData.defaultCountryOfOrigin}
                    onChange={(e) => handleChange('defaultCountryOfOrigin', e.target.value)}
                    placeholder="e.g. India"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Wash & Garment Care Instructions
                </label>
                <textarea
                  rows="2"
                  value={formData.defaultCare}
                  onChange={(e) => handleChange('defaultCare', e.target.value)}
                  placeholder="e.g. Machine wash cold inside out with similar colors..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  What's on Print / Graphic Features
                </label>
                <textarea
                  rows="2"
                  value={formData.defaultWhatsOnPrint}
                  onChange={(e) => handleChange('defaultWhatsOnPrint', e.target.value)}
                  placeholder="e.g. High-density puff and screen print with reinforced stitching."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Styling Tip (Shown under Description Tab)
                </label>
                <textarea
                  rows="2"
                  value={formData.defaultStylingTip}
                  onChange={(e) => handleChange('defaultStylingTip', e.target.value)}
                  placeholder="e.g. Complete the look with our Black Rugged Jeans..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-indigo-600 focus:outline-hidden"
                />
              </div>
            </form>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Tip: Product Overrides
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                When you create or edit individual products in the Catalog, you can provide custom descriptions. If left empty, these global defaults will automatically appear for that product.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STOREFRONT LIVE PREVIEW (Exact match to User Screenshot) */}
      {activeTab === 'preview' && (
        <div className="max-w-2xl mx-auto rounded-2xl border border-neutral-300 bg-white p-6 shadow-md font-sans">
          <div className="border-b border-neutral-200 pb-2 mb-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
              Storefront Customer View Preview
            </span>
            <h3 className="text-base font-bold text-neutral-900 mt-1">Concrete Dreams Black Zipper Hoodie</h3>
            <p className="text-xs text-neutral-500">₹ 2,199.00 <span className="line-through text-neutral-400">₹ 2,999.00</span> <span className="text-rose-600 font-bold">SAVE 26%</span></p>
          </div>

          {/* 3 Tabs Header (Exact match to user screenshot) */}
          <div className="flex border-b border-neutral-200 justify-around text-xs font-medium text-neutral-500">
            <button
              type="button"
              onClick={() => setPreviewTab('description')}
              className={`pb-2.5 px-4 transition cursor-pointer relative ${previewTab === 'description' ? 'text-black font-bold' : 'hover:text-black'
                }`}
            >
              Description
              {previewTab === 'description' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-black" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setPreviewTab('details')}
              className={`pb-2.5 px-4 transition cursor-pointer relative ${previewTab === 'details' ? 'text-black font-bold' : 'hover:text-black'
                }`}
            >
              Details
              {previewTab === 'details' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-black" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setPreviewTab('exchange')}
              className={`pb-2.5 px-4 transition cursor-pointer relative ${previewTab === 'exchange' ? 'text-black font-bold' : 'hover:text-black'
                }`}
            >
              Exchange Policy
              {previewTab === 'exchange' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-black" />
              )}
            </button>
          </div>

          {/* Tab Content Display */}
          <div className="pt-4 text-xs text-neutral-700 leading-relaxed min-h-[160px]">
            {previewTab === 'description' && (
              <div className="space-y-3">
                <p>
                  The Concrete Dreams Zip Hoodie is a statement piece rooted in street culture and ambition. Crafted in deep black with bold hot-pink sleeve graphics, this hoodie represents resilience, grind, and the dreams that rise from the concrete.
                </p>
                <div>
                  <p className="font-bold text-neutral-900">Whats on Print:</p>
                  <p>{formData.defaultWhatsOnPrint}</p>
                </div>
                <div>
                  <p className="font-bold text-neutral-900">Styling Tip:</p>
                  <p>{formData.defaultStylingTip}</p>
                </div>
              </div>
            )}

            {previewTab === 'details' && (
              <div className="space-y-2">
                <div className="flex justify-between py-1 border-b border-neutral-100">
                  <span className="font-semibold text-neutral-500">Fabric</span>
                  <span className="font-medium text-neutral-900">{formData.defaultFabric}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-100">
                  <span className="font-semibold text-neutral-500">Fabric Weight</span>
                  <span className="font-medium text-neutral-900">{formData.defaultGsm}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-100">
                  <span className="font-semibold text-neutral-500">Fit</span>
                  <span className="font-medium text-neutral-900">{formData.defaultFit}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-100">
                  <span className="font-semibold text-neutral-500">Country of Origin</span>
                  <span className="font-medium text-neutral-900">{formData.defaultCountryOfOrigin}</span>
                </div>
                <div className="py-1">
                  <span className="font-semibold text-neutral-500 block mb-0.5">Care Instructions</span>
                  <span className="text-neutral-700 text-[11px]">{formData.defaultCare}</span>
                </div>
              </div>
            )}

            {previewTab === 'exchange' && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                  <span className="font-bold text-neutral-900 flex items-center gap-2">
                    <RotateCcw className="h-4 w-4 text-indigo-600" /> {formData.exchangeDays} Days Doorstep Exchange & Return
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                    {formData.exchangeCharge > 0 ? `₹${formData.exchangeCharge} Fee` : 'FREE EXCHANGE'}
                  </span>
                </div>
                <div>
                  <p className="font-bold text-neutral-900">Delivery & Shipping Charges:</p>
                  <p className="text-[11px] text-neutral-600 mt-0.5">
                    Standard delivery is ₹{formData.deliveryCharge}.00 {formData.isFreeDeliveryEnabled && `(FREE on orders above ₹${formData.freeDeliveryThreshold}.00)`}. Estimated arrival in {formData.estimatedDeliveryDays}.
                  </p>
                </div>
                <div>
                  <p className="font-bold text-neutral-900">Exchange Guidelines:</p>
                  <p className="text-[11px] text-neutral-600 mt-0.5">{formData.exchangePolicyText}</p>
                </div>
                <div>
                  <p className="font-bold text-neutral-900">Refunds:</p>
                  <p className="text-[11px] text-neutral-600 mt-0.5">{formData.returnPolicyText}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SHIPROCKET LOGISTICS */}
      {activeTab === 'shiprocket' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Master Enable Banner */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold shadow-xs">
                <Box className="h-6 w-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-bold text-slate-900">Shiprocket Automated Logistics</h3>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase ${formData.shiprocketEnabled
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    {formData.shiprocketEnabled ? 'Enabled & Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Connect your Shiprocket account to enable live courier rates, 1-click AWB generation, doorstep courier pickups, shipping label printing, and real-time tracking checkpoints.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.shiprocketEnabled}
                  onChange={(e) => handleChange('shiprocketEnabled', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Card 1: API Credentials */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                  <Key className="h-4 w-4 text-indigo-600" /> Account Credentials
                </h4>
                <a
                  href="https://app.shiprocket.in"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                >
                  <span>Shiprocket Portal</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* Informational Guidance Alert */}
              <div className="rounded-lg bg-indigo-50/70 border border-indigo-100 p-3 text-xs text-indigo-900 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5 text-indigo-800">
                  <Info className="h-4 w-4 shrink-0 text-indigo-600" /> Shiprocket API Credentials Setup:
                </p>
                <p className="text-[11px] leading-relaxed text-indigo-700">
                  If you see <strong className="font-bold text-rose-700">"Invalid email and password combination"</strong>: In Shiprocket, external API authentication requires an <strong>API User</strong>.
                </p>
                <ol className="list-decimal list-inside text-[11px] space-y-0.5 text-indigo-800 pl-1">
                  <li>Log in to <a href="https://app.shiprocket.in" target="_blank" rel="noreferrer" className="underline font-semibold">app.shiprocket.in</a></li>
                  <li>Go to <strong>Settings &gt; API &gt; Configure</strong></li>
                  <li>Click <strong>Create API User</strong> and set dedicated API credentials</li>
                  <li>Enter those credentials below, or paste your <strong>API Bearer Token</strong> directly</li>
                </ol>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Option A: Shiprocket API User Email
                </label>
                <input
                  type="email"
                  value={formData.shiprocketEmail}
                  onChange={(e) => handleChange('shiprocketEmail', e.target.value)}
                  placeholder="e.g. logistics@ama-yaar.com"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Option A: Shiprocket API User Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={formData.shiprocketPassword}
                    onChange={(e) => handleChange('shiprocketPassword', e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Option B: Direct API Token */}
              <div className="pt-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Option B: Shiprocket API Token <span className="text-slate-400 font-normal">(Direct Bearer Token)</span>
                </label>
                <input
                  type="password"
                  value={formData.shiprocketToken}
                  onChange={(e) => handleChange('shiprocketToken', e.target.value)}
                  placeholder="Paste Bearer JWT token from Shiprocket if available"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  If you have a pre-generated token from Shiprocket API, paste it here to authenticate directly.
                </p>
              </div>

              {/* Test Connection Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testingConnection || (!formData.shiprocketToken && (!formData.shiprocketEmail || !formData.shiprocketPassword))}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 transition disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  {testingConnection ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Verifying Credentials...
                    </>
                  ) : (
                    <>
                      <Zap className="h-3.5 w-3.5 text-amber-400" /> Test Shiprocket Connection
                    </>
                  )}
                </button>
              </div>

              {/* Test Result Display */}
              {testResult && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 animate-in fade-in ${testResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-bold">{testResult.message}</p>
                    {testResult.userData && (
                      <p className="text-[11px] opacity-80">
                        Company ID: {testResult.userData.companyId || 'N/A'} • User: {testResult.userData.email}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Card 2: Pickup & Origin Details */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                  <MapPin className="h-4 w-4 text-indigo-600" /> Warehouse & Pickup Hub
                </h4>
                <button
                  type="button"
                  onClick={fetchPickupLocations}
                  disabled={loadingLocations}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingLocations ? 'animate-spin' : ''}`} />
                  <span>Refresh Locations</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Pickup Location Nickname
                </label>
                {pickupLocations.length > 0 ? (
                  <select
                    value={formData.shiprocketPickupLocation}
                    onChange={(e) => handleChange('shiprocketPickupLocation', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden bg-white"
                  >
                    {pickupLocations.map((loc) => (
                      <option key={loc.id || loc.pickupLocation} value={loc.pickupLocation}>
                        {loc.pickupLocation} ({loc.city}, {loc.pincode})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={formData.shiprocketPickupLocation}
                    onChange={(e) => handleChange('shiprocketPickupLocation', e.target.value)}
                    placeholder="Primary"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                )}
                <p className="text-[10px] text-slate-400 mt-1">
                  Must match the exact pickup location name registered in your Shiprocket Company settings.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Warehouse Sender PIN Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={formData.shiprocketSenderPincode}
                  onChange={(e) => handleChange('shiprocketSenderPincode', e.target.value)}
                  placeholder="110001"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Origin pincode used to calculate live courier serviceability and freight estimates for buyers.
                </p>
              </div>

              {/* Automation Rules */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Auto-Push Placed Orders</span>
                    <span className="text-[10px] text-slate-500">
                      Automatically transmit new orders to Shiprocket upon customer order placement.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.shiprocketAutoCreateOrder}
                    onChange={(e) => handleChange('shiprocketAutoCreateOrder', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Auto-Assign Courier & AWB</span>
                    <span className="text-[10px] text-slate-500">
                      Instantly select the fastest courier partner and generate tracking AWB immediately.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.shiprocketAutoGenerateAwb}
                    onChange={(e) => handleChange('shiprocketAutoGenerateAwb', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </label>
              </div>
            </div>

            {/* Card 3: Standard Package Dimensions & Weight */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                  <Box className="h-4 w-4 text-indigo-600" /> Default Package Specifications
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Standard parcel dimensions used for deadweight & volumetric freight calculation.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.05"
                    value={formData.defaultPackageWeight}
                    onChange={(e) => handleChange('defaultPackageWeight', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Length (cm)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.defaultPackageLength}
                    onChange={(e) => handleChange('defaultPackageLength', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Breadth (cm)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.defaultPackageBreadth}
                    onChange={(e) => handleChange('defaultPackageBreadth', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.defaultPackageHeight}
                    onChange={(e) => handleChange('defaultPackageHeight', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>
            </div>

            {/* Card 4: Webhook Integration for Live Status Updates */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="pb-3 border-b border-slate-100">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                  <Link2 className="h-4 w-4 text-indigo-600" /> Webhook Synchronization URL
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Shiprocket will post live checkpoint events (in transit, out for delivery, delivered, RTO) to this endpoint.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Webhook Callback URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${getBackendOrigin()}/api/v1/shiprocket/webhook`}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 font-mono select-all focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={copyWebhookUrl}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition cursor-pointer"
                  >
                    {webhookCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{webhookCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-[11px] text-slate-600 space-y-1">
                <p className="font-bold text-slate-800">How to register this in Shiprocket:</p>
                <ol className="list-decimal pl-4 space-y-0.5 text-slate-500">
                  <li>Go to <strong>Settings &gt; Webhooks</strong> in your Shiprocket panel.</li>
                  <li>Click <strong>Add Webhook</strong> and paste the URL above.</li>
                  <li>Select events: <em>Tracking Status</em>, <em>Order Status</em>, and <em>Return Status</em>.</li>
                  <li>Click <strong>Save Webhook</strong>. Your storefront orders will automatically stay in sync!</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: LOGIXWAVE OS (OWN AGGREGATOR) */}
      {activeTab === 'logixwave' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Hero Banner */}
          <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 p-6 text-white shadow-xl relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center font-black text-white text-base">
                    ▲
                  </span>
                  <h3 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                    LOGIXWAVE OS
                    <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded uppercase">
                      Self-Hosted Aggregator
                    </span>
                  </h3>
                </div>
                <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                  Your independent, standalone B2B logistics platform. Compare multi-courier shipping rates (Delhivery, Blue Dart, DTDC, Shadowfax), auto-assign AWBs, print 4×6 inch thermal labels, and generate signed handover manifests without third-party commissions.
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-300 text-[11px] font-semibold border border-emerald-500/30">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    API Active: http://localhost:5050
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-300 text-[11px] font-semibold border border-indigo-500/30">
                    <span className="h-2 w-2 rounded-full bg-indigo-400"></span>
                    Portal: http://localhost:5180
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 text-[11px] font-mono border border-slate-700">
                    Storage: D:\logistics-platform
                  </span>
                </div>
              </div>

              <div className="shrink-0 flex flex-col gap-2.5">
                <a
                  href="http://localhost:5180"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg transition transform hover:-translate-y-0.5"
                >
                  <span>Launch LogixWave OS</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
                <a
                  href="http://localhost:5180/track-shipment"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition"
                >
                  <span>Universal Package Tracker</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Quick Metrics & Capabilities */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-indigo-600">
                <Box className="h-5 w-5" />
                <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">Multi-Courier</span>
              </div>
              <h4 className="text-sm font-bold text-slate-900">Comparative Rate Engine</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Automatically calculates volumetric weight (L×B×H/5000), maps source/destination pincodes across Zones A–E, and recommends cheapest or fastest carrier.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-indigo-600">
                <FileText className="h-5 w-5" />
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded">Ready to Ship</span>
              </div>
              <h4 className="text-sm font-bold text-slate-900">Labels & Handover Sheets</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Generates crisp 4×6 inch thermal shipping labels with Code-128 barcodes and printable A4 batch handover manifests with manager & courier signature blocks.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-indigo-600">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 px-2 py-0.5 rounded">Wallet & KYC</span>
              </div>
              <h4 className="text-sm font-bold text-slate-900">Prepaid Wallet & COD Ledger</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Automated freight deductions upon AWB generation, real-time balance checks, GSTIN/PAN KYC validation, and COD remittance tracking.
              </p>
            </div>
          </div>

          {/* Integration Credentials Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Key className="h-4 w-4 text-indigo-600" /> Default Merchant Demo Access
                </h4>
                <p className="text-xs text-slate-500">
                  Pre-configured demo merchant account for logging in to LogixWave OS
                </p>
              </div>
              <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded font-semibold">
                Pre-funded: ₹2,500
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Merchant Email</span>
                <p className="font-mono text-xs font-bold text-slate-900 select-all">demo@logixwave.com</p>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Merchant Password</span>
                <p className="font-mono text-xs font-bold text-slate-900 select-all">Password@123</p>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Primary Pickup Warehouse</span>
                <p className="font-mono text-xs font-bold text-slate-900 select-all">Primary (226010, Lucknow)</p>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">REST API Base Endpoint</span>
                <p className="font-mono text-xs font-bold text-slate-900 select-all">http://localhost:5050/api/v1</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: CONTACT & SUPPORT INFO */}
      {activeTab === 'contact' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Phone className="h-4 w-4 text-indigo-600" /> Storefront Contact &amp; Support Cards
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Update the Helpline, Email Support, Headquarters &amp; Lab address, and Operational Hours shown on the Contact Us page.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-400" /> Helpline &amp; WhatsApp Numbers
              </label>
              <input
                type="text"
                value={formData.contactPhone}
                onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                placeholder="+91 98765 43210 / +91 88000 11223"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Helpline Availability Note</label>
              <input
                type="text"
                value={formData.contactPhoneHours}
                onChange={(e) => setFormData({ ...formData, contactPhoneHours: e.target.value })}
                placeholder="Available Mon – Sat, 10:00 AM to 7:00 PM IST"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" /> Email Support Address
              </label>
              <input
                type="email"
                value={formData.contactEmail}
                onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
                placeholder="support@amayaan.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Email Response Note</label>
              <input
                type="text"
                value={formData.contactEmailNote}
                onChange={(e) => setFormData({ ...formData, contactEmailNote: e.target.value })}
                placeholder="We respond to all customer emails within 24 hours."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" /> Headquarters &amp; Lab Address
              </label>
              <textarea
                rows={2}
                value={formData.contactAddress}
                onChange={(e) => setFormData({ ...formData, contactAddress: e.target.value })}
                placeholder="AMA YAAR Apparel HQ, Plot 42, Fashion Hub Complex, Okhla Phase III, New Delhi, India 110020"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" /> Operational Hours
              </label>
              <input
                type="text"
                value={formData.contactHours}
                onChange={(e) => setFormData({ ...formData, contactHours: e.target.value })}
                placeholder="Monday – Saturday: 10:00 AM – 7:00 PM IST"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Closed / Maintenance Note</label>
              <input
                type="text"
                value={formData.contactHoursNote}
                onChange={(e) => setFormData({ ...formData, contactHoursNote: e.target.value })}
                placeholder="Sunday: Closed for drop processing & maintenance"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Contact Info'}
            </button>
          </div>
        </div>
      )}

      {/* TAB: CUSTOMER LOGIN */}
      {activeTab === 'auth' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-indigo-600" /> Storefront Customer Login Options
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Control whether shoppers can sign in or register using their mobile phone number (OTP) in the Kwik Pass modal and Login page.
            </p>
          </div>

          <div
            onClick={() => handleChange('phoneLoginEnabled', !formData.phoneLoginEnabled)}
            className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 hover:bg-slate-50 cursor-pointer transition select-none"
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-slate-900">Mobile Number Login (OTP)</h4>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      formData.phoneLoginEnabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {formData.phoneLoginEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                  {formData.phoneLoginEnabled
                    ? 'Customers see the Mobile OTP option alongside Email OTP and Google Sign-In.'
                    : 'Mobile Number login is hidden on the storefront. Customers can sign in with Email OTP, Password, or Google.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={Boolean(formData.phoneLoginEnabled)}
              onClick={(e) => {
                e.stopPropagation();
                handleChange('phoneLoginEnabled', !formData.phoneLoginEnabled);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                formData.phoneLoginEnabled ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  formData.phoneLoginEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Login Settings'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
