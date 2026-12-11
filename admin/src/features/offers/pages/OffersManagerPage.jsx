import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Zap, X, Save, RefreshCw, Eye } from 'lucide-react';
import api from '../../../lib/axios';
import toast from '../../../utils/toast';
import DataTable from '../../../components/DataTable';
import ConfirmDialog from '../../../components/ConfirmDialog';

const EMPTY_FORM = {
  title: '',
  subtitle: '',
  code: '',
  badgeText: 'Auto Applied',
  showBadge: true,
  sortOrder: 0,
  isActive: true,
  discountType: 'fixed',
  discountValue: '',
  maxDiscount: '',
  minOrderValue: '',
  paymentMode: 'all',
  autoApply: true,
};

export default function OffersManagerPage() {
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchOffers = async () => {
    try {
      setLoading(true);
      const res = await api.get('/product-offers');
      setOffers(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load product offers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOffers();
  }, []);

  const openCreate = () => {
    setEditingOffer(null);
    setForm({
      ...EMPTY_FORM,
      sortOrder: offers.length + 1,
    });
    setModalOpen(true);
  };

  const openEdit = (offer) => {
    setEditingOffer(offer);
    setForm({
      title: offer.title || '',
      subtitle: offer.subtitle || '',
      code: offer.code || '',
      badgeText: offer.badgeText || 'Auto Applied',
      showBadge: offer.showBadge !== false,
      sortOrder: offer.sortOrder ?? 0,
      isActive: offer.isActive !== false,
      discountType: offer.discountType || 'fixed',
      discountValue: offer.discountValue ?? '',
      maxDiscount: offer.maxDiscount ?? '',
      minOrderValue: offer.minOrderValue ?? '',
      paymentMode: offer.paymentMode || 'all',
      autoApply: offer.autoApply !== false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      code: form.code.trim().toUpperCase(),
      badgeText: form.badgeText.trim() || 'Auto Applied',
      showBadge: Boolean(form.showBadge),
      sortOrder: Number(form.sortOrder) || 0,
      isActive: Boolean(form.isActive),
      discountType: form.discountType || 'fixed',
      discountValue: form.discountValue === '' ? undefined : Number(form.discountValue),
      maxDiscount: form.maxDiscount === '' ? null : Number(form.maxDiscount),
      minOrderValue: form.minOrderValue === '' ? undefined : Number(form.minOrderValue),
      paymentMode: form.paymentMode || 'all',
      autoApply: Boolean(form.autoApply),
    };

    try {
      setSaving(true);
      if (editingOffer) {
        await api.put(`/product-offers/${editingOffer._id}`, payload);
        toast.success('Offer updated');
      } else {
        await api.post('/product-offers', payload);
        toast.success('Offer created');
      }
      setModalOpen(false);
      await fetchOffers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save offer');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (offer) => {
    try {
      setTogglingId(offer._id);
      await api.put(`/product-offers/${offer._id}`, { isActive: !offer.isActive });
      setOffers((prev) =>
        prev.map((item) => (item._id === offer._id ? { ...item, isActive: !offer.isActive } : item))
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to toggle offer');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      setDeleting(true);
      await api.delete(`/product-offers/${toDelete._id}`);
      toast.success('Offer deleted');
      setToDelete(null);
      await fetchOffers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete offer');
    } finally {
      setDeleting(false);
    }
  };

  const activePreviewOffers = offers.filter((o) => o.isActive);

  const columns = [
    {
      key: 'sortOrder',
      header: 'Order',
      render: (o) => (
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-100 px-1.5 text-xs font-bold text-slate-700">
          {o.sortOrder ?? 0}
        </span>
      ),
    },
    {
      key: 'title',
      header: 'Discount Title',
      render: (o) => <span className="font-bold text-slate-900">{o.title}</span>,
    },
    {
      key: 'subtitle',
      header: 'Condition & Rule',
      render: (o) => (
        <div>
          <span className="text-xs text-slate-700 font-medium block">{o.subtitle}</span>
          <span className="text-[10px] text-slate-500">
            {o.discountType === 'percentage' ? `${o.discountValue || 0}%` : `₹${o.discountValue || 0}`} off
            {' · '}
            {o.paymentMode === 'cod' ? 'COD only' : o.paymentMode === 'prepaid' ? 'Prepaid only' : 'All payments'}
            {Number(o.minOrderValue) > 0 ? ` · Min ₹${o.minOrderValue}` : ''}
            {o.autoApply === false ? ' · Display only' : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      render: (o) => (
        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
          {o.code}
        </span>
      ),
    },
    {
      key: 'badge',
      header: 'Badge',
      render: (o) =>
        o.showBadge !== false ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <Zap className="h-3 w-3 fill-emerald-600" />
            {o.badgeText || 'Auto Applied'}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Hidden</span>
        ),
    },
    {
      key: 'status',
      header: 'Active',
      render: (o) => {
        const busy = togglingId === o._id;
        return (
          <button
            type="button"
            onClick={() => handleToggleActive(o)}
            disabled={busy}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              o.isActive ? 'bg-emerald-600' : 'bg-slate-300'
            } ${busy ? 'opacity-50 cursor-wait' : ''}`}
            title={o.isActive ? 'Click to disable' : 'Click to enable'}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out ${
                o.isActive ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (o) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(o)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-indigo-600 cursor-pointer"
            title="Edit offer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setToDelete(o)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            title="Delete offer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Product Page Available Offers
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, edit, reorder, enable/disable, or delete the offer cards shown in the Available Offers strip on product pages.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-black transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Offer
        </button>
      </div>

      {/* Live Storefront Strip Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <Eye className="h-3.5 w-3.5 text-indigo-600" />
            Live Storefront Preview ({activePreviewOffers.length} active)
          </span>
        </div>

        {activePreviewOffers.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            No active offers — the Available Offers section will be hidden on product pages.
          </p>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1 text-xs">
            {activePreviewOffers.map((offer) => (
              <div
                key={offer._id}
                className="shrink-0 min-w-[165px] rounded-lg border border-neutral-200 bg-white p-2.5 text-left shadow-2xs"
              >
                <p className="font-extrabold text-neutral-900 text-xs">{offer.title}</p>
                <p className="text-[10px] text-neutral-500 mt-0.5">{offer.subtitle}</p>
                <div className="mt-2 flex items-center justify-between gap-2 text-[9px]">
                  <span className="font-mono font-bold bg-neutral-100 text-neutral-800 px-1.5 py-0.5 rounded-xs">
                    {offer.code}
                  </span>
                  {offer.showBadge !== false && (
                    <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                      <Zap className="h-2.5 w-2.5 fill-emerald-600" />
                      {offer.badgeText || 'Auto Applied'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Offers Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <DataTable
          columns={columns}
          rows={offers}
          loading={loading}
          emptyLabel="No product offers found. Click Add Offer to create one."
        />
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingOffer ? 'Edit Product Offer' : 'Create Product Offer'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Discount Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. ₹150 OFF"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Condition / Subtitle *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="e.g. Prepaid above ₹1849 or COD above ₹2000"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Discount Type
                  </label>
                  <select
                    value={form.discountType}
                    onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="fixed">Fixed (₹)</option>
                    <option value="percentage">Percentage (%)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {form.discountType === 'percentage' ? 'Discount %' : 'Discount ₹'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={form.discountType === 'percentage' ? '100' : undefined}
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                    placeholder="Auto from title"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Min. Order (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.minOrderValue}
                    onChange={(e) => setForm({ ...form, minOrderValue: e.target.value })}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className={form.discountType === 'percentage' ? 'col-span-2' : 'col-span-2 sm:col-span-3'}>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Payment Mode Condition
                  </label>
                  <select
                    value={form.paymentMode}
                    onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="all">All Payment Modes (UPI, Card &amp; COD)</option>
                    <option value="prepaid">Prepaid Only (UPI / Card / Netbanking)</option>
                    <option value="cod">Cash on Delivery (COD) Only</option>
                  </select>
                </div>

                {form.discountType === 'percentage' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Max Cap (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.maxDiscount}
                      onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                      placeholder="Optional"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Offer Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. LEVEL1FLEX"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-bold uppercase text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Badge Label
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.badgeText}
                  onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
                  placeholder="Auto Applied"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.autoApply}
                    onChange={(e) => setForm({ ...form, autoApply: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Auto-apply in cart &amp; checkout
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.showBadge}
                    onChange={(e) => setForm({ ...form, showBadge: e.target.checked })}
                    className="h-4 w-4 accent-slate-900"
                  />
                  Show badge
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Active on storefront
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-black disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {saving ? 'Saving...' : editingOffer ? 'Update Offer' : 'Create Offer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete Product Offer"
        message={`Delete "${toDelete?.title}" (${toDelete?.code})? It will be removed from product pages.`}
        confirmLabel="Delete Offer"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
