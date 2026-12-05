const Order = require('../order/order.model');
const { SALE_MATCH, NET_REVENUE } = require('../order/revenue');
const User = require('../user/user.model');
const Product = require('../product/product.model');
const ReturnRequest = require('../returnRequest/returnRequest.model');
const Category = require('../category/category.model');
const Coupon = require('../coupon/coupon.model');
const Banner = require('../banner/banner.model');
const settingService = require('../setting/setting.service');

async function getDashboardStats() {
  const lowStockThreshold = await settingService.getLowStockThreshold();
  const [
    totalUsers,
    totalProducts,
    totalCategories,
    totalCoupons,
    totalBanners,
    totalOrders,
    revenueAgg,
    statusCounts,
    pendingReturns,
    recentOrders,
    topProducts,
    lowStockProducts,
    paymentMethodAgg,
  ] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    Product.countDocuments(),
    Category.countDocuments(),
    Coupon.countDocuments(),
    Banner.countDocuments(),
    Order.countDocuments(),
    Order.aggregate([
      { $match: SALE_MATCH },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: NET_REVENUE },
          totalGst: { $sum: { $ifNull: ['$tax', 0] } },
          saleOrders: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    ReturnRequest.countDocuments({ status: 'requested' }),
    Order.find()
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .limit(6),
    Product.find({ isActive: true })
      .sort({ rating: -1, numReviews: -1 })
      .limit(5)
      .select('name slug price images rating numReviews stock'),
    Product.find({ stock: { $lte: lowStockThreshold } })
      .sort({ stock: 1, name: 1 })
      .limit(8)
      .select('name stock price'),
    Order.aggregate([
      {
        $group: {
          _id: '$paymentInfo.method',
          count: { $sum: 1 },
          amount: { $sum: '$total' },
        },
      },
    ]),
  ]);

  const totalRevenue = Math.round(revenueAgg[0]?.totalRevenue || 0);
  const totalGst = Math.round(revenueAgg[0]?.totalGst || 0);
  const saleOrders = revenueAgg[0]?.saleOrders || 0;

  // Build status map
  const orderStatusMap = {
    pending: 0,
    confirmed: 0,
    processing: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
    returned: 0,
  };
  statusCounts.forEach((s) => {
    orderStatusMap[s._id] = s.count;
  });

  // Recent 7 days sales data for chart
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const dailySales = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: sevenDaysAgo },
        status: { $nin: ['cancelled'] },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        revenue: { $sum: '$total' },
        orders: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  // Fill in missing days
  const chartData = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
    const found = dailySales.find((s) => s._id === dateStr);
    chartData.push({
      date: dateStr,
      day: dayLabel,
      revenue: found?.revenue || 0,
      orders: found?.orders || 0,
    });
  }

  return {
    kpis: {
      totalRevenue,
      totalGst,
      revenueExGst: Math.max(0, totalRevenue - totalGst),
      totalOrders,
      totalProducts,
      totalCategories,
      totalCoupons,
      totalBanners,
      totalUsers,
      pendingReturns,
      activeOrders: (orderStatusMap.placed || 0) + (orderStatusMap.confirmed || 0) + (orderStatusMap.processing || 0) + (orderStatusMap.shipped || 0),
      avgOrderValue: saleOrders > 0 ? Math.round(totalRevenue / saleOrders) : 0,
    },
    orderStatusMap,
    chartData,
    recentOrders,
    topProducts,
    lowStockProducts,
    lowStockThreshold,
    paymentMethodAgg,
  };
}

module.exports = { getDashboardStats };
